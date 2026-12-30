# Accrual

[![CI](https://github.com/dontriimmaz/accrual/actions/workflows/ci.yml/badge.svg)](https://github.com/dontriimmaz/accrual/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Rebuild an agent's Stellar payment history into double-entry books, with cost per
task, per agent and per vendor, and Beancount and CSV exports.

## Why it matters for Stellar

Agents now pay for APIs and services over x402 and MPP on Stellar, and with
ordinary USDC payments. The chain history is complete but raw: finance teams need
to know which agent spent what, on which task, with which vendor, in which period.

Accrual reads that history (Horizon for classic accounts, Stellar RPC events for
contract accounts), classifies it with a rules file you own, posts balanced
double-entry transactions and exports them. It is a CLI and a TypeScript library
you run yourself: no hosted service, no keys. It is read-only.

Documentation: [docs/](docs/README.md).

## Status

Version 0.1.0, unreleased. Working and tested offline: Horizon sync, RPC event
sync, rules, balanced postings with fees, Beancount and CSV export, reports by
agent, task and vendor. See [Limitations](#limitations) for what is not done and
what has not been verified against a live network.

Accounting output is a starting point for an accountant, not tax advice.

## Install

Requires Node.js 22.12 or later. Accrual is not published to npm yet.

```sh
git clone https://github.com/dontriimmaz/accrual
cd accrual
npm ci
npm run build
npm link        # puts the `accrual` command on your PATH (optional)
```

## Quick start (offline, no network)

```sh
npm run demo
```

This runs the whole pipeline on `examples/payments.json` with
`examples/accrual.rules.yaml`: sync from file, classify, export Beancount and CSV,
and print reports. The same steps by hand:

```sh
accrual sync     --from-file examples/payments.json --data .accrual
accrual classify --rules examples/accrual.rules.yaml --data .accrual
accrual export   --format beancount --rules examples/accrual.rules.yaml --out books --data .accrual
accrual report   --by vendor --rules examples/accrual.rules.yaml --data .accrual
```

Example Beancount output (from `test/golden/example.beancount`):

```text
2026-11-03 * "Weather API" "Payment to GCATS5...I55U (task:t-101)"
  txhash: "00000000000000000000000000000000000000000000000000000000000003ea"
  agent: "researcher"
  task: "t-101"
  vendor: "Weather API"
  Expenses:API:Weather  0.5000000 USDC
  Assets:Agents:Researcher  -0.5000000 USDC
```

## Quick start (your accounts)

```sh
# Classic account, from Horizon (testnet by default)
accrual sync --account G... --from 2026-11-01 --to 2026-11-30 --network mainnet

# Contract account, from Stellar RPC events (needs an RPC URL)
accrual sync --account C... --rpc-url https://your-rpc.example --network mainnet

accrual classify --rules accrual.rules.yaml
accrual export   --format beancount --rules accrual.rules.yaml --out books
accrual report   --by task --currency USD
```

Dates are UTC; `--to` is inclusive of the whole day. `sync` stores raw payments in
`.accrual/payments.json`, `classify` writes `.accrual/ledger.json`, so you can
change rules and re-run `classify` without syncing again.

## CLI reference

| Command | Purpose |
|---|---|
| `accrual sync --account <G\|C\|M\|W...> ...` | Collect payments and fees into the data directory |
| `accrual classify [--rules file]` | Apply rules and post balanced transactions |
| `accrual export --format beancount\|csv [--out dir]` | Write the books |
| `accrual report --by agent\|task\|vendor [--currency C] [--json]` | Spending totals |

Common options: `--data <dir>` (default `.accrual`), `-h`, `-v`. `sync` options:
`--from`, `--to`, `--network testnet|mainnet|futurenet|local`, `--horizon-url`,
`--rpc-url`, `--start-ledger`, `--end-ledger`, `--from-file`. Exit codes: `0`
success, `1` runtime error, `2` usage error. Full reference:
[docs/reference/cli.md](docs/reference/cli.md).

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `ACCRUAL_NETWORK` | `testnet` | Default for `--network` |
| `ACCRUAL_HORIZON_URL` | public Horizon for the network | Horizon base URL (required for `local`) |
| `ACCRUAL_RPC_URL` | none | Stellar RPC URL, required to sync `C...` accounts |

No variable holds a secret. See `.env.example`.

## Rules file

```yaml
reportingCurrency: USD
accounts:
  "G...AGENT1": { name: "Assets:Agents:Researcher", agent: researcher }
assets:
  "USDC:G...ISSUER": USDC
prices:
  USD: { XLM: "0.12" }
rules:
  - match: { counterparty: "G...WEATHERAPI" }
    post: "Expenses:API:Weather"
    vendor: "Weather API"
  - match: { memoPrefix: "task:" }
    tag: { task: "$memoSuffix" }
```

The first matching rule that sets a field wins. Unmatched payments go to
`Expenses:Uncategorized` or `Income:Uncategorized`, never dropped. Issued assets
keep an issuer suffix (`USDC-ABCD`) unless you map them under `assets`, so a
look-alike asset is not added to a real one. Reference:
[docs/reference/rules.md](docs/reference/rules.md).

## What is collected

- Horizon: `payment`, `path_payment_*`, `create_account`, `account_merge`, and Stellar Asset Contract balance changes on `invoke_host_function` (this is how x402 and MPP payments by classic accounts appear). Fees paid by the account, including failed transactions.
- RPC: SAC and SEP-41 `transfer` events for contract accounts, including the CAP-0067 map form with a mux id.
- Muxed addresses (`M...`, and `W...` from Protocol 30, CAP-0084) are split into the base account and a mux id; rules can match on `muxId`.
- Amounts are integer stroops (`bigint`) internally.

## Compatibility

Node.js 22.12+, `@stellar/stellar-sdk` 17.5.0. Horizon REST and Stellar RPC
JSON-RPC (`getEvents`, `getHealth`, `getNetwork`).

## Limitations

- **Verification status.** The unit and end-to-end tests run offline against
  fake Horizon and RPC servers whose responses are shaped like the documented
  APIs; CI does not call a live network. By hand on 2026-12-22, `npm run testnet`
  funded two throwaway accounts with Friendbot, made two payments and synced them
  back through public testnet Horizon (3 transfers and 2 fees, classified and
  exported). Real `getEvents` transfer events from the public testnet RPC decoded
  correctly. A full sync of a contract (`C...`) account through RPC, a muxed
  `W...` event and mainnet have not been verified against a live server.
- Stellar RPC keeps a limited window of events (about 7 days by default), so
  older contract-account transfers are not collected until a data-lake source
  exists.
- Not yet implemented: Ledger-cli and QuickBooks/Xero exports, x402/MPP receipt
  import, dated historical prices, incremental sync, data-lake source. They are
  open tasks in [docs/wave-issues.md](docs/wave-issues.md).
- Prices come from the `prices:` table in the rules file. There is no live price
  source.
- Only transfers that involve the synced accounts are booked. Offers, trades
  settled on the order book and liquidity pool operations are not booked.
- Output is a starting point for an accountant, not tax advice.

## Security

Accrual is read-only and needs no key. See [SECURITY.md](SECURITY.md).

## Related projects

Accrual works with the accounts you name and exports plain-text accounting
files. Other tools that read Stellar history for bookkeeping or CSV export
include `nikhilsaraf/stellar-downloader` (payments and trades to CSV).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Open tasks with acceptance criteria are in
[docs/wave-issues.md](docs/wave-issues.md).

## Maintainer

[@dontriimmaz](https://github.com/dontriimmaz)

[![Contributors](https://contrib.rocks/image?repo=dontriimmaz/accrual)](https://github.com/dontriimmaz/accrual/graphs/contributors)

## License

Apache-2.0, see [LICENSE](LICENSE).
