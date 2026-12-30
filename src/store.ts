import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseAddress } from "./strkey.js";
import type { FeeRecord, Payment, Store } from "./types.js";

export const PAYMENTS_FILE = "payments.json";
export const LEDGER_FILE = "ledger.json";

export function emptyStore(network: string): Store {
  return { version: 1, network, accounts: [], payments: [], fees: [] };
}

export async function readStore(dataDir: string): Promise<Store | undefined> {
  try {
    const store = JSON.parse(await readFile(join(dataDir, PAYMENTS_FILE), "utf8")) as Store;
    if (store.version !== 1) throw new Error(`Unsupported store version in ${dataDir}`);
    return store;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

export async function writeFileEnsuringDir(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, "utf8");
}

export async function writeStore(dataDir: string, store: Store): Promise<void> {
  await writeFileEnsuringDir(join(dataDir, PAYMENTS_FILE), JSON.stringify(store, null, 2) + "\n");
}

const STROOPS = /^\d+$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Validate an imported payments file (`sync --from-file`) so that bad input fails before it reaches the books. */
export function parseImport(json: string): { payments: Payment[]; fees: FeeRecord[] } {
  const data = JSON.parse(json) as { payments?: unknown; fees?: unknown } | null;
  const list = (value: unknown, name: string): Record<string, unknown>[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new Error(`"${name}" must be a list`);
    return value as Record<string, unknown>[];
  };
  const check = (record: Record<string, unknown>, where: string, strings: string[], addresses: string[]) => {
    for (const field of strings) {
      if (typeof record?.[field] !== "string") throw new Error(`${where}.${field} must be a string`);
    }
    for (const field of addresses) {
      const address = parseAddress(record[field] as string);
      if (address.muxId !== undefined) throw new Error(`${where}.${field} must be a base G or C address`);
    }
    if (!STROOPS.test(record.amount as string)) throw new Error(`${where}.amount must be a whole number of stroops`);
    if (!ISO_UTC.test(record.time as string)) throw new Error(`${where}.time must be an ISO-8601 UTC timestamp`);
  };
  const payments = list(data?.payments, "payments");
  payments.forEach((p, i) => {
    check(p, `payments[${i}]`, ["id", "time", "txHash", "from", "to", "asset", "amount"], ["from", "to"]);
    if (p.source !== "horizon" && p.source !== "rpc") throw new Error(`payments[${i}].source must be "horizon" or "rpc"`);
    if (p.sentAmount !== undefined && !(typeof p.sentAmount === "string" && STROOPS.test(p.sentAmount))) {
      throw new Error(`payments[${i}].sentAmount must be a whole number of stroops`);
    }
  });
  const fees = list(data?.fees, "fees");
  fees.forEach((f, i) => check(f, `fees[${i}]`, ["time", "txHash", "payer", "amount"], ["payer"]));
  return { payments: payments as unknown as Payment[], fees: fees as unknown as FeeRecord[] };
}

/** Merge new records into a store, de-duplicating by id, and keep everything in chronological order. */
export function mergeIntoStore(store: Store, accounts: string[], payments: Payment[], fees: FeeRecord[]): Store {
  const paymentsById = new Map(store.payments.map((p) => [p.id, p]));
  for (const p of payments) paymentsById.set(p.id, p);
  const feesByKey = new Map(store.fees.map((f) => [`${f.txHash}:${f.payer}`, f]));
  for (const f of fees) feesByKey.set(`${f.txHash}:${f.payer}`, f);
  return {
    ...store,
    accounts: [...new Set([...store.accounts, ...accounts])].sort(),
    payments: [...paymentsById.values()].sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id)),
    fees: [...feesByKey.values()].sort((a, b) => a.time.localeCompare(b.time) || a.txHash.localeCompare(b.txHash)),
  };
}
