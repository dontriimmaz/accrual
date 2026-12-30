# Command line

```text
accrual sync     --account <G|C|M|W...> [--account ...] [--from YYYY-MM-DD] [--to YYYY-MM-DD]
                 [--network testnet|mainnet|futurenet|local] [--horizon-url URL] [--rpc-url URL]
                 [--start-ledger N] [--end-ledger N] [--from-file payments.json]
accrual classify [--rules accrual.rules.yaml]
accrual export   --format beancount|csv [--out books] [--rules file]
accrual report   --by agent|task|vendor [--currency USD] [--rules file] [--json]
```

Common: `--data <dir>` (default `.accrual`), `-h`/`--help`, `-v`/`--version`.

## sync

| Option | Meaning |
|---|---|
| `--account` | `G` or `M` (Horizon) or `C` or `W` (RPC) address; repeatable. Muxed forms are reduced to the base account |
| `--from`, `--to` | UTC dates, `--to` includes the whole day |
| `--network` | `testnet` (default), `mainnet`, `futurenet`, `local`. The server's network passphrase is checked, so a mainnet URL cannot be used for `--network testnet` |
| `--horizon-url` | Override Horizon; required for `local` |
| `--rpc-url` | Stellar RPC; required for `C` accounts |
| `--start-ledger`, `--end-ledger` | RPC range; the default start is the oldest retained ledger plus 16, with a warning |
| `--from-file` | Import a payments file (see [Data files](data.md)); it is validated first |

A data directory holds one network; mixing networks is an error. Syncing again
merges by id, so it is safe to repeat.

## classify

Reads `.accrual/payments.json` and the rules file and writes `.accrual/ledger.json`.
Every transaction is checked to balance; an unbalanced one is an error.

## export

`beancount` writes `accrual.beancount` (add `--rules` to set the operating
currency); `csv` writes `accrual.csv`. `ledger` and `qbo-csv` are not implemented yet.

## report

Totals expense postings by the `agent`, `task` or `vendor` tag. `--currency`
overrides the rules file's `reportingCurrency`. `--json` prints JSON.

Exit codes: `0` success, `1` runtime error, `2` usage error.
