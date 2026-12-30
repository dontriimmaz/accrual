import { describe, expect, it } from "vitest";
import { buildLedger, commodityFor, dedupeAcrossSources } from "../src/classify.js";
import { UnbalancedError, assertBalanced } from "../src/ledger.js";
import { EMPTY_RULES, parseRules } from "../src/rules.js";
import { emptyStore, mergeIntoStore } from "../src/store.js";
import type { LedgerTx, Payment } from "../src/types.js";
import { exampleLedger } from "./ledger-fixture.js";
import { AGENT, ISSUER, USDC, WEATHER, c, g } from "./helpers.js";

describe("classification of the example data", () => {
  const { txs } = exampleLedger();
  const byId = (id: string) => txs.find((t) => t.id === id) as LedgerTx;

  it("posts every payment and fee as a balanced transaction", () => {
    expect(txs).toHaveLength(8 + 4);
    for (const tx of txs) expect(() => assertBalanced(tx)).not.toThrow();
  });

  it("books an API payment to the rule's account and tags agent, task and vendor", () => {
    const tx = byId("op:1002");
    expect(tx.postings).toEqual([
      { account: "Expenses:API:Weather", amount: 5_000_000n, commodity: "USDC" },
      { account: "Assets:Agents:Researcher", amount: -5_000_000n, commodity: "USDC" },
    ]);
    expect(tx.tags).toMatchObject({ agent: "researcher", task: "t-101", vendor: "Weather API" });
    expect(tx.date).toBe("2026-11-03");
  });

  it("books a path payment through Equity:Conversions in both commodities", () => {
    const tx = byId("op:1005");
    expect(tx.postings).toEqual([
      { account: "Assets:Agents:Researcher", amount: -120_000_000n, commodity: "XLM" },
      { account: "Equity:Conversions", amount: 120_000_000n, commodity: "XLM" },
      { account: "Equity:Conversions", amount: -14_000_000n, commodity: "USDC" },
      { account: "Expenses:Compute", amount: 14_000_000n, commodity: "USDC" },
    ]);
  });

  it("books network fees to Expenses:NetworkFees in XLM", () => {
    const fee = txs.find((t) => t.narration === "Network fee" && t.txHash.endsWith("3ea")) as LedgerTx;
    expect(fee.postings).toEqual([
      { account: "Expenses:NetworkFees", amount: 100n, commodity: "XLM" },
      { account: "Assets:Agents:Researcher", amount: -100n, commodity: "XLM" },
    ]);
    expect(fee.tags.agent).toBe("researcher");
  });

  it("lets rules match the mux id of a W address and records it", () => {
    const tx = txs.find((t) => t.tags.muxid === "7") as LedgerTx;
    expect(tx.postings[0]).toMatchObject({ account: "Expenses:API:Search", amount: 32_500_000n });
    expect(tx.tags).toMatchObject({ agent: "writer", task: "t-201", vendor: "Search API (customer 7)" });
  });

  it("sends unmatched money to the Uncategorized accounts instead of dropping it", () => {
    const tx = byId("op:1006");
    expect(tx.postings.map((p) => p.account)).toContain("Expenses:API:Weather");
    const rules = parseRules("");
    const store = mergeIntoStore(emptyStore("testnet"), [AGENT], [
      { id: "op:1", source: "horizon", time: "2026-11-01T00:00:00Z", txHash: "a", from: AGENT, to: WEATHER, asset: "native", amount: "10" },
      { id: "op:2", source: "horizon", time: "2026-11-01T00:00:01Z", txHash: "b", from: WEATHER, to: AGENT, asset: "native", amount: "20" },
    ], []);
    const out = buildLedger(store, rules);
    expect(out[0].postings[0].account).toBe("Expenses:Uncategorized");
    expect(out[1].postings[1].account).toBe("Income:Uncategorized");
  });
});

describe("commodities", () => {
  it("never merges a look-alike issued asset into the real one", () => {
    expect(commodityFor(`USDC:${ISSUER}`, EMPTY_RULES)).toBe(`USDC-${ISSUER.slice(-4)}`);
    expect(commodityFor(`USDC:${g(8)}`, EMPTY_RULES)).not.toBe(commodityFor(`USDC:${ISSUER}`, EMPTY_RULES));
    expect(commodityFor("native", EMPTY_RULES)).toBe("XLM");
    expect(commodityFor(c(4), EMPTY_RULES)).toMatch(/^TOKEN-/);
    expect(commodityFor(USDC, { assets: { [USDC]: "USDC" } })).toBe("USDC");
  });
});

describe("cross-source de-duplication", () => {
  const base: Payment = { id: "op:1", source: "horizon", time: "2026-11-01T00:00:00Z", txHash: "h", from: AGENT, to: WEATHER, asset: "native", amount: "5" };
  it("drops one RPC record per matching Horizon record, not more", () => {
    const rpc = { ...base, id: "ev:1", source: "rpc" as const };
    expect(dedupeAcrossSources([base, rpc]).map((p) => p.id)).toEqual(["op:1"]);
    expect(dedupeAcrossSources([base, rpc, { ...rpc, id: "ev:2" }]).map((p) => p.id)).toEqual(["op:1", "ev:2"]);
  });
});

describe("balance check", () => {
  it("rejects an unbalanced transaction", () => {
    const tx: LedgerTx = { id: "x", date: "d", time: "t", narration: "n", txHash: "h", tags: {}, postings: [
      { account: "Expenses:A", amount: 5n, commodity: "XLM" },
      { account: "Assets:B", amount: -4n, commodity: "XLM" },
    ] };
    expect(() => assertBalanced(tx)).toThrow(UnbalancedError);
  });
});
