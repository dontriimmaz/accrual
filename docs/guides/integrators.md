# Using the library

This guide is for developers who want to fetch, classify and export from their own
code: a billing service, a dashboard, a scheduled job. The function-by-function
reference is [TypeScript library](../reference/library.md).

## 1. Install

Accrual is not published to npm. Two ways to use it from another project:

**A. Pack a tarball** (works without publishing, and is how the steps below were
verified):

```sh
git clone https://github.com/dontriimmaz/accrual
cd accrual
npm ci
npm run build
npm pack                      # writes accrual-0.1.0.tgz
```

```sh
cd /path/to/your-project
npm install /path/to/accrual/accrual-0.1.0.tgz
```

The tarball contains `dist/`, `examples/`, `CHANGELOG.md`, `README.md`, `LICENSE` and
`package.json` (40 files, about 31 kB). `npm install` pulls in the runtime
dependencies, `@stellar/stellar-sdk` 17.5.0 and `yaml` 2.9.1, and puts an `accrual`
binary in `node_modules/.bin`.

**B. Link the clone** during development: `npm link` in the clone, then
`npm link accrual` in your project.

Installing straight from a git URL does not work yet: `dist/` is git-ignored and there is
no `prepare` script, so nothing would be built. Use the tarball.

Your project must be an ES module (`"type": "module"` in `package.json`) on Node.js
22.12 or later. The package ships `.d.ts` files, so TypeScript users get types from
`import ... from "accrual"`.

## 2. From a file to books (offline)

This script was run against the installed tarball and the bundled example data:

```js
import { readFile } from "node:fs/promises";
import {
  buildLedger, buildReport, emptyStore, formatReport, loadRules,
  mergeIntoStore, parseImport, toBeancount, toCsv,
} from "accrual";

const rules = await loadRules("node_modules/accrual/examples/accrual.rules.yaml");
const { payments, fees } = parseImport(await readFile("node_modules/accrual/examples/payments.json", "utf8"));
const store = mergeIntoStore(emptyStore("testnet"), Object.keys(rules.accounts), payments, fees);

const txs = buildLedger(store, rules);   // throws UnbalancedError if any transaction does not balance
console.log(`${txs.length} transactions`);
console.log(formatReport(buildReport(txs, "agent", "USD", rules.prices), "agent", "USD"));
const beancount = toBeancount(txs, rules.reportingCurrency);
const csv = toCsv(txs);
```

```text
12 transactions
Spending by agent (reporting currency USD)
AGENT       TXS  NATIVE TOTALS                  USD
researcher  9    0.0000550 XLM, 4.6500000 USDC  4.6500066
writer      1    3.2500000 USDC                 3.2500000
```

`buildLedger` is pure: the same `store` and `rules` always give the same transactions.
It does no I/O and does not write files, so you can call it on data from a database.

## 3. From the network

```js
import { fetchHorizonPayments, getHorizonPassphrase, mergeIntoStore, emptyStore } from "accrual";

const baseUrl = "https://horizon-testnet.stellar.org";
const passphrase = await getHorizonPassphrase(baseUrl);
if (passphrase !== "Test SDF Network ; September 2015") throw new Error("wrong network");

const { payments, fees } = await fetchHorizonPayments({
  baseUrl,
  account: "G...",
  from: new Date("2026-11-01T00:00:00Z"),   // inclusive
  to: new Date("2026-12-01T00:00:00Z"),     // exclusive
});
const store = mergeIntoStore(emptyStore("testnet"), ["G..."], payments, fees);
```

For contract accounts:

```js
import { fetchTransferEvents, getRpcHealth, getRpcPassphrase } from "accrual";

const rpcUrl = "https://rpc.example";
const networkPassphrase = await getRpcPassphrase(rpcUrl);
const { latestLedger, oldestLedger } = await getRpcHealth(rpcUrl);
const payments = await fetchTransferEvents({
  rpcUrl, account: "C...", networkPassphrase,
  startLedger: Math.max(oldestLedger + 16, latestLedger - 17_280),  // about one day
});
```

Points to handle in your code (the CLI does them for you):

- **Check the network.** The fetch functions do not verify that the server serves the
  network you think it does. `networkPassphrase` for RPC is also used to verify asset
  names in events, so pass the real one.
- **Retention.** `startLedger` must be inside the RPC server's window or the call fails.
- **Merge, do not replace.** Use `mergeIntoStore` so repeated runs accumulate and
  duplicates collapse by id. For RPC data, keep earlier results: the server forgets
  them.
- **Dates.** `from` and `to` are `Date` objects; the CLI converts `YYYY-MM-DD` to
  midnight UTC and adds a day for `to`.

## 4. Customising the HTTP layer

Both sources accept `fetchImpl`, a function with the shape of `fetch`:

```js
const fetchImpl = (url, init) =>
  fetch(url, { ...init, headers: { ...init?.headers, authorization: `Bearer ${process.env.RPC_TOKEN}` } });
await fetchTransferEvents({ rpcUrl, account, networkPassphrase, startLedger, fetchImpl });
```

Use it for authenticated RPC providers, proxies, timeouts and logging. Retries on
429/502/503/504 happen inside the library around whatever `fetchImpl` returns. The same
hook lets you test without a network: return `new Response(JSON.stringify(body))` for
the routes you expect, as `test/horizon.test.ts` and `test/rpc-events.test.ts` do.

## 5. Working with the result

A `LedgerTx` is plain data, so you can filter and aggregate it yourself:

```js
const feeStroops = txs
  .filter((tx) => tx.tags.vendor === "Stellar network")
  .flatMap((tx) => tx.postings)
  .filter((p) => p.account === "Expenses:NetworkFees")
  .reduce((sum, p) => sum + p.amount, 0n);        // bigint, in stroops
```

Rules for amounts:

- `Posting.amount` is a `bigint`. Never convert it with `Number()`; use `formatAmount`
  for display.
- `Payment.amount` is a decimal string of stroops; convert with `BigInt(...)`.
- To store ledgers, use `serializeLedger` / `deserializeLedger`. `JSON.stringify` cannot
  serialise `bigint`.

## 6. Running the CLI from code

`run(argv, log)` in `dist/cli.js` is the CLI's entry point and is what the demo uses. It
throws a `UsageError` (also exported from `dist/cli.js`) for the errors the CLI maps to exit
code 2:

```js
import { run } from "accrual/dist/cli.js";
await run(["sync", "--from-file", "payments.json", "--data", ".accrual"], console.log);
```

This is outside the documented entry point and may change before 1.0.

## Error handling

| You see | Class | Meaning |
|---|---|---|
| `RulesError` | `RulesError` | Invalid rules; the message names the path |
| `UnbalancedError` | `UnbalancedError` | A built transaction did not balance (internal check) |
| `HttpError` | `HttpError` (has `status`) | A non-OK Horizon or RPC HTTP response |
| `Error: RPC getEvents error -32600: ...` | `Error` | A JSON-RPC error from the server |
| `Error: Horizon history exceeds 1000 pages...` | `Error` | Range too large; narrow `from`/`to` |
| `TypeError: fetch failed` | `TypeError` | Connection failure |

All messages are listed in [Errors](../reference/errors.md).

## Stability

The package is pre-1.0. Function names, option names and data-file formats can change
between 0.x versions; the changelog records changes. Pin the exact version you tested.
