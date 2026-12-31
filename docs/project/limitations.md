# Limitations and known gaps

This page lists, factually, what Accrual 0.1.0 does not do, where its behaviour is
narrower than you might assume, and what has and has not been verified. Open work
that addresses many of these is in [Wave issues](../wave-issues.md).

## Verification status

| What | Status |
|---|---|
| Unit and end-to-end tests (48 tests in 8 files) | Pass offline in CI and locally. They use fake Horizon and RPC servers with response shapes taken from the documented APIs, real XDR built with the SDK for RPC events, and golden files for the exports |
| Offline demo (`npm run demo`) | Runs in CI |
| Testnet example (`npm run testnet`), classic accounts via public testnet Horizon | Run by hand on 2026-12-22 and again on 2026-12-31: funded two throwaway accounts, made payments, synced, classified, reported, exported |
| Classic account walkthrough (Horizon) | Run on 2026-12-31 on public testnet; the output in the [guide](../guides/classic-account-horizon.md) is from that run, and a repeated sync into a second directory produced identical `payments.json` and `ledger.json` |
| Contract account sync via RPC `getEvents` on public testnet | Run on 2026-12-31: a bounded range (1,600 ledgers) of a busy third-party contract returned 2,554 transfers in 13 seconds and classified and exported cleanly; a default-window sync of a quiet contract (6 transfers) took 31 seconds. A default-window sync of the busy contract did not finish within 200 seconds |
| `W...` events, CAP-0067 map-form events from a live server, a contract account the project owns | Not run against a live server. Decoding is tested with real XDR built by the SDK |
| Mainnet, futurenet, local standalone network | Not run |
| Beancount output checked with `bean-check` | Not run (tool not installed in the environment used). Balance and account-opening properties are tested |
| Windows | The runs described on this page used Windows 11 and Node.js 24.15.0. CI runs on `ubuntu-latest` |

## Not implemented

- `accrual export --format ledger` (Ledger-cli and hledger) and `--format qbo-csv`
  (QuickBooks/Xero CSV): recognised and rejected with exit code 2.
- x402 and MPP receipt import and matching: payments are attributed through memos and
  mux ids only.
- Historical and live prices. Prices are a fixed table in the rules file and apply to
  `report` only.
- Incremental sync that resumes from the last synced time. Every `sync` re-reads the
  requested range and merges.
- A data-lake source for long ranges of contract history.
- A GitHub Action for monthly books.

## Coverage of on-chain activity

- Horizon operations booked: `payment`, `path_payment_strict_send`,
  `path_payment_strict_receive`, `create_account`, `account_merge`, and Stellar Asset
  Contract balance changes (`transfer`, `mint`, `burn`, `clawback`) on
  `invoke_host_function`. Everything else, including offers, order-book trades,
  liquidity pool deposits and withdrawals, claimable balances and trustline
  operations, is not booked.
- Payments inside failed transactions are not booked; their fees are.
- Fees are booked only when the synced account is the fee payer. Fees paid by a fee-bump
  source or a sponsor are in that account's books, not the synced one's.
- RPC events: only `transfer` events with a symbol topic, two address topics and an `i128`
  amount (bare or in the CAP-0067 map). Other events, and events from failed calls, are not
  read.
- RPC is queried only for `C` and `W` accounts. A classic account's transfers of tokens
  that are not Stellar Asset Contracts are not collected.
- A contract account that pays no fees produces no fee records. A classic account that
  pays the fee for a contract call has it in its own sync.
- A payment is booked only when at least one side is an owned account (one passed to
  `sync` or listed under `accounts:`).

## Behaviour to be aware of

- **Retention window.** Stellar RPC serves only recent events (120,960 ledgers, about seven
  days, on the public testnet RPC when tested). Contract-account history older than the
  window cannot be collected through RPC. Sync regularly and keep `payments.json`.
- **No progress output.** A long `sync` prints nothing until it finishes a given account.
  A full-window scan of a busy contract can take many minutes. Use `--start-ledger` and
  `--end-ledger`.
- **Connection errors are terse.** A failed connection prints `accrual: fetch failed`
  without the URL, and is not retried (only HTTP 429, 502, 503, 504 are).
- **`--from`/`--to` do not narrow RPC scans.** They filter events after they are fetched.
  Ledger bounds narrow the scan.
- **Ledger bounds apply to all contract accounts** in one `sync` command; they are ignored
  for classic accounts.
- **Mux ids on your own side.** Rules match the counterparty's mux id. The mux id of an
  owned destination is stored but cannot be matched.
- **Unknown rules-file keys are ignored.** A misspelled key next to valid ones is dropped
  without a warning.
- **Imports are checked lightly.** `--from-file` validates required fields, addresses,
  amounts and times; it does not check that an asset string is well-formed, that mux id
  fields are numbers or that the data matches any network. Address errors in an import do
  not name the record.
- **`<command> --help` is not supported.** Only `accrual --help` (as the first argument).
- **A `--start-ledger` of `0`** passes validation despite the message saying "positive".
  The server then rejects a start ledger outside its range.
- **Dates are UTC** and `--to` includes the named day.
- **Report conversion** rounds once per commodity per row, half away from zero; undated
  prices apply to the entire run.
- **Reports count only `Expenses:` postings.** Transfers, funding and income are not
  counted.
- **Sorting.** Transactions with the same close time are ordered by id text, so `ev:`
  precedes `fee:` precedes `op:`.
- **Cross-source de-duplication** needs identical transaction hash, sender, receiver, asset
  and amount. If the two sources name an asset differently the duplicate is not detected.
- **Contract-token asset names.** A transfer event from a contract that is not the
  Stellar Asset Contract of the asset it names is booked under the contract id
  (`TOKEN-<last 6>`), by design.

## Not supported by design

- Signing, submitting or modifying anything on a network. Accrual is read-only.
- Tax advice or tax-specific treatment. See
  [Security and accounting scope](security-and-scope.md).
