import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseRules, RulesError } from "../src/rules.js";
import { AGENT, c, w } from "./helpers.js";

describe("rules file", () => {
  it("parses the shipped example", () => {
    const rules = parseRules(readFileSync("examples/accrual.rules.yaml", "utf8"));
    expect(rules.reportingCurrency).toBe("USD");
    expect(Object.values(rules.accounts).map((a) => a.agent)).toEqual(["researcher", "writer"]);
    expect(rules.prices.USD.XLM).toBe(1_200_000n);
    expect(rules.prices.USD.USDC).toBe(10_000_000n);
    expect(rules.rules).toHaveLength(5);
  });

  it("reduces a W address in a rule to its base contract plus mux id", () => {
    const rules = parseRules(`rules:\n  - match: { counterparty: "${w(2, "9")}" }\n    post: "Expenses:API:X"\n`);
    expect(rules.rules[0].match).toEqual({ counterparty: c(2), muxId: "9" });
  });

  it("rejects invalid account names, addresses and empty matches with a path in the message", () => {
    expect(() => parseRules(`rules:\n  - match: { memo: a }\n    post: "Food:Lunch"\n`)).toThrow(/rules\[0\]\.post/);
    expect(() => parseRules(`rules:\n  - match: { counterparty: GBAD }\n    post: "Expenses:A"\n`)).toThrow(/invalid address/);
    expect(() => parseRules(`rules:\n  - match: {}\n    post: "Expenses:A"\n`)).toThrow(/at least one condition/);
    expect(() => parseRules(`rules:\n  - match: { memo: a }\n`)).toThrow(/needs at least one of/);
    expect(() => parseRules(`rules:\n  - match: { memo: a }\n    tag: { agent: x }\n`)).toThrow(/set by Accrual/);
    expect(() => parseRules(`accounts:\n  ${AGENT}: { agent: x }\n`)).toThrow(RulesError);
    expect(() => parseRules(`prices:\n  USD:\n    XLM: "0.123456789"\n`)).toThrow(/decimal places/);
    expect(() => parseRules(`reportingCurrency: usd\n`)).toThrow(/commodity/);
  });

  it("accepts an empty file", () => {
    expect(parseRules("").rules).toEqual([]);
  });
});
