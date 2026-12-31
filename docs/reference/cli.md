# Command line

```text
accrual sync     --account <G|C|M|W...> [--account ...] [--from YYYY-MM-DD] [--to YYYY-MM-DD]
                 [--network testnet|mainnet|futurenet|local] [--horizon-url URL] [--rpc-url URL]
                 [--start-ledger N] [--end-ledger N] [--from-file payments.json]
accrual classify [--rules accrual.rules.yaml]
accrual export   --format beancount|csv [--out books] [--rules file]
accrual report   --by agent|task|vendor [--currency USD] [--rules file] [--json]
```

Every command also takes `--data <dir>` (default `.accrual`). The commands run in
order, `sync` then `classify` then `export` and `report`; each one reads the file
the previous one wrote. Flags are parsed strictly: an unknown flag or an extra
positional argument is a usage error (exit code 2).

## Global behaviour

| Item | Behaviour |
|---|---|
| `accrual`, `accrual help`, `accrual -h`, `accrual --help` | Print the usage text, exit 0. These work only as the first argument |
| `accrual -v`, `accrual --version` | Print the package version (`0.1.0`), exit 0 |
| `accrual <command> --help` | Not supported: `--help` after a command is an unknown option (exit 2). Use `accrual --help` |
| Progress and results | Standard output, one line per event |
| Errors | Standard error, one line: `accrual: <message>` |
| Exit codes | `0` success, `1` runtime error, `2` usage error |

Exit code 2 covers every `UsageError`: unknown commands, bad flag values, missing
data directories, an incompatible network, a rejected import file, an unimplemented
format. Exit code 1 covers everything else: rules file errors (an invalid rules
file, or one that does not exist), network failures, HTTP and RPC errors,
unbalanced transactions and unreadable data files. See
[Errors](errors.md) for every message.

## Environment variables

| Variable | Used by | Default | Meaning |
|---|---|---|---|
| `ACCRUAL_NETWORK` | `sync` | `testnet` | Default for `--network` |
| `ACCRUAL_HORIZON_URL` | `sync` | public Horizon of the network | Default for `--horizon-url`. An empty value counts as unset |
| `ACCRUAL_RPC_URL` | `sync` | none | Default for `--rpc-url`. An empty value counts as unset |

A flag always wins over its variable. No variable holds a secret, and there is no
variable for a key. `.env.example` lists these names; Accrual does not read `.env`
files itself, so export the variables in your shell or CI.

## accrual sync

Collects payments and fees and merges them into `<data>/payments.json`.

