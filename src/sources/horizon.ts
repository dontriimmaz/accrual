import { parseAmount } from "../amount.js";
import { parseAddress } from "../strkey.js";
import type { FeeRecord, Payment } from "../types.js";
import { getJson, type FetchLike } from "./http.js";

export interface HorizonOptions {
  baseUrl: string;
  /** G... account (M... is accepted and reduced to its base). */
  account: string;
  /** Inclusive lower bound on the ledger close time. */
  from?: Date;
  /** Exclusive upper bound on the ledger close time. */
  to?: Date;
  fetchImpl?: FetchLike;
  pageLimit?: number;
  maxPages?: number;
}

interface HorizonTransaction {
  hash: string;
  created_at: string;
  memo?: string;
  memo_type?: string;
  fee_charged?: string | number;
  fee_account?: string;
}

interface HorizonAsset {
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
}

/** A Stellar Asset Contract balance change reported on an `invoke_host_function` operation. */
interface BalanceChange extends HorizonAsset {
  type: "transfer" | "mint" | "burn" | "clawback";
  from?: string;
  to?: string;
  amount: string;
  destination_muxed_id?: string;
}

interface HorizonOperation extends HorizonAsset {
  id: string;
  type: string;
  created_at: string;
  transaction_hash: string;
  transaction_successful?: boolean;
  transaction?: HorizonTransaction;
  from?: string;
  to?: string;
  from_muxed_id?: string;
  to_muxed_id?: string;
  funder?: string;
  account?: string;
  into?: string;
  starting_balance?: string;
  amount?: string;
  source_amount?: string;
  source_asset_type?: string;
  source_asset_code?: string;
  source_asset_issuer?: string;
  asset_balance_changes?: BalanceChange[] | null;
}

interface HorizonEffect {
  type: string;
  account: string;
  amount?: string;
}

interface HorizonPage<T> {
  _links: { next?: { href: string } };
  _embedded: { records: T[] };
}

function assetString(type?: string, code?: string, issuer?: string): string {
  return type === "native" || !code ? "native" : `${code}:${issuer}`;
}

/** The network passphrase a Horizon instance serves, used to stop mixing networks by accident. */
export async function getHorizonPassphrase(baseUrl: string, fetchImpl: FetchLike = fetch): Promise<string> {
  const root = await getJson<{ network_passphrase: string }>(fetchImpl, `${baseUrl.replace(/\/+$/, "")}/`);
  return root.network_passphrase;
}

/**
 * Walk a Horizon collection newest-first, so a bounded date range does not have to scan the whole history.
 * Yields only records inside `[from, to)`.
 */
async function* pageDesc<T extends { created_at: string }>(firstUrl: string, opts: HorizonOptions): AsyncGenerator<T> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const maxPages = opts.maxPages ?? 1000;
  let url: string | undefined = firstUrl;
  for (let page = 0; url; page++) {
    if (page >= maxPages) throw new Error(`Horizon history exceeds ${maxPages} pages; narrow the range with --from/--to`);
    const body: HorizonPage<T> = await getJson<HorizonPage<T>>(fetchImpl, url);
    const records = body._embedded.records;
    if (records.length === 0) return;
    let passedStart = false;
    for (const record of records) {
      const time = new Date(record.created_at);
      if (opts.to && time >= opts.to) continue;
      if (opts.from && time < opts.from) {
        passedStart = true;
        continue;
      }
      yield record;
    }
    if (passedStart) return;
    const next: string | undefined = body._links.next?.href;
    url = next && next !== url ? next : undefined;
  }
}

