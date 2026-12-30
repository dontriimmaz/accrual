# Wave issues

Open tasks, each sized for one contributor in a one-week Wave sprint.
Points: Trivial 100, Medium 150, High 200.

Every task starts from the same setup and must keep CI green:

```sh
npm ci
npm run check   # typecheck, lint, test, build
```

`scripts/create-issues.sh` turns each `## ` section of this page into a GitHub
issue, so keep the layout: a commit-style title, the `Complexity` and `Type`
lines, then `### Summary`, `### Acceptance Criteria` and `### Tech Stack`.

---

## feat(export): hledger and ledger-cli journal export

- Complexity: Medium
- Type: feature

### Summary

`accrual export --format ledger` is reserved but prints "not implemented yet".
Accountants who use hledger or Ledger-cli want the same books in their format.

Add `src/export/ledger.ts` with `toLedger(txs)` and wire `--format ledger` in
`src/cli.ts` to write `books/accrual.journal`. Ledger syntax differs from
Beancount: no `open` or `commodity` directives are required, the transaction
header is `2026-11-03 * Payee | narration`, amounts are `5.0000000 USDC`, and
tags go in a `; key: value` comment line. Account names already follow the
Beancount rules, which Ledger also accepts.

Affected files: `src/export/ledger.ts` (new), `src/cli.ts`, `src/index.ts`,
`test/export.test.ts`, `test/golden/`.

Test command: `npm test`

### Acceptance Criteria

- [ ] `accrual export --format ledger` writes `accrual.journal` with one entry per transaction.
- [ ] A golden file `test/golden/example.journal` is generated from `examples/` and checked in.
- [ ] A test checks that every entry sums to zero per commodity.
- [ ] Narrations and payees containing quotes, pipes and newlines produce a valid journal.
- [ ] The README export table and `docs/reference/cli.md` list the format.

### Tech Stack

TypeScript, Vitest, hledger or Ledger-cli syntax.

## feat(receipts): import x402 and MPP receipt logs and match them to payments

- Complexity: High
- Type: feature

### Summary

On-chain history shows who was paid and the memo, not which request or task the
payment served. Agents that pay over x402 or MPP can log a receipt per request
(URL, vendor, task id, amount, asset, time, transaction hash). Accrual should
read such a log and attach it to the matching payment.

Add `accrual sync --receipts receipts.jsonl`. Define the receipt line format in
`docs/reference/receipts.md` (JSON Lines: `txHash`, optional `url`, `vendor`,
`task`, `agent`). Match by `txHash` first, and by `(payer, payee, asset, amount)`
within a time window when the hash is missing. Store the matched fields on the
payment so `classify` can tag `task`, `vendor` and `url`, and let rules match on
the URL host.

Affected files: `src/receipts.ts` (new), `src/types.ts`, `src/store.ts`,
`src/classify.ts`, `src/rules.ts`, `src/cli.ts`.

Test command: `npm test`

### Acceptance Criteria

- [ ] Receipts match by transaction hash and by the amount-and-time fallback, and an ambiguous fallback match is reported, not guessed.
- [ ] Unmatched receipts are listed in the `sync` output.
- [ ] Rules accept `match.urlHost` and tags can use `$task` and `$url`.
- [ ] The CSV export gains a `url` column; the existing golden files are updated.
- [ ] Tests cover malformed lines (with line numbers in the error) and duplicate receipts.

### Tech Stack

TypeScript, Vitest, JSON Lines. x402 and MPP specifications for the receipt fields.

## feat(prices): historical price lookup with caching

- Complexity: Medium
- Type: feature

### Summary

Prices come only from the `prices:` table in the rules file, one fixed rate per
commodity. Books for a month need the rate on the day of each payment.

Add a dated price table: `prices.USD.XLM` accepts either a number or a map of
`YYYY-MM-DD: rate`, and `accrual report --prices prices.csv` loads a CSV
(`date,commodity,currency,price`). Look up the latest rate on or before the
transaction date and report which date was used. Cache nothing on the network
side: this task is the local, file-based lookup. A live price source is a
separate task.

Affected files: `src/prices.ts`, `src/rules.ts`, `src/report.ts`, `src/cli.ts`,
`test/` (new `prices.test.ts`).