| Flag | Type | Default | Meaning |
|---|---|---|---|
| `--account` | address, repeatable | none | `G` or `M` is read from Horizon; `C` or `W` from Stellar RPC. An `M` or `W` is reduced to its base account. At least one is required unless `--from-file` is given |
| `--from` | `YYYY-MM-DD` | none | Include records closed at or after 00:00:00 UTC on this day |
| `--to` | `YYYY-MM-DD` | none | Include records through the end of this day (UTC). Internally the exclusive bound is the next midnight |
| `--network` | `testnet`, `mainnet`, `futurenet`, `local` | `$ACCRUAL_NETWORK`, else `testnet` | Which network the servers must serve; see [Networks](networks.md) |
| `--horizon-url` | URL | `$ACCRUAL_HORIZON_URL`, else the public Horizon for the network | Required for `local` |
| `--rpc-url` | URL | `$ACCRUAL_RPC_URL` | Required whenever a `C` or `W` account is synced |
| `--start-ledger` | integer | oldest retained ledger + 16 (see below) | First ledger to scan for contract events. Applies to every `C`/`W` account in the command; ignored for `G`/`M` accounts |
| `--end-ledger` | integer | the latest ledger | Last ledger to scan, **exclusive**. Same scope as `--start-ledger` |
| `--from-file` | path | none | Import a payments file ([format](data.md#paymentsjson)). It is validated first |
| `--data` | directory | `.accrual` | Where `payments.json` is written. Created if missing |

What happens, in order:

1. Flags are validated: network name, each address, dates. Failures exit 2 before
   any request is made.
2. The data directory is read. If it already holds a different network, the
   command stops (`<dir> already holds testnet data; use another --data directory
   for mainnet`). One directory is one network.
3. If `--from-file` is given, the file is validated and loaded. The `--network`
   value only labels the store; imported records are not checked against a
   network.
4. For each account in the order given: the server's network passphrase is
   fetched and must match the network. Then:
   - **G or M:** `fetchHorizonPayments` pages the account's payments newest first and
     then its transactions (for fees). Output line:
     `<G...>: N transfers, M fees from Horizon`.
   - **C or W:** `fetchTransferEvents` pages `getEvents`. Output line:
     `<C...>: N transfers from RPC events`.
5. The records are merged into the store by id (payments) and by transaction hash
   and payer (fees), sorted by time, and written.
   Output line: `Store now holds N payments and M fees in <data>\payments.json`.

Syncing the same range twice does not duplicate anything. Syncing a different
range adds to the store; nothing is ever removed from it.

**Default start ledger.** Without `--start-ledger`, Accrual calls `getHealth` and starts
at the smaller of the latest ledger and the oldest retained ledger plus 16 (the
oldest ledger moves forward while a scan runs). It prints:

```text
No --start-ledger given; scanning the RPC retention window from ledger 6410521.
Warning: transfers older than this window are NOT included. Sync contract accounts regularly.
```

Scanning the whole window of a busy contract can take many minutes with no
progress output. See [Contract account via RPC events](../guides/contract-account-rpc.md).

**Retries.** Every request is a read. HTTP 429, 502, 503 and 504 are retried up to
four times with a delay of 0.5 s doubling each time, or the server's `Retry-After`
header (capped at 60 s). A connection failure is not retried and prints
`accrual: fetch failed`.

**Limits.** A Horizon collection is read at most 1000 pages of 200 records; an RPC
scan at most 1000 pages of 200 events. Beyond that the command fails with a message
that tells you to narrow the range.

## accrual classify

| Flag | Default | Meaning |
|---|---|---|
| `--rules` | `accrual.rules.yaml` | The [rules file](rules.md) |
| `--data` | `.accrual` | Directory with `payments.json`; `ledger.json` is written here |

Reads the store and the rules, drops cross-source duplicates, builds one balanced
transaction per payment with an owned side and one per fee, checks every
transaction balances, sorts by time and id, and overwrites `ledger.json`. Output:

```text
Posted 12 balanced transactions (0 uncategorized) to .accrual\ledger.json
```

The parenthesised number counts transactions with at least one posting to an
account ending in `:Uncategorized`. A missing rules file is an error (exit 1,
`ENOENT`); an empty file is valid and posts everything to the uncategorized
accounts.

## accrual export

| Flag | Default | Meaning |
|---|---|---|
| `--format` | none, required | `beancount` or `csv`. `ledger` and `qbo-csv` are recognised but not implemented (exit 2) |
| `--out` | `books` | Output directory, created if missing |
| `--rules` | none | Beancount only: read `reportingCurrency` for the `operating_currency` option. Without it the option is omitted |
| `--data` | `.accrual` | Directory with `ledger.json` |

Writes `<out>/accrual.beancount` or `<out>/accrual.csv`, replacing an existing
file, and prints `Wrote <path>`. `--rules` is accepted for `csv` but ignored. Output
formats are in [Beancount, CSV and reports](exports.md).

## accrual report

| Flag | Default | Meaning |
|---|---|---|
| `--by` | `vendor` | `agent`, `task` or `vendor` |
| `--currency` | `reportingCurrency` of the rules file, else `USD` | Commodity to convert totals into |
| `--rules` | `accrual.rules.yaml` | Read for `prices` and `reportingCurrency`. If the file does not exist the report still runs, with no prices and currency `USD`; any other error with the file stops it |
| `--json` | off | Print JSON instead of a table |
| `--data` | `.accrual` | Directory with `ledger.json` |

`--currency` is not checked against anything; a currency without prices simply
produces `n/a (no price)`. Formats are in [Reports](exports.md#reports).

## Typical sequences

```sh
# Classic account, one month, then books
accrual sync     --account G... --from 2026-11-01 --to 2026-11-30
accrual classify --rules accrual.rules.yaml
accrual export   --format beancount --rules accrual.rules.yaml --out books
accrual report   --by task

# Contract account with an explicit ledger range
accrual sync     --account C... --rpc-url https://rpc.example --start-ledger 6529401 --end-ledger 6531000

# Two networks: two data directories
accrual sync --account G... --network testnet --data .accrual-testnet
accrual sync --account G... --network mainnet --data .accrual-mainnet
```
