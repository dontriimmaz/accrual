#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { buildLedger } from "./classify.js";
import { toBeancount } from "./export/beancount.js";
import { toCsv } from "./export/csv.js";
import { deserializeLedger, serializeLedger } from "./ledger.js";
import { buildReport, formatReport, reportToJson, type ReportBy } from "./report.js";
import { loadRules } from "./rules.js";
import { LEDGER_FILE, emptyStore, mergeIntoStore, parseImport, readStore, writeFileEnsuringDir, writeStore } from "./store.js";
import { fetchHorizonPayments, getHorizonPassphrase } from "./sources/horizon.js";
import { fetchTransferEvents, getRpcHealth, getRpcPassphrase } from "./sources/rpc-events.js";
import { parseAddress } from "./strkey.js";
import type { FeeRecord, Payment, Store } from "./types.js";

const HELP = `accrual: rebuild Stellar payment history into double-entry books (read-only, no keys needed)

Usage:
  accrual sync     --account <G|C|M|W...> [--account ...] [--from YYYY-MM-DD] [--to YYYY-MM-DD]
                   [--network testnet|mainnet|futurenet|local] [--horizon-url URL] [--rpc-url URL]
                   [--start-ledger N] [--end-ledger N] [--from-file payments.json]
  accrual classify [--rules accrual.rules.yaml]
  accrual export   --format beancount|csv [--out books]
  accrual report   --by agent|task|vendor [--currency USD] [--json]

Common options:
  --data <dir>     working directory for synced data (default .accrual)
  -h, --help       show this help
  -v, --version    show the version

Environment defaults: ACCRUAL_NETWORK, ACCRUAL_HORIZON_URL, ACCRUAL_RPC_URL.
Output is a starting point for an accountant, not tax advice.`;

const NETWORKS: Record<string, { passphrase: string; horizonUrl?: string }> = {
  testnet: { passphrase: "Test SDF Network ; September 2015", horizonUrl: "https://horizon-testnet.stellar.org" },
  mainnet: { passphrase: "Public Global Stellar Network ; September 2015", horizonUrl: "https://horizon.stellar.org" },
  futurenet: { passphrase: "Test SDF Future Network ; October 2022", horizonUrl: "https://horizon-futurenet.stellar.org" },
  local: { passphrase: "Standalone Network ; February 2017" },
};

export class UsageError extends Error {}

function parseDate(text: string | undefined, label: string, endOfDay = false): Date | undefined {
  if (text === undefined) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new UsageError(`${label} must be YYYY-MM-DD, got "${text}"`);
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) throw new UsageError(`${label} is not a valid date: "${text}"`);
  if (endOfDay) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

function parseLedger(text: string | undefined, label: string): number | undefined {
  if (text === undefined) return undefined;
  if (!/^\d+$/.test(text)) throw new UsageError(`${label} must be a positive integer`);
  return Number(text);
}

async function sync(argv: string[], log: (s: string) => void): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      account: { type: "string", multiple: true },
      from: { type: "string" },
      to: { type: "string" },
      network: { type: "string", default: process.env.ACCRUAL_NETWORK ?? "testnet" },
      "horizon-url": { type: "string", default: process.env.ACCRUAL_HORIZON_URL || undefined },
      "rpc-url": { type: "string", default: process.env.ACCRUAL_RPC_URL || undefined },
      "start-ledger": { type: "string" },
      "end-ledger": { type: "string" },
      "from-file": { type: "string" },
      data: { type: "string", default: ".accrual" },
    },
  });
  const network = values.network as string;
  const dataDir = values.data as string;
  const known = NETWORKS[network];
  if (!known) throw new UsageError(`--network must be one of ${Object.keys(NETWORKS).join(", ")}, got "${network}"`);
  const assertNetwork = (passphrase: string, url: string) => {
    if (passphrase !== known.passphrase) throw new UsageError(`${url} serves "${passphrase}", not the ${network} network`);
  };
  const accounts = (values.account ?? []).map((a) => {
    try {
      return parseAddress(a);
    } catch (err) {
      throw new UsageError(`Invalid --account "${a}": ${(err as Error).message}`);
    }
  });
  if (accounts.length === 0 && !values["from-file"]) throw new UsageError("sync needs at least one --account");
  const from = parseDate(values.from, "--from");
  const to = parseDate(values.to, "--to", true);

  let store: Store = (await readStore(dataDir)) ?? emptyStore(network);
  if (store.network !== network) {
    throw new UsageError(`${dataDir} already holds ${store.network} data; use another --data directory for ${network}`);
  }

  const payments: Payment[] = [];
  const fees: FeeRecord[] = [];
  if (values["from-file"]) {
    let imported: ReturnType<typeof parseImport>;
    try {
      imported = parseImport(await readFile(values["from-file"], "utf8"));
    } catch (err) {
      throw new UsageError(`Cannot import ${values["from-file"]}: ${(err as Error).message}`);
    }
    payments.push(...imported.payments);
    fees.push(...imported.fees);
    log(`Imported ${payments.length} payments and ${fees.length} fees from ${values["from-file"]}`);
  }

  for (const account of accounts) {
    const range = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
    if (account.kind === "G" || account.kind === "M") {
      const baseUrl = (values["horizon-url"] as string | undefined) ?? known.horizonUrl;
      if (!baseUrl) throw new UsageError(`--horizon-url is required for network "${network}"`);
      assertNetwork(await getHorizonPassphrase(baseUrl), baseUrl);
      const r = await fetchHorizonPayments({ baseUrl, account: account.base, ...range });
      payments.push(...r.payments);
      fees.push(...r.fees);
      log(`${account.base}: ${r.payments.length} transfers, ${r.fees.length} fees from Horizon`);
    } else {
      const rpcUrl = values["rpc-url"] as string | undefined;
      if (!rpcUrl) throw new UsageError(`--rpc-url (or ACCRUAL_RPC_URL) is required to sync contract account ${account.base}`);
      assertNetwork(await getRpcPassphrase(rpcUrl), rpcUrl);
      let startLedger = parseLedger(values["start-ledger"], "--start-ledger");
      if (startLedger === undefined) {
        // RPC only retains a limited window of events (about 7 days by default). Start a few ledgers inside it,
        // because the oldest retained ledger moves forward while we scan.
        const health = await getRpcHealth(rpcUrl);
        startLedger = Math.min(health.latestLedger, health.oldestLedger + 16);
        log(`No --start-ledger given; scanning the RPC retention window from ledger ${startLedger}.`);
        log("Warning: transfers older than this window are NOT included. Sync contract accounts regularly.");
      }
      const endLedger = parseLedger(values["end-ledger"], "--end-ledger");
      const events = await fetchTransferEvents({
        rpcUrl,
        account: account.base,
        networkPassphrase: known.passphrase,
        startLedger,
        ...(endLedger !== undefined ? { endLedger } : {}),
        ...range,
      });
      payments.push(...events);
      log(`${account.base}: ${events.length} transfers from RPC events`);
    }
  }

  store = mergeIntoStore(store, accounts.map((a) => a.base), payments, fees);
  await writeStore(dataDir, store);
  log(`Store now holds ${store.payments.length} payments and ${store.fees.length} fees in ${join(dataDir, "payments.json")}`);
}

