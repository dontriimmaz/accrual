import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect } from "vitest";

/** Compare text with a checked-in golden file. Regenerate with `UPDATE_GOLDEN=1 npm test`. */
export function expectGolden(actual: string, path: string): void {
  if (process.env.UPDATE_GOLDEN === "1" || !existsSync(path)) writeFileSync(path, actual);
  expect(actual).toBe(readFileSync(path, "utf8"));
}
