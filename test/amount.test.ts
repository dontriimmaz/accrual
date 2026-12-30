import { describe, expect, it } from "vitest";
import { formatAmount, mulPrice, parseAmount } from "../src/amount.js";

describe("amounts", () => {
  it("round-trips whole and fractional amounts exactly", () => {
    expect(parseAmount("12.5")).toBe(125000000n);
    expect(parseAmount("0.0000001")).toBe(1n);
    expect(formatAmount(125000000n)).toBe("12.5000000");
    expect(formatAmount(-1n)).toBe("-0.0000001");
    expect(formatAmount(parseAmount("922337203685.4775807"))).toBe("922337203685.4775807");
  });

  it("rejects extra precision and garbage", () => {
    expect(() => parseAmount("0.00000001")).toThrow(/decimal places/);
    expect(parseAmount("1.00000000")).toBe(10000000n);
    expect(() => parseAmount("1e5")).toThrow(/Invalid/);
    expect(() => parseAmount("")).toThrow(/Invalid/);
  });

  it("applies a price with half-away-from-zero rounding", () => {
    // 0.0000005 XLM x 0.1 USD = 0.00000005 -> rounds to 0.0000001 (1 stroop)
    expect(mulPrice(5n, parseAmount("0.1"))).toBe(1n);
    expect(mulPrice(-5n, parseAmount("0.1"))).toBe(-1n);
    expect(mulPrice(4n, parseAmount("0.1"))).toBe(0n);
    expect(mulPrice(parseAmount("100"), parseAmount("0.12"))).toBe(parseAmount("12"));
  });
});
