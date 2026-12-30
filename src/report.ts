import { formatAmount } from "./amount.js";
import { convert, type PriceTable } from "./prices.js";
import type { LedgerTx } from "./types.js";

export type ReportBy = "agent" | "task" | "vendor";

export interface ReportRow {
  key: string;
  /** Spending per commodity in stroops. */
  totals: Record<string, bigint>;
  /** Total in the reporting currency, or undefined when some commodity has no price. */
  converted?: bigint;
  count: number;
}

export function buildReport(txs: LedgerTx[], by: ReportBy, currency: string, prices: PriceTable): ReportRow[] {
  const rows = new Map<string, ReportRow & { txIds: Set<string> }>();
  for (const tx of txs) {
    const key = tx.tags[by] ?? "(none)";
    for (const posting of tx.postings) {
      if (!posting.account.startsWith("Expenses:")) continue;
      let row = rows.get(key);
      if (!row) {
        row = { key, totals: {}, count: 0, txIds: new Set() };
        rows.set(key, row);
      }
      row.totals[posting.commodity] = (row.totals[posting.commodity] ?? 0n) + posting.amount;
      row.txIds.add(tx.id);
    }
  }
  return [...rows.values()]
    .map(({ txIds, ...row }) => {
      let converted: bigint | undefined = 0n;
      for (const [commodity, amount] of Object.entries(row.totals)) {
        const value = convert(amount, commodity, currency, prices);
        converted = value === undefined || converted === undefined ? undefined : converted + value;
      }
      return { ...row, count: txIds.size, ...(converted !== undefined ? { converted } : {}) };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

export function formatReport(rows: ReportRow[], by: ReportBy, currency: string): string {
  const lines = [`Spending by ${by} (reporting currency ${currency})`];
  const header = [by.toUpperCase(), "TXS", "NATIVE TOTALS", currency];
  const body = rows.map((r) => [
    r.key,
    String(r.count),
    Object.entries(r.totals)
      .map(([c, a]) => `${formatAmount(a)} ${c}`)
      .join(", "),
    r.converted !== undefined ? formatAmount(r.converted) : "n/a (no price)",
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length)));
  const fmt = (row: string[]) => row.map((cell, i) => cell.padEnd(widths[i])).join("  ").trimEnd();
  lines.push(fmt(header), ...body.map(fmt));
  return lines.join("\n");
}

export function reportToJson(rows: ReportRow[]): string {
  return JSON.stringify(
    rows.map((r) => ({
      key: r.key,
      count: r.count,
      totals: Object.fromEntries(Object.entries(r.totals).map(([c, a]) => [c, formatAmount(a)])),
      converted: r.converted === undefined ? null : formatAmount(r.converted),
    })),
    null,
    2,
  );
}
