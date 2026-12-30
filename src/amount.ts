/** Stellar amounts have 7 decimal places. Internally every amount is an integer count of stroops (bigint). */
export const STROOPS_PER_UNIT = 10_000_000n;
const DECIMALS = 7;

/** Parse a decimal string such as "12.5" or "0.0000001" into stroops. Extra precision is rejected. */
export function parseAmount(text: string): bigint {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!m) throw new Error(`Invalid amount: "${text}"`);
  const [, sign, whole, frac = ""] = m;
  if (frac.length > DECIMALS && /[1-9]/.test(frac.slice(DECIMALS))) {
    throw new Error(`Amount "${text}" has more than ${DECIMALS} decimal places`);
  }
  const value = BigInt(whole) * STROOPS_PER_UNIT + BigInt(frac.slice(0, DECIMALS).padEnd(DECIMALS, "0"));
  return sign === "-" ? -value : value;
}

/** Format stroops as a fixed 7-decimal string, e.g. 125000000n -> "12.5000000". */
export function formatAmount(stroops: bigint): string {
  const negative = stroops < 0n;
  const abs = negative ? -stroops : stroops;
  const whole = abs / STROOPS_PER_UNIT;
  const frac = (abs % STROOPS_PER_UNIT).toString().padStart(DECIMALS, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

/** Multiply stroops by a decimal price (scaled to 7 places), rounding half away from zero. */
export function mulPrice(stroops: bigint, price: bigint): bigint {
  const product = stroops * price;
  const half = STROOPS_PER_UNIT / 2n;
  return product >= 0n ? (product + half) / STROOPS_PER_UNIT : -((-product + half) / STROOPS_PER_UNIT);
}
