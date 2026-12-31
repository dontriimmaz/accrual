# Architecture

Accrual is a pipeline of small modules that pass plain data. Nothing in the middle talks to
the network; only the sources do.

```text
 sources/horizon.ts  --+
 sources/rpc-events.ts +--> Payment[] + FeeRecord[] --> store.ts (payments.json)
 store.ts parseImport -+                                       |
                                                               v
                          rules.ts (Rules) ---------> classify.ts buildLedger
                                                               |
                                                               v
                                                     LedgerTx[] (ledger.ts, ledger.json)
                                                               |
                                              +----------------+----------------+
                                              v                                 v
                                  export/beancount.ts, csv.ts               report.ts
```

## Data model (`types.ts`)

- `Payment`: one transfer, from a source. Amounts are strings of stroops (JSON safe).
  `id` is unique and stable (`op:<id>`, `op:<id>:<n>`, `ev:<id>`).
- `FeeRecord`: a fee paid by an account.
- `Store`: network, accounts, payments, fees; the content of `payments.json`.
- `LedgerTx` and `Posting`: balanced double-entry output. Posting amounts are `bigint`.

## Modules

| Module | Responsibility | Depends on |
|---|---|---|
| `cli.ts` | Parses flags with `node:util` `parseArgs` (strict), maps errors to exit codes, wires everything | all |
| `strkey.ts` | Encode and decode `G`, `C`, `M`, `W` strkeys with CRC-16 check; split muxed addresses | none |
| `amount.ts` | `parseAmount`, `formatAmount`, `mulPrice` | none |
| `store.ts` | Read and write `payments.json`, validate imports, merge by id | `strkey`, `types` |
| `sources/http.ts` | `fetchWithRetry` (429, 502, 503, 504), `getJson`, `HttpError` | none |
| `sources/horizon.ts` | Page Horizon payments and transactions newest first, map operations to `Payment` and fees | `http`, `amount`, `strkey` |
| `sources/rpc-events.ts` | `getEvents` paging with filters, decode events, verify asset names | `http`, `strkey`, `@stellar/stellar-sdk` |
| `rules.ts` | Parse and validate the YAML rules into `Rules` | `yaml`, `prices`, `strkey` |
| `prices.ts` | Price table, `convert` | `amount` |
| `classify.ts` | Payments and fees to `LedgerTx`; commodity names; de-duplication | `rules`, `ledger` |
| `ledger.ts` | `assertBalanced`, sorting, (de)serialisation | `types` |
| `export/*.ts` | Pure functions `LedgerTx[] -> string` | `amount` |
| `report.ts` | Totals per tag, conversion, text and JSON | `prices`, `amount` |

## Design decisions

- **Integer stroops everywhere.** `bigint` internally, decimal text only at the edges
  (`formatAmount`, exports). JSON uses strings because JSON numbers cannot carry 64-bit
  integers exactly.
- **Own strkey codec.** G, C, M and W are handled in `strkey.ts`, so address handling does
  not depend on the SDK knowing a newer prefix (`W`, CAP-0084). Tests compare it with the
  SDK's validators. The SDK is used for XDR decoding and for deriving a Stellar Asset
  Contract id.
- **Sources are read-only and injectable.** Each takes a `fetchImpl`, so tests serve fake
  responses, and users can add auth or proxies.
- **Horizon newest-first.** Collections are read with `order=desc`, so a bounded `--from`
  stops early instead of reading the account's whole history. Records inside `[from, to)`
  are kept; paging stops when a page contains a record before `from`.
- **RPC paging by cursor.** `startLedger`/`endLedger` and `pagination.cursor` are mutually
  exclusive in the RPC API, so only the first request sends the ledger bounds. An empty
  page is not the end (a request scans a bounded number of ledgers); the loop stops when
  the cursor's ledger reaches the latest or the requested end ledger.
- **Asset names from events are verified.** The fourth topic of a Stellar Asset Contract
  event names an asset; it is believed only if the contract id derived from it equals the
  event's contract id.
- **De-duplicate at classify time**, not at sync time: the store keeps what each source
  said, and `classify` decides which duplicate to drop. This keeps `payments.json` a
  faithful record of what was collected.
- **Unmatched money is never dropped.** It goes to `Expenses:Uncategorized` or
  `Income:Uncategorized`, and `classify` counts these.
- **Reserved tags.** `agent`, `vendor`, `muxid` and `txhash` are written by Accrual; rules
  cannot set them, so reports and exports can rely on them.
- **Look-alike assets stay distinct.** Commodity names carry an issuer suffix unless mapped.
- **Everything is deterministic.** Sorting is by time then id; no clocks, randomness or
  network in `classify`, `export` or `report`.

## How a payment becomes a transaction (`classify.ts`)

1. `dedupeAcrossSources` removes RPC records matched one-to-one by Horizon records.
2. For each payment, ownership is checked: `from` or `to` in `store.accounts` or
   `rules.accounts`. If neither, the payment is skipped.
3. The counterparty and its mux id are the other side's (`to`/`toMuxId` for outgoing,
   `from`/`fromMuxId` for incoming). Rules are applied unless both sides are owned.
4. Tags are assembled: rule tags, then `agent`, `vendor`, `muxid`.
5. Postings: debit and credit in one commodity; if the payment has a different sent asset or
   amount, four postings through `Equity:Conversions`.
6. Each fee of an owned payer becomes a two-posting transaction.
7. Every transaction is checked with `assertBalanced`; all are sorted.

## Error design

`UsageError` (in `cli.ts`) marks errors the user can fix with the command line; the process
exit code is 2 for those and 1 for any other thrown error. `RulesError` marks invalid
rules. `UnbalancedError` is an internal consistency check. Sources throw plain `Error` or
`HttpError` with the URL or RPC method in the message.