Test command: `npm test`

### Acceptance Criteria

- [ ] `convert` takes a date and picks the latest rate on or before it.
- [ ] A commodity with no rate on or before the date reports "no price", not zero.
- [ ] The report converts each transaction at its own date, not the period end.
- [ ] CSV parsing rejects malformed rows with the line number.
- [ ] Tests cover a rate change in the middle of a month and a date before the first rate.

### Tech Stack

TypeScript, Vitest.

## feat(export): QuickBooks and Xero friendly CSV

- Complexity: Medium
- Type: feature

### Summary

`--format qbo-csv` is reserved but not implemented. QuickBooks Online and Xero
import bank-style CSV files (date, description, amount) and journal CSVs.

Add `src/export/qbo.ts` that writes two files: a bank-statement CSV for one
wallet account (`Date,Description,Amount`, outflows negative) and a
manual-journal CSV (`Date,Description,Account,Debit,Credit`). Use the reporting
currency only when every posting in the transaction has a price; otherwise
write the native commodity and say so in the file name.

Affected files: `src/export/qbo.ts` (new), `src/cli.ts`, `src/index.ts`,
`test/export.test.ts`, `test/golden/`.

Test command: `npm test`

### Acceptance Criteria

- [ ] `accrual export --format qbo-csv --account Assets:Agents:Researcher` writes both files.
- [ ] Dates use `YYYY-MM-DD` and amounts use `.` as decimal separator without thousands separators.
- [ ] Golden files are generated from `examples/` and checked in.
- [ ] Debit and credit columns sum to the same total in a test.
- [ ] `docs/reference/cli.md` documents the columns.

### Tech Stack

TypeScript, Vitest, CSV.

## feat(sync): incremental sync that continues from the last synced time

- Complexity: Medium
- Type: feature

### Summary

`accrual sync` re-reads the whole requested range every run. For a monthly
close, running `accrual sync --account G...` should fetch only what is new.

Record, per account and source, the newest ledger close time (Horizon) or
ledger (RPC) already stored, in `payments.json`. Add `--since-last` to start from
it, with a small overlap so late records are not missed; the existing
de-duplication by id keeps the result idempotent. Print what the starting point
was. Without the flag behavior does not change.

Affected files: `src/types.ts`, `src/store.ts`, `src/cli.ts`, `test/cli.test.ts`.

Test command: `npm test`

### Acceptance Criteria

- [ ] The store version stays readable: old files without the new field still load.
- [ ] `--since-last` on an empty store behaves like a normal sync.
- [ ] A test uses a fake Horizon to check that the second run requests only the newer range.
- [ ] Running with `--since-last` twice produces the same `payments.json`.
- [ ] The README sync section describes the flag and its overlap.

### Tech Stack

TypeScript, Vitest, Horizon REST API.

## feat(sources): Galexie data-lake source for long ranges

- Complexity: High
- Type: feature

### Summary

Stellar RPC keeps only a few days of events. Contract accounts older than that
cannot be rebuilt from RPC. Galexie exports `LedgerCloseMeta` files to object
storage, which keep full history.

Add `src/sources/datalake.ts` and `accrual sync --datalake <path-or-url>` that
reads exported ledger files for a ledger range, decodes SAC and SEP-41
`transfer` events from the transaction meta, and returns the same `Payment`
records as the RPC source. Start with a local directory of exported files and
document the layout it expects.

Affected files: `src/sources/datalake.ts` (new), `src/sources/rpc-events.ts`
(share the event decoding), `src/cli.ts`, `docs/reference/cli.md`.

Test command: `npm test`

### Acceptance Criteria

- [ ] A small exported ledger file checked into `test/fixtures/` decodes to the expected payments.
- [ ] The decoded payments are identical to what the RPC source produces for the same events.
- [ ] A missing ledger in the range is an error that names the ledger.
- [ ] Memory use stays flat on a long range: ledgers are read one at a time.
- [ ] The README says which Galexie version and file layout was tested.

### Tech Stack

TypeScript, `@stellar/stellar-sdk` XDR types, Galexie `LedgerCloseMeta` exports.

