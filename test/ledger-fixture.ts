import { readFileSync } from "node:fs";
import { buildLedger } from "../src/classify.js";
import { parseRules } from "../src/rules.js";
import { emptyStore, mergeIntoStore, parseImport } from "../src/store.js";

/** The offline demo data (examples/) as a store and the ledger built from it. */
export function exampleLedger() {
  const rules = parseRules(readFileSync("examples/accrual.rules.yaml", "utf8"));
  const { payments, fees } = parseImport(readFileSync("examples/payments.json", "utf8"));
  const store = mergeIntoStore(emptyStore("testnet"), Object.keys(rules.accounts), payments, fees);
  return { rules, store, txs: buildLedger(store, rules) };
}