async function classify(argv: string[], log: (s: string) => void): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: { rules: { type: "string", default: "accrual.rules.yaml" }, data: { type: "string", default: ".accrual" } },
  });
  const dataDir = values.data as string;
  const store = await readStore(dataDir);
  if (!store) throw new UsageError(`No synced data in ${dataDir}. Run "accrual sync" first.`);
  const rules = await loadRules(values.rules as string);
  const txs = buildLedger(store, rules);
  await writeFileEnsuringDir(join(dataDir, LEDGER_FILE), serializeLedger(txs));
  const uncategorized = txs.filter((t) => t.postings.some((p) => p.account.endsWith(":Uncategorized"))).length;
  log(`Posted ${txs.length} balanced transactions (${uncategorized} uncategorized) to ${join(dataDir, LEDGER_FILE)}`);
}

async function loadLedger(dataDir: string) {
  try {
    return deserializeLedger(await readFile(join(dataDir, LEDGER_FILE), "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new UsageError(`No ledger in ${dataDir}. Run "accrual classify" first.`);
    throw err;
  }
}

async function exportBooks(argv: string[], log: (s: string) => void): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      format: { type: "string" },
      out: { type: "string", default: "books" },
      rules: { type: "string" },
      data: { type: "string", default: ".accrual" },
    },
  });
  const format = values.format;
  if (format === "ledger" || format === "qbo-csv") throw new UsageError(`Format "${format}" is not implemented yet (see docs/wave-issues.md). Use beancount or csv.`);
  if (format !== "beancount" && format !== "csv") throw new UsageError("--format must be beancount or csv");
  const txs = await loadLedger(values.data as string);
  const out = values.out as string;
  if (format === "beancount") {
    const currency = values.rules ? (await loadRules(values.rules)).reportingCurrency : undefined;
    const path = join(out, "accrual.beancount");
    await writeFileEnsuringDir(path, toBeancount(txs, currency));
    log(`Wrote ${path}`);
  } else {
    const path = join(out, "accrual.csv");
    await writeFileEnsuringDir(path, toCsv(txs));
    log(`Wrote ${path}`);
  }
}

async function report(argv: string[], log: (s: string) => void): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      by: { type: "string", default: "vendor" },
      currency: { type: "string" },
      rules: { type: "string", default: "accrual.rules.yaml" },
      json: { type: "boolean", default: false },
      data: { type: "string", default: ".accrual" },
    },
  });
  if (values.by !== "agent" && values.by !== "task" && values.by !== "vendor") throw new UsageError("--by must be agent, task or vendor");
  const txs = await loadLedger(values.data as string);
  let prices = {};
  let currency = values.currency;
  try {
    const rules = await loadRules(values.rules as string);
    prices = rules.prices;
    currency ??= rules.reportingCurrency;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    currency ??= "USD";
  }
  const rows = buildReport(txs, values.by as ReportBy, currency, prices);
  log(values.json ? reportToJson(rows) : formatReport(rows, values.by as ReportBy, currency));
}

export async function run(argv: string[], log: (s: string) => void = console.log): Promise<void> {
  const [command, ...rest] = argv;
  if (!command || command === "-h" || command === "--help" || command === "help") return log(HELP);
  if (command === "-v" || command === "--version") {
    const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    return log(pkg.version);
  }
  const commands: Record<string, (a: string[], l: (s: string) => void) => Promise<void>> = { sync, classify, export: exportBooks, report };
  const handler = commands[command];
  if (!handler) throw new UsageError(`Unknown command "${command}". Run "accrual --help".`);
  try {
    await handler(rest, log);
  } catch (err) {
    // Unknown or malformed flags are usage errors too.
    if ((err as NodeJS.ErrnoException).code?.startsWith("ERR_PARSE_ARGS")) throw new UsageError((err as Error).message);
    throw err;
  }
}

const entry = process.argv[1];
if (entry && realpathSync(entry) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`accrual: ${message}`);
    process.exitCode = err instanceof UsageError ? 2 : 1;
  });
}
