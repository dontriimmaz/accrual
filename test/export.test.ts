import { describe, expect, it } from "vitest";
import { toBeancount } from "../src/export/beancount.js";
import { toCsv } from "../src/export/csv.js";
import { deserializeLedger, serializeLedger } from "../src/ledger.js";
import { buildReport, formatReport, reportToJson } from "../src/report.js";
import type { LedgerTx } from "../src/types.js";
import { exampleLedger } from "./ledger-fixture.js";
import { expectGolden } from "./golden.js";

const { txs, rules } = exampleLedger();

describe("exports", () => {
  it("matches the Beancount golden file", () => {
    expectGolden(toBeancount(txs, rules.reportingCurrency), "test/golden/example.beancount");
  });

  it("matches the CSV golden file", () => {
    expectGolden(toCsv(txs), "test/golden/example.csv");
  });

  it("emits Beancount that balances per transaction and opens every account used", () => {
    const text = toBeancount(txs);
    const opened = new Set([...text.matchAll(/^\S+ open (\S+)$/gm)].map((m) => m[1]));
    for (const tx of txs) for (const p of tx.postings) expect(opened.has(p.account)).toBe(true);
    for (const block of text.split("\n\n").filter((b) => /^\d{4}-\d\d-\d\d \* /.test(b))) {
      const sums = new Map<string, number>();
      for (const m of block.matchAll(/^ {2}[A-Z]\S+ +(-?\d+\.\d{7}) (\S+)$/gm)) sums.set(m[2], (sums.get(m[2]) ?? 0) + Math.round(Number(m[1]) * 1e7));
      for (const sum of sums.values()) expect(sum).toBe(0);
    }
  });

  it("neutralises spreadsheet formulas and quotes in on-chain memos", () => {
    const tx: LedgerTx = {
      id: "t", date: "2026-11-01", time: "2026-11-01T00:00:00Z", narration: '=HYPERLINK("http://x")', txHash: "h", tags: {},
      postings: [{ account: "Expenses:A", amount: 1n, commodity: "XLM" }, { account: "Assets:B", amount: -1n, commodity: "XLM" }],
    };
    const csv = toCsv([tx]);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain(",-0.0000001,");
    expect(toBeancount([{ ...tx, narration: 'a "quoted"\nline' }])).toContain('"a \\"quoted\\" line"');
  });

  it("round-trips the ledger file with bigint amounts", () => {
    expect(deserializeLedger(serializeLedger(txs))).toEqual(txs);
  });
});

describe("report", () => {
  it("totals spending per vendor in native commodities and the reporting currency", () => {
    const rows = buildReport(txs, "vendor", "USD", rules.prices);
    const compute = rows.find((r) => r.key === "Compute Co")!;
    expect(compute.totals).toEqual({ USDC: 34_000_000n });
    expect(compute.count).toBe(2);
    expect(compute.converted).toBe(34_000_000n);
    const fees = rows.find((r) => r.key === "Stellar network")!;
    expect(fees.totals).toEqual({ XLM: 550n });
    expect(fees.converted).toBe(66n);
  });

  it("shows no converted total when a commodity has no price", () => {
    const row = buildReport(txs, "vendor", "USD", {}).find((r) => r.key === "Compute Co")!;
    expect(row.converted).toBeUndefined();
    expect(formatReport([row], "vendor", "USD")).toContain("n/a (no price)");
  });

  it("reports per agent and per task, including untagged spend", () => {
    expect(buildReport(txs, "task", "USD", {}).map((r) => r.key)).toEqual(["(none)", "t-101", "t-102", "t-201"]);
    const agents = buildReport(txs, "agent", "USD", {});
    expect(agents.map((r) => r.key)).toEqual(["researcher", "writer"]);
    expect(agents[1].totals).toEqual({ USDC: 32_500_000n });
  });

  it("prints a table and JSON", () => {
    const rows = buildReport(txs, "vendor", "USD", rules.prices);
    expect(formatReport(rows, "vendor", "USD")).toContain("Weather API");
    expect(JSON.parse(reportToJson(rows))[0]).toHaveProperty("totals");
  });
});