## test(sources): record real testnet responses as fixtures

- Complexity: Medium
- Type: test

### Summary

The Horizon and RPC tests use hand-built responses shaped like the documented
API. Real responses are the best protection against API drift.

Add `scripts/record-fixtures.mjs` that, for a throwaway Friendbot-funded testnet
account, makes a payment, a path payment and a SAC transfer, then saves the raw
Horizon operation pages and RPC `getEvents` response into `test/fixtures/`. Add
tests that run the sources against a fake server serving those files. The
script is run by hand; tests must not need the network.

Affected files: `scripts/record-fixtures.mjs` (new), `test/fixtures/`,
`test/horizon.test.ts`, `test/rpc-events.test.ts`.

Test command: `npm test`

### Acceptance Criteria

- [ ] Fixtures contain no secret keys; test addresses are public keys only.
- [ ] Tests assert the exact payments decoded from the recorded pages.
- [ ] The script prints the commands and the Horizon and RPC versions it recorded against.
- [ ] CONTRIBUTING.md explains how to re-record.
- [ ] The tests pass offline.

### Tech Stack

TypeScript, Node.js, Vitest, Horizon and Stellar RPC on testnet.

## test(export): validate the Beancount output with bean-check in CI

- Complexity: Trivial
- Type: test

### Summary

Tests check the Beancount text structurally, but nothing runs real Beancount on
it. Add a CI job that installs `beancount` with pip, runs `bean-check` on
`test/golden/example.beancount` and on the output of `npm run demo`, and fails
if there are errors.

Affected files: `.github/workflows/ci.yml`, `CONTRIBUTING.md`.

Test command: `bean-check test/golden/example.beancount`

### Acceptance Criteria

- [ ] CI has a `beancount` job that pins the `beancount` version.
- [ ] The job fails when a posting is unbalanced (checked once by hand and noted in the pull request).
- [ ] CONTRIBUTING.md says how to run the check locally.
- [ ] Any Beancount error found in the existing output is fixed in `src/export/beancount.ts` with a test.

### Tech Stack

GitHub Actions, Python, Beancount.

## feat(action): GitHub Action that builds monthly books

- Complexity: Medium
- Type: feature

### Summary

Teams want books refreshed monthly without running the CLI by hand. Add a
reusable workflow `.github/workflows/monthly-books.yml` (`workflow_call` and
`workflow_dispatch`) that takes accounts, a rules file path and a network, runs
`sync`, `classify` and `export`, and uploads `books/` as an artifact. It needs
no secrets: Accrual is read-only, and the RPC URL is an optional input.

Affected files: `.github/workflows/monthly-books.yml` (new), `README.md`,
`docs/guides/`.

Test command: `npm run check` and a manual workflow run on a fork.

### Acceptance Criteria

- [ ] Inputs are `accounts`, `rules`, `network`, `from`, `to` and `rpc-url`.
- [ ] Defaults `from` and `to` to the previous calendar month in UTC.
- [ ] The artifact contains the Beancount and CSV files.
- [ ] A docs page shows how to call the workflow from another repository.
- [ ] The workflow is exercised on an example repository and the run link is in the pull request.

### Tech Stack

GitHub Actions, Node.js.

## docs(guides): per-customer sub-accounts with muxed contract addresses

- Complexity: Trivial
- Type: docs

### Summary

Since Protocol 30 payments can go to `W...` muxed contract addresses (CAP-0084).
Rules can already match on `muxId`, and `examples/accrual.rules.yaml` has one
rule. Add a short worked guide that shows two customers paying through one
contract account, how a rule per mux id gives each a vendor and an account, and
the resulting Beancount and report.

Affected files: `docs/guides/muxed-sub-accounts.md` (new), `docs/SUMMARY.md`,
`examples/`.

Test command: `npm run demo`

### Acceptance Criteria

- [ ] The guide includes an example payments file and rules file that run with `npm run demo` style commands.
- [ ] Output shown in the guide is copied from a real run.
- [ ] The guide links the CAP-0084 text.
- [ ] `docs/SUMMARY.md` lists the page.

### Tech Stack

Markdown, GitBook, Accrual CLI.
