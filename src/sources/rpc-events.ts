import { Address, Asset, scValToNative, xdr } from "@stellar/stellar-sdk";
import { parseAddress } from "../strkey.js";
import type { Payment } from "../types.js";
import { fetchWithRetry, HttpError, type FetchLike } from "./http.js";

export interface RpcEventsOptions {
  rpcUrl: string;
  /** C... account (W... is accepted and reduced to its base). */
  account: string;
  /** Network passphrase, used to verify which events come from a genuine Stellar Asset Contract. */
  networkPassphrase: string;
  /** First ledger to scan (inclusive). Must be inside the RPC server's retention window. */
  startLedger: number;
  /** Last ledger to scan (exclusive). */
  endLedger?: number;
  /** Inclusive lower bound on ledger close time, applied after fetching. */
  from?: Date;
  /** Exclusive upper bound on ledger close time. */
  to?: Date;
  fetchImpl?: FetchLike;
  pageLimit?: number;
  maxPages?: number;
}

export interface RpcEvent {
  type: string;
  ledger: number;
  ledgerClosedAt: string;
  contractId?: string;
  id: string;
  topic: string[];
  value: string;
  txHash: string;
  inSuccessfulContractCall?: boolean;
}

interface GetEventsResult {
  events: RpcEvent[];
  cursor?: string;
  latestLedger: number;
}

export interface RpcHealth {
  status: string;
  latestLedger: number;
  oldestLedger: number;
}

const b64 = (v: xdr.ScVal) => v.toXDR("base64");

/** Topic filters for SEP-41 / SAC `transfer` events where the account is the sender or the receiver. */
export function transferFilters(account: string) {
  const transfer = b64(xdr.ScVal.scvSymbol("transfer"));
  const addr = b64(new Address(account).toScVal());
  // SEP-41 transfers have 3 topics, SAC transfers add a 4th (the asset string), so cover both shapes.
  return [
    { type: "contract", topics: [[transfer, addr, "*", "*"]] },
    { type: "contract", topics: [[transfer, addr, "*"]] },
    { type: "contract", topics: [[transfer, "*", addr, "*"]] },
    { type: "contract", topics: [[transfer, "*", addr]] },
  ];
}

function addressOf(scv: xdr.ScVal): { base: string; muxId?: string } {
  const parsed = parseAddress(Address.fromScVal(scv).toString());
  return { base: parsed.base, ...(parsed.muxId !== undefined ? { muxId: parsed.muxId } : {}) };
}

/**
 * Name the asset moved by an event. A SAC puts "native" or "CODE:ISSUER" in a 4th topic, but any contract can
 * claim that, so the claim is only believed when the contract id is the one derived from that classic asset.
 */
function assetOf(contractId: string, claim: unknown, networkPassphrase: string): string {
  if (typeof claim !== "string") return contractId;
  const [code, issuer] = claim.split(":");
  try {
    const asset = claim === "native" ? Asset.native() : new Asset(code, issuer);
    return asset.contractId(networkPassphrase) === contractId ? claim : contractId;
  } catch {
    return contractId;
  }
}

/** Decode one RPC event into a payment, or undefined when it is not a well-formed token transfer. */
export function decodeTransferEvent(event: RpcEvent, networkPassphrase: string): Payment | undefined {
  if (event.type !== "contract" || !event.contractId || event.topic.length < 3) return undefined;
  if (event.inSuccessfulContractCall === false) return undefined;
  const topics = event.topic.map((t) => xdr.ScVal.fromXDR(t, "base64"));
  if (topics[0].type !== "scvSymbol" || scValToNative(topics[0]) !== "transfer") return undefined;
  if (topics[1].type !== "scvAddress" || topics[2].type !== "scvAddress") return undefined;
  const from = addressOf(topics[1]);
  const to = addressOf(topics[2]);

  // Data is a bare i128, or a map {amount, to_muxed_id} (CAP-0067).
  const value = scValToNative(xdr.ScVal.fromXDR(event.value, "base64")) as unknown;
  let amount: unknown = value;
  let toMuxId = to.muxId;
  let memo: string | undefined;
  if (typeof value === "object" && value !== null && "amount" in value) {
    const map = value as { amount: unknown; to_muxed_id?: unknown };
    amount = map.amount;
    // A u64 is a multiplexing id; a string or bytes value carries the transaction's text or hash memo.
    if (typeof map.to_muxed_id === "bigint") toMuxId = map.to_muxed_id.toString();
    else if (typeof map.to_muxed_id === "string") memo = map.to_muxed_id;
    else if (map.to_muxed_id instanceof Uint8Array) memo = Buffer.from(map.to_muxed_id).toString("base64");
  }
  if (typeof amount !== "bigint" || amount < 0n) return undefined;

  return {
    id: `ev:${event.id}`,
    source: "rpc",
    time: event.ledgerClosedAt,
    txHash: event.txHash,
    from: from.base,
    to: to.base,
    ...(from.muxId !== undefined ? { fromMuxId: from.muxId } : {}),
    ...(toMuxId !== undefined ? { toMuxId } : {}),
    asset: assetOf(event.contractId, topics.length > 3 ? scValToNative(topics[3]) : undefined, networkPassphrase),
    amount: amount.toString(),
    ...(memo !== undefined ? { memo } : {}),
  };
}

