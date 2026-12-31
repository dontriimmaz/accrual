# TypeScript library

Everything the CLI does is available as plain functions. The package is an ES
module (`"type": "module"`) with type declarations; its entry point is
`dist/index.js`, and the same build provides the `accrual` binary
(`dist/cli.js`). Accrual is not published to npm yet; see
[Using the library](../guides/integrators.md) for how to install it from a clone or
a packed tarball.

```ts
import { buildLedger, loadRules, parseImport, toBeancount } from "accrual";
```

All amounts are `bigint` stroops unless a type says otherwise. Functions never mutate
their arguments.

## Amounts (`amount`)

| Export | Signature | Notes |
|---|---|---|
| `STROOPS_PER_UNIT` | `10_000_000n` | |
| `parseAmount` | `(text: string) => bigint` | `"12.5"` to `125000000n`. Optional leading `-`. Surrounding spaces are trimmed. Throws `Invalid amount: "<x>"` or `Amount "<x>" has more than 7 decimal places` (extra zeros beyond the seventh place are accepted) |
| `formatAmount` | `(stroops: bigint) => string` | Always seven decimals: `125000000n` to `"12.5000000"` |
| `mulPrice` | `(stroops: bigint, price: bigint) => bigint` | `price` is a seven-decimal amount in stroops (`parseAmount("0.12")`). Rounds half away from zero |

## Addresses (`strkey`)

| Export | Signature | Notes |
|---|---|---|
| `AddressKind` | `"G" \| "C" \| "M" \| "W"` | |
| `ParsedAddress` | `{ kind, base: string, muxId?: string }` | `base` is the underlying `G` or `C` address; `muxId` a decimal string for `M` and `W` |
| `parseAddress` | `(text: string) => ParsedAddress` | Throws on a bad checksum, character, length or version byte |
| `isAddress` | `(text: string) => boolean` | `parseAddress` without throwing |
| `muxAddress` | `(base: string, muxId: string) => string` | `G` to `M`, `C` to `W`. Throws for other kinds |
| `encodeStrkey` | `(kind, payload: Uint8Array) => string` | Low-level SEP-0023 encoder |
| `decodeStrkey` | `(text) => { kind, payload }` | Low-level decoder; checks CRC-16 and payload length (32 bytes for G and C, 40 for M and W) |

## Types (`types`)

```ts
interface Payment {
  id: string;                       // "op:<id>", "op:<id>:<n>" or "ev:<id>"
  source: "horizon" | "rpc";
  time: string;                     // ISO 8601 UTC
  txHash: string;
  from: string; to: string;         // base G or C addresses
  fromMuxId?: string; toMuxId?: string;
  asset: string;                    // "native", "CODE:ISSUER" or a C... id
  amount: string;                   // whole stroops
  sentAsset?: string; sentAmount?: string;   // path payments
  memo?: string;
}
interface FeeRecord { txHash: string; time: string; payer: string; amount: string }
interface Store { version: 1; network: string; accounts: string[]; payments: Payment[]; fees: FeeRecord[] }
interface Posting { account: string; amount: bigint; commodity: string }
interface LedgerTx {
  id: string; date: string; time: string; narration: string; payee?: string;
  txHash: string; tags: Record<string, string>; postings: Posting[];
}
```

Field meanings are in [Data files](data.md). Note that `Payment.amount` is a string
while `Posting.amount` is a `bigint`.

## Rules and prices (`rules`, `prices`)

