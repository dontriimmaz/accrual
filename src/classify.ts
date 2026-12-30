import { assertBalanced, sortTransactions } from "./ledger.js";
import type { Rule, Rules } from "./rules.js";
import type { FeeRecord, LedgerTx, Payment, Posting, Store } from "./types.js";

export const ACCOUNT_FEES = "Expenses:NetworkFees";
export const ACCOUNT_UNCATEGORIZED_EXPENSE = "Expenses:Uncategorized";
export const ACCOUNT_UNCATEGORIZED_INCOME = "Income:Uncategorized";
export const ACCOUNT_CONVERSIONS = "Equity:Conversions";

/**
 * Turn an asset string into a ledger commodity symbol.
 * Anyone can issue an asset with the code "USDC", so an issued asset keeps an issuer suffix unless the rules
 * file explicitly maps it to a symbol. This stops look-alike assets being added to (and priced as) real ones.
 */
export function commodityFor(asset: string, rules: Pick<Rules, "assets">): string {
  const mapped = rules.assets[asset];
  if (mapped) return mapped;
  if (asset === "native") return "XLM";
  const [first, issuer] = asset.split(":");
  if (issuer === undefined) return `TOKEN-${asset.slice(-6)}`;
  const code = first.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `${/^[A-Z]/.test(code) ? code : `A${code}`}-${issuer.slice(-4)}`;
}

function walletAccount(address: string, rules: Rules): string {
  return rules.accounts[address]?.name ?? `Assets:Wallet:${address.slice(0, 4)}-${address.slice(-6)}`;
}

function matches(rule: Rule, ctx: RuleContext): boolean {
  const m = rule.match;
  if (m.counterparty !== undefined && m.counterparty !== ctx.counterparty) return false;
  if (m.muxId !== undefined && m.muxId !== ctx.muxId) return false;
  if (m.memo !== undefined && m.memo !== ctx.memo) return false;
  if (m.memoPrefix !== undefined && !(ctx.memo ?? "").startsWith(m.memoPrefix)) return false;
  if (m.asset !== undefined && m.asset !== ctx.asset && m.asset !== ctx.commodity) return false;
  if (m.direction !== undefined && m.direction !== ctx.direction) return false;
  return true;
}

interface RuleContext {
  counterparty: string;
  muxId?: string;
  memo?: string;
  asset: string;
  commodity: string;
  direction: "in" | "out";
}

function expand(template: string, ctx: RuleContext, rule: Rule): string {
  const prefix = rule.match.memoPrefix ?? "";
  const memo = ctx.memo ?? "";
  return template.replace(/\$(memoSuffix|memo|counterparty|muxId)/g, (_, name: string) => {
    if (name === "memo") return memo;
    if (name === "memoSuffix") return memo.startsWith(prefix) ? memo.slice(prefix.length) : memo;
    if (name === "counterparty") return ctx.counterparty;
    return ctx.muxId ?? "";
  });
}

function dateOf(time: string): string {
  return time.slice(0, 10);
}