async function rpc<T>(fetchImpl: FetchLike, url: string, method: string, params?: unknown): Promise<T> {
  const res = await fetchWithRetry(fetchImpl, url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params !== undefined ? { params } : {}) }),
  });
  if (!res.ok) throw new HttpError(`RPC ${method} failed: ${res.status} ${res.statusText}`, res.status);
  const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
  if (body.error) throw new Error(`RPC ${method} error ${body.error.code}: ${body.error.message}`);
  if (!body.result) throw new Error(`RPC ${method} returned no result`);
  return body.result;
}

/** Health and the retained ledger range. */
export function getRpcHealth(rpcUrl: string, fetchImpl: FetchLike = fetch): Promise<RpcHealth> {
  return rpc<RpcHealth>(fetchImpl, rpcUrl, "getHealth");
}

export async function getRpcPassphrase(rpcUrl: string, fetchImpl: FetchLike = fetch): Promise<string> {
  return (await rpc<{ passphrase: string }>(fetchImpl, rpcUrl, "getNetwork")).passphrase;
}

/** The ledger sequence encoded in an event cursor (the high 32 bits of its TOID). */
function cursorLedger(cursor: string): number {
  return Number(BigInt(cursor.split("-")[0]) >> 32n);
}

/**
 * Page through `getEvents` and return the account's token transfers.
 * One RPC request scans a bounded number of ledgers (10,000 in stellar-rpc), so an empty page does not mean the
 * end: keep following the cursor until it reaches the latest (or requested end) ledger.
 */
export async function fetchTransferEvents(opts: RpcEventsOptions): Promise<Payment[]> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const account = parseAddress(opts.account);
  if (account.kind !== "C" && account.kind !== "W") throw new Error(`RPC event sync is for contract accounts, got ${account.kind}... address`);
  const limit = opts.pageLimit ?? 200;
  const maxPages = opts.maxPages ?? 1000;
  const payments = new Map<string, Payment>();
  let cursor: string | undefined;

  for (let page = 0; ; page++) {
    if (page >= maxPages) throw new Error(`RPC event scan exceeds ${maxPages} pages; narrow it with --start-ledger/--end-ledger`);
    // `startLedger`/`endLedger` and `pagination.cursor` are mutually exclusive in the RPC API.
    const params = {
      ...(cursor === undefined ? { startLedger: opts.startLedger } : {}),
      ...(cursor === undefined && opts.endLedger !== undefined ? { endLedger: opts.endLedger } : {}),
      filters: transferFilters(account.base),
      pagination: { limit, ...(cursor !== undefined ? { cursor } : {}) },
    };
    const result = await rpc<GetEventsResult>(fetchImpl, opts.rpcUrl, "getEvents", params);
    for (const event of result.events) {
      if (opts.endLedger !== undefined && event.ledger >= opts.endLedger) continue;
      const payment = decodeTransferEvent(event, opts.networkPassphrase);
      if (!payment) continue;
      const time = new Date(payment.time);
      if (opts.from && time < opts.from) continue;
      if (opts.to && time >= opts.to) continue;
      payments.set(payment.id, payment);
    }
    if (!result.cursor || result.cursor === cursor) break;
    const lastWanted = Math.min(result.latestLedger, opts.endLedger !== undefined ? opts.endLedger - 1 : result.latestLedger);
    if (result.events.length < limit && cursorLedger(result.cursor) >= lastWanted) break;
    cursor = result.cursor;
  }
  return [...payments.values()];
}
