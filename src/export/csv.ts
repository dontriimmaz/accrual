import { formatAmount } from "../amount.js";
import type { LedgerTx } from "../types.js";

function cell(value: string, numeric = false): string {
  // Neutralise spreadsheet formula injection from on-chain memos, then quote when needed.
  const safe = !numeric && /^[=+@\t\r-]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const CSV_HEADER = ["date", "transaction_id", "description", "account", "commodity", "amount", "agent", "task", "vendor", "tx_hash"];

/** One row per posting. Debits are positive, credits negative. */
export function toCsv(txs: LedgerTx[]): string {
  const rows = [CSV_HEADER.join(",")];
  for (const tx of txs) {
    for (const p of tx.postings) {
      const text = [tx.date, tx.id, tx.narration, p.account, p.commodity].map((v) => cell(v));
      const tail = [tx.tags.agent ?? "", tx.tags.task ?? "", tx.tags.vendor ?? "", tx.txHash].map((v) => cell(v));
      rows.push([...text, cell(formatAmount(p.amount), true), ...tail].join(","));
    }
  }
  return rows.join("\n") + "\n";
}