function paymentToTx(p: Payment, rules: Rules, owned: Set<string>): LedgerTx | undefined {
  const fromOwned = owned.has(p.from);
  const toOwned = owned.has(p.to);
  if (!fromOwned && !toOwned) return undefined;

  const commodity = commodityFor(p.asset, rules);
  const amount = BigInt(p.amount);
  const direction = fromOwned ? "out" : "in";
  const ctx: RuleContext = {
    counterparty: fromOwned ? p.to : p.from,
    ...((fromOwned ? p.toMuxId : p.fromMuxId) !== undefined ? { muxId: (fromOwned ? p.toMuxId : p.fromMuxId) as string } : {}),
    ...(p.memo !== undefined ? { memo: p.memo } : {}),
    asset: p.asset,
    commodity,
    direction,
  };

  const tags: Record<string, string> = {};
  let post: string | undefined;
  let vendor: string | undefined;
  if (!(fromOwned && toOwned)) {
    for (const rule of rules.rules) {
      if (!matches(rule, ctx)) continue;
      if (post === undefined && rule.post !== undefined) post = rule.post;
      if (vendor === undefined && rule.vendor !== undefined) vendor = expand(rule.vendor, ctx, rule);
      for (const [k, v] of Object.entries(rule.tag ?? {})) if (!(k in tags)) tags[k] = expand(v, ctx, rule);
    }
  }

  const ownedSide = fromOwned ? p.from : p.to;
  const agent = rules.accounts[ownedSide]?.agent;
  if (agent !== undefined) tags.agent = agent;
  if (!fromOwned || !toOwned) tags.vendor = vendor ?? post?.split(":").at(-1) ?? ctx.counterparty;
  if (ctx.muxId !== undefined) tags.muxid = ctx.muxId;

  // Credit leg (where value leaves) and debit leg (where it arrives), possibly in different commodities.
  const creditAccount = fromOwned ? walletAccount(p.from, rules) : (post ?? ACCOUNT_UNCATEGORIZED_INCOME);
  const debitAccount = toOwned ? walletAccount(p.to, rules) : (post ?? ACCOUNT_UNCATEGORIZED_EXPENSE);
  const sentCommodity = fromOwned && p.sentAsset ? commodityFor(p.sentAsset, rules) : commodity;
  const sentAmount = fromOwned && p.sentAmount ? BigInt(p.sentAmount) : amount;

  const postings: Posting[] = [];
  if (sentCommodity === commodity && sentAmount === amount) {
    postings.push({ account: debitAccount, amount, commodity }, { account: creditAccount, amount: -amount, commodity });
  } else {
    postings.push(
      { account: creditAccount, amount: -sentAmount, commodity: sentCommodity },
      { account: ACCOUNT_CONVERSIONS, amount: sentAmount, commodity: sentCommodity },
      { account: ACCOUNT_CONVERSIONS, amount: -amount, commodity },
      { account: debitAccount, amount, commodity },
    );
  }

  const counterpartyLabel = `${ctx.counterparty.slice(0, 6)}...${ctx.counterparty.slice(-4)}`;
  const narration =
    fromOwned && toOwned
      ? "Transfer between own accounts"
      : `${direction === "out" ? "Payment to" : "Payment from"} ${counterpartyLabel}${p.memo ? ` (${p.memo})` : ""}`;
  return {
    id: p.id,
    date: dateOf(p.time),
    time: p.time,
    narration,
    ...(tags.vendor !== undefined && !(fromOwned && toOwned) ? { payee: tags.vendor } : {}),
    txHash: p.txHash,
    tags,
    postings,
  };
}

function feeToTx(f: FeeRecord, rules: Rules): LedgerTx {
  const tags: Record<string, string> = { vendor: "Stellar network" };
  const agent = rules.accounts[f.payer]?.agent;
  if (agent !== undefined) tags.agent = agent;
  const amount = BigInt(f.amount);
  return {
    id: `fee:${f.txHash}:${f.payer.slice(-6)}`,
    date: dateOf(f.time),
    time: f.time,
    narration: "Network fee",
    payee: "Stellar network",
    txHash: f.txHash,
    tags,
    postings: [
      { account: ACCOUNT_FEES, amount, commodity: "XLM" },
      { account: walletAccount(f.payer, rules), amount: -amount, commodity: "XLM" },
    ],
  };
}

/**
 * A transfer between a classic and a contract account is seen twice: by Horizon and by RPC events.
 * Drop one RPC record for each matching Horizon record.
 */
export function dedupeAcrossSources(payments: Payment[]): Payment[] {
  const key = (p: Payment) => [p.txHash, p.from, p.to, p.asset, p.amount].join("|");
  const seen = new Map<string, number>();
  for (const p of payments) if (p.source === "horizon") seen.set(key(p), (seen.get(key(p)) ?? 0) + 1);
  return payments.filter((p) => {
    const remaining = seen.get(key(p)) ?? 0;
    if (p.source !== "rpc" || remaining === 0) return true;
    seen.set(key(p), remaining - 1);
    return false;
  });
}

/** Build balanced double-entry transactions from collected payments and fees. */
export function buildLedger(store: Store, rules: Rules): LedgerTx[] {
  const owned = new Set([...store.accounts, ...Object.keys(rules.accounts)]);
  const txs: LedgerTx[] = [];
  for (const p of dedupeAcrossSources(store.payments)) {
    const tx = paymentToTx(p, rules, owned);
    if (tx) txs.push(tx);
  }
  for (const f of store.fees) if (owned.has(f.payer)) txs.push(feeToTx(f, rules));
  for (const tx of txs) assertBalanced(tx);
  return sortTransactions(txs);
}