| Export | Signature | Notes |
|---|---|---|
| `parseRules` | `(yaml: string) => Rules` | Throws `RulesError` (see [Errors](errors.md#rules-file)), or the YAML library's error for invalid YAML. An empty string gives empty rules |
| `loadRules` | `(path: string) => Promise<Rules>` | Reads the file, then `parseRules`. Rejects with the `ENOENT` error if missing |
| `EMPTY_RULES` | `Rules` | USD, no accounts, assets, prices or rules |
| `RulesError` | class extends `Error` | |
| `Rules` | `{ reportingCurrency, accounts: Record<string, AccountInfo>, assets: Record<string, string>, prices: PriceTable, rules: Rule[] }` | `accounts` is keyed by base address |
| `AccountInfo` | `{ name: string; agent?: string }` | |
| `Rule` | `{ match: RuleMatch; post?: string; vendor?: string; tag?: Record<string, string> }` | |
| `RuleMatch` | `{ counterparty?, muxId?, memo?, memoPrefix?, asset?, direction?: "in" \| "out" }` | |
| `PriceTable` | `Record<currency, Record<commodity, bigint>>` | Prices as seven-decimal stroop-scaled bigints |
| `parsePriceTable` | `(raw: Record<string, Record<string, string>>) => PriceTable` | |
| `convert` | `(amount: bigint, commodity: string, currency: string, prices: PriceTable) => bigint \| undefined` | `undefined` when no price; 1:1 when commodity equals currency |

## Classification (`classify`)

| Export | Signature | Notes |
|---|---|---|
| `buildLedger` | `(store: Store, rules: Rules) => LedgerTx[]` | The core: de-duplicates, books payments and fees, checks every transaction balances (throws `UnbalancedError`), returns them sorted. Owned accounts are `store.accounts` plus the keys of `rules.accounts` |
| `commodityFor` | `(asset: string, rules: Pick<Rules, "assets">) => string` | Commodity symbol for an asset string |
| `dedupeAcrossSources` | `(payments: Payment[]) => Payment[]` | Drops one RPC record per matching Horizon record |
| `ACCOUNT_FEES` | `"Expenses:NetworkFees"` | |
| `ACCOUNT_UNCATEGORIZED_EXPENSE` | `"Expenses:Uncategorized"` | |
| `ACCOUNT_UNCATEGORIZED_INCOME` | `"Income:Uncategorized"` | |
| `ACCOUNT_CONVERSIONS` | `"Equity:Conversions"` | |

## Ledger (`ledger`)

| Export | Signature | Notes |
|---|---|---|
| `assertBalanced` | `(tx: LedgerTx) => void` | Throws `UnbalancedError` unless each commodity sums to zero |
| `UnbalancedError` | class extends `Error` | |
| `sortTransactions` | `(txs) => LedgerTx[]` | By time, then id; returns a copy |
| `serializeLedger` | `(txs) => string` | The `ledger.json` text (amounts as strings) |
| `deserializeLedger` | `(json: string) => LedgerTx[]` | Throws `Unsupported ledger file version` |

## Store (`store`)

| Export | Signature | Notes |
|---|---|---|
| `PAYMENTS_FILE`, `LEDGER_FILE` | `"payments.json"`, `"ledger.json"` | |
| `emptyStore` | `(network: string) => Store` | |
| `readStore` | `(dataDir: string) => Promise<Store \| undefined>` | `undefined` when the file does not exist |
| `writeStore` | `(dataDir, store) => Promise<void>` | Creates the directory |
| `writeFileEnsuringDir` | `(path, content) => Promise<void>` | |
| `parseImport` | `(json: string) => { payments, fees }` | Validates an import file; throws with the reasons in [Data files](data.md#import-validation) |
| `mergeIntoStore` | `(store, accounts: string[], payments, fees) => Store` | Merges by payment id and by fee tx hash plus payer; sorts; returns a new store |

## Sources (`sources/horizon`, `sources/rpc-events`, `sources/http`)

```ts
fetchHorizonPayments(opts: HorizonOptions): Promise<{ payments: Payment[]; fees: FeeRecord[] }>
getHorizonPassphrase(baseUrl: string, fetchImpl?: FetchLike): Promise<string>

interface HorizonOptions {
  baseUrl: string;      // Horizon root URL
  account: string;      // G (an M is reduced to its base); C and W throw
  from?: Date;          // inclusive lower bound on close time
  to?: Date;            // exclusive upper bound
  fetchImpl?: FetchLike;
  pageLimit?: number;   // default 200
  maxPages?: number;    // default 1000
}

fetchTransferEvents(opts: RpcEventsOptions): Promise<Payment[]>
decodeTransferEvent(event: RpcEvent, networkPassphrase: string): Payment | undefined
transferFilters(account: string): object[]     // the four getEvents filters used
getRpcHealth(rpcUrl: string, fetchImpl?: FetchLike): Promise<RpcHealth>
getRpcPassphrase(rpcUrl: string, fetchImpl?: FetchLike): Promise<string>

interface RpcEventsOptions {
  rpcUrl: string;
  account: string;           // C (a W is reduced to its base); G and M throw
  networkPassphrase: string; // used to verify claimed asset names
  startLedger: number;       // inclusive; must be inside the server's retention window
  endLedger?: number;        // exclusive
  from?: Date; to?: Date;    // close-time filter applied after fetching
  fetchImpl?: FetchLike; pageLimit?: number; maxPages?: number;
}
interface RpcHealth { status: string; latestLedger: number; oldestLedger: number }
interface RpcEvent { type; ledger; ledgerClosedAt; contractId?; id; topic: string[]; value: string; txHash; inSuccessfulContractCall? }
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>
class HttpError extends Error { status: number }
```

`fetchImpl` replaces the global `fetch`. The tests use it to serve fake Horizon and
RPC responses, and you can use it to add authentication headers or a proxy.
`fetchHorizonPayments` does **not** itself check the network passphrase; the CLI
calls `getHorizonPassphrase` and `getRpcPassphrase` first, and a library caller
should too. `decodeTransferEvent` returns `undefined` for anything that is not a
successful, well-formed token `transfer` with a non-negative `i128` amount.
Requests are retried on 429, 502, 503 and 504 only; `HttpError` carries the status.

## Exports and reports

| Export | Signature | Notes |
|---|---|---|
| `toBeancount` | `(txs: LedgerTx[], operatingCurrency?: string) => string` | The text of `accrual.beancount` |
| `toCsv` | `(txs: LedgerTx[]) => string` | The text of `accrual.csv` |
| `buildReport` | `(txs, by: ReportBy, currency: string, prices: PriceTable) => ReportRow[]` | `ReportBy` is `"agent" \| "task" \| "vendor"` |
| `ReportRow` | `{ key: string; totals: Record<string, bigint>; converted?: bigint; count: number }` | `converted` absent when a price is missing |
| `formatReport` | `(rows, by, currency) => string` | The text table |
| `reportToJson` | `(rows) => string` | The `--json` text |

## Not exported from the entry point

The CLI runner (`run(argv, log)` and `UsageError`) is in `dist/cli.js`; the offline
demo imports `run` from there. The CSV header constant and the HTTP retry helpers
are internal. The package has no `exports` map, so deep imports such as
`accrual/dist/cli.js` resolve, but only the entry point is the supported surface.

## Minimal example

```ts
import { readFile } from "node:fs/promises";
import { buildLedger, emptyStore, loadRules, mergeIntoStore, parseImport, toCsv } from "accrual";

const rules = await loadRules("accrual.rules.yaml");
const { payments, fees } = parseImport(await readFile("payments.json", "utf8"));
const store = mergeIntoStore(emptyStore("testnet"), Object.keys(rules.accounts), payments, fees);
console.log(toCsv(buildLedger(store, rules)));
```
