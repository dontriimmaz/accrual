import type { LedgerTx } from "./types.js";

export class UnbalancedError extends Error {}

/** Throws unless every commodity in the transaction sums to exactly zero. */
export function assertBalanced(tx: LedgerTx): void {
  const sums = new Map<string, bigint>();
  for (const p of tx.postings) sums.set(p.commodity, (sums.get(p.commodity) ?? 0n) + p.amount);
  for (const [commodity, sum] of sums) {
    if (sum !== 0n) throw new UnbalancedError(`Transaction ${tx.id} is unbalanced by ${sum} stroops of ${commodity}`);
  }
}

export function sortTransactions(txs: LedgerTx[]): LedgerTx[] {
  return [...txs].sort((a, b) => (a.time === b.time ? a.id.localeCompare(b.id) : a.time.localeCompare(b.time)));
}

export function serializeLedger(txs: LedgerTx[]): string {
  const out = txs.map((tx) => ({ ...tx, postings: tx.postings.map((p) => ({ ...p, amount: p.amount.toString() })) }));
  return JSON.stringify({ version: 1, transactions: out }, null, 2) + "\n";
}

export function deserializeLedger(json: string): LedgerTx[] {
  const parsed = JSON.parse(json) as { version: number; transactions: (Omit<LedgerTx, "postings"> & { postings: { account: string; amount: string; commodity: string }[] })[] };
  if (parsed.version !== 1) throw new Error("Unsupported ledger file version");
  return parsed.transactions.map((tx) => ({ ...tx, postings: tx.postings.map((p) => ({ ...p, amount: BigInt(p.amount) })) }));
}