/** Turn one operation from the `/payments` collection into the transfers that involve `account`. */
async function toPayments(op: HorizonOperation, account: string, base: string, fetchImpl: FetchLike): Promise<Payment[]> {
  const tx = op.transaction;
  const memo = tx?.memo && tx.memo_type && tx.memo_type !== "none" ? tx.memo : undefined;
  const common = {
    source: "horizon" as const,
    time: op.created_at,
    txHash: op.transaction_hash,
    ...(memo !== undefined ? { memo } : {}),
  };

  if (op.type === "payment" || op.type === "path_payment_strict_send" || op.type === "path_payment_strict_receive") {
    if (!op.from || !op.to || op.amount === undefined) return [];
    const p: Payment = {
      id: `op:${op.id}`,
      ...common,
      from: op.from,
      to: op.to,
      asset: assetString(op.asset_type, op.asset_code, op.asset_issuer),
      amount: parseAmount(op.amount).toString(),
    };
    if (op.from_muxed_id) p.fromMuxId = op.from_muxed_id;
    if (op.to_muxed_id) p.toMuxId = op.to_muxed_id;
    if (op.type !== "payment" && op.source_amount !== undefined) {
      p.sentAsset = assetString(op.source_asset_type, op.source_asset_code, op.source_asset_issuer);
      p.sentAmount = parseAmount(op.source_amount).toString();
    }
    return [p];
  }

  if (op.type === "create_account") {
    if (!op.funder || !op.account || op.starting_balance === undefined) return [];
    const amount = parseAmount(op.starting_balance).toString();
    return [{ id: `op:${op.id}`, ...common, from: op.funder, to: op.account, asset: "native", amount }];
  }

  if (op.type === "account_merge") {
    // The merged balance is only reported in the operation's effects.
    if (!op.account || !op.into) return [];
    const url = `${base}/operations/${op.id}/effects?limit=200`;
    const effects = await getJson<HorizonPage<HorizonEffect>>(fetchImpl, url);
    const credit = effects._embedded.records.find((e) => e.type === "account_credited" && e.account === op.into);
    if (credit?.amount === undefined) return [];
    const amount = parseAmount(credit.amount).toString();
    return [{ id: `op:${op.id}`, ...common, from: op.account, to: op.into, asset: "native", amount }];
  }

  if (op.type === "invoke_host_function") {
    // This is how contract-driven token payments (x402, MPP, any SAC `transfer`) by classic accounts appear.
    return (op.asset_balance_changes ?? []).flatMap((change, index) => {
      // A mint comes from the issuer; a burn or clawback returns the asset to the issuer.
      const from = change.type === "mint" ? change.asset_issuer : change.from;
      const to = change.type === "burn" || change.type === "clawback" ? change.asset_issuer : change.to;
      if (!from || !to || (from !== account && to !== account)) return [];
      const p: Payment = {
        id: `op:${op.id}:${index}`,
        ...common,
        from,
        to,
        asset: assetString(change.asset_type, change.asset_code, change.asset_issuer),
        amount: parseAmount(change.amount).toString(),
      };
      if (change.destination_muxed_id) p.toMuxId = change.destination_muxed_id;
      return [p];
    });
  }
  return [];
}

/**
 * Collect the transfers touching one classic account (payments, path payments, account creation and merge, and
 * Stellar Asset Contract balance changes) plus every network fee it paid, including fees of failed transactions.
 */
export async function fetchHorizonPayments(opts: HorizonOptions): Promise<{ payments: Payment[]; fees: FeeRecord[] }> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const account = parseAddress(opts.account);
  if (account.kind !== "G" && account.kind !== "M") throw new Error(`Horizon only serves classic accounts, got ${account.kind}... address`);
  const base = opts.baseUrl.replace(/\/+$/, "");
  const query = `order=desc&limit=${opts.pageLimit ?? 200}`;

  const payments: Payment[] = [];
  const paymentsUrl = `${base}/accounts/${account.base}/payments?${query}&join=transactions&include_failed=false`;
  for await (const op of pageDesc<HorizonOperation>(paymentsUrl, opts)) {
    if (op.transaction_successful === false) continue;
    payments.push(...(await toPayments(op, account.base, base, fetchImpl)).reverse());
  }

  // Fees come from the transaction list: a failed transaction, or one without a payment, still costs a fee.
  const fees: FeeRecord[] = [];
  const transactionsUrl = `${base}/accounts/${account.base}/transactions?${query}&include_failed=true`;
  for await (const tx of pageDesc<HorizonTransaction>(transactionsUrl, opts)) {
    if (tx.fee_account !== account.base || tx.fee_charged === undefined) continue;
    const amount = String(tx.fee_charged);
    if (amount === "0") continue;
    fees.push({ txHash: tx.hash, time: tx.created_at, payer: account.base, amount });
  }
  return { payments: payments.reverse(), fees: fees.reverse() };
}
