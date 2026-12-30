import { mulPrice, parseAmount } from "./amount.js";

/** reporting currency -> commodity -> price (reporting-currency units per 1 unit of the commodity), as stroop-scaled bigint. */
export type PriceTable = Record<string, Record<string, bigint>>;

export function parsePriceTable(raw: Record<string, Record<string, string>>): PriceTable {
  const table: PriceTable = {};
  for (const [currency, prices] of Object.entries(raw)) {
    table[currency] = {};
    for (const [commodity, price] of Object.entries(prices)) table[currency][commodity] = parseAmount(String(price));
  }
  return table;
}

/**
 * Convert an amount of `commodity` to `currency`. Returns undefined when no price is known.
 * A commodity that already equals the currency converts 1:1.
 */
export function convert(amount: bigint, commodity: string, currency: string, prices: PriceTable): bigint | undefined {
  if (commodity === currency) return amount;
  const price = prices[currency]?.[commodity];
  return price === undefined ? undefined : mulPrice(amount, price);
}
