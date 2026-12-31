# Errors

Every error is printed as one line on standard error, `accrual: <message>`, and sets
the exit code: **2** for usage errors (something you can fix in the command or its
inputs) and **1** for anything else. Messages are quoted exactly as the code
produces them; text in angle brackets varies.

## Usage errors (exit 2)

| Message | Cause | Fix |
|---|---|---|
| `Unknown command "<x>". Run "accrual --help".` | First argument is not `sync`, `classify`, `export`, `report` | Check spelling |
| `Unknown option '--x'` | Flag not accepted by this command. This includes `--help` and `-h` after a command | Remove it; see [CLI](cli.md) |
| `Unexpected argument '<x>'. This command does not take positional arguments` | A bare word after the command | Put flags before values, quote values with spaces |
| `Option '--account <value>' argument missing` | A flag that needs a value was last or followed by another flag | Give the value |
| `sync needs at least one --account` | `sync` without `--account` and without `--from-file` | Add an address or a file |
| `Invalid --account "<x>": <reason>` | Not a valid address. Reasons: `Invalid strkey: checksum mismatch` (typo), `Invalid strkey character "<c>"` (not base32), `Invalid strkey: too short`, `Invalid strkey: unknown version byte <n>` (not a G, C, M or W address, for example a secret key), `Invalid <K> strkey: payload must be <n> bytes` | Copy the address again from your source |
| `--from must be YYYY-MM-DD, got "<x>"` (also `--to`) | Wrong date format, for example `2026-1-1` | Use two-digit month and day |
| `--from is not a valid date: "<x>"` (also `--to`) | Right shape, impossible date such as `2026-13-45` | Fix the date |
| `--start-ledger must be a positive integer` (also `--end-ledger`) | Not digits | Use a ledger sequence number |
| `--network must be one of testnet, mainnet, futurenet, local, got "<x>"` | Unknown network name, also from `ACCRUAL_NETWORK` | Use one of the four |
| `--horizon-url is required for network "local"` | `local` has no default Horizon | Pass `--horizon-url` or set `ACCRUAL_HORIZON_URL` |
| `--rpc-url (or ACCRUAL_RPC_URL) is required to sync contract account <C...>` | A `C` or `W` account without an RPC server | Pass `--rpc-url` |
| `<url> serves "<passphrase>", not the <network> network` | The server belongs to another network than `--network` | Use the right URL or network ([Networks](networks.md)) |
| `<dir> already holds <net> data; use another --data directory for <net2>` | The data directory was created for another network | Use a separate `--data` directory per network |
| `Cannot import <file>: <reason>` | The `--from-file` file is missing or invalid. Reasons are listed in [Data files](data.md#import-validation); a missing file gives `ENOENT: no such file or directory, open '<path>'` | Fix the file |
| `No synced data in <dir>. Run "accrual sync" first.` | `classify` ran before `sync`, or `--data` points at the wrong place | Run `sync` or fix `--data` |
| `No ledger in <dir>. Run "accrual classify" first.` | `export` or `report` ran before `classify` | Run `classify` |
| `--format must be beancount or csv` | Missing or unknown `--format` | Use one of the two |
| `Format "ledger" is not implemented yet (see docs/wave-issues.md). Use beancount or csv.` (also `qbo-csv`) | Format planned but not built | Use `beancount` or `csv` |
| `--by must be agent, task or vendor` | Unknown report key | Use one of the three |

## Network and source errors (exit 1)

| Message | Cause | Fix |
|---|---|---|
| `fetch failed` | The connection failed: DNS, refused connection, TLS, offline, wrong port. The URL is not part of the message | Check the URL and your connection; try `curl` against it |
| `GET <url> failed: <status> <text>` | Horizon returned an error status, for example `404 Not Found` for an account that does not exist on this network. 429/502/503/504 are retried four times before this appears | Check the account exists on the network; wait and retry on 429/5xx |
| `RPC <method> failed: <status> <text>` | The RPC endpoint returned an HTTP error | Check the URL; the endpoint may require a path or key |
| `RPC <method> error <code>: <message>` | The RPC server answered with a JSON-RPC error. A common one: `RPC getEvents error -32600: startLedger must be within the ledger range: <oldest> - <latest>` | Use a `--start-ledger` inside the range shown |
| `RPC <method> returned no result` | The server answered 200 without a `result` | Check that the URL is a Stellar RPC endpoint |
| `Horizon history exceeds 1000 pages; narrow the range with --from/--to` | The account has more than 200,000 records in range | Sync in smaller `--from`/`--to` ranges |
| `RPC event scan exceeds 1000 pages; narrow it with --start-ledger/--end-ledger` | More than 200,000 events in range | Sync in smaller ledger ranges |

Library only (the CLI never triggers them): `Horizon only serves classic accounts,
got <K>... address` from `fetchHorizonPayments` for a C or W address, and `RPC event
sync is for contract accounts, got <K>... address` from `fetchTransferEvents` for a G
or M address.

## Rules file

All of these exit with code 1. `<path>` is the location in the YAML, such as
`rules[2].match.counterparty` or `accounts.GCFIRY....name`.

| Message | Cause | Fix |
|---|---|---|
| `ENOENT: no such file or directory, open '<path>'` | The rules file does not exist (the default name is `accrual.rules.yaml` in the current directory). Not an error for `report` | Create it or pass `--rules` |
| A YAML parse message such as `Flow sequence in block collection must be sufficiently indented...` | Invalid YAML syntax | Fix the indentation or brackets at the reported line |
| `rules file must be a mapping` | The top level is a list or a scalar | Start with keys like `rules:` |
| `<path> must be a mapping` | A key that should hold keys holds a list or text (`accounts`, `prices`, an account entry, `match`, `tag`) | Use `key: value` pairs |
| `<path> must be a string` | A required text value is missing or is a list or mapping, for example an account without `name` | Add the value |
| `rules must be a list` | `rules:` holds a mapping | Use `- match: ...` items |
| `reportingCurrency "<x>" is not a valid commodity symbol` | Lowercase or invalid characters, or shorter than 2 or longer than 24 characters | Use `USD`-style symbols |
| `assets.<key>: "<x>" is not a valid commodity symbol` | Same rule for mapped assets | Use a valid symbol |
| `<path>: invalid address "<x>" (<reason>)` | A key in `accounts` or a `counterparty` is not an address | Copy the address again |
| `<path>: "<x>" is not a valid account name (start with Assets, Liabilities, Equity, Income or Expenses, then :Capitalised-Words)` | Wrong root, lowercase segment, space or underscore | Use `Expenses:API:Weather` style names |
| `prices: Amount "<x>" has more than 7 decimal places` | Price with too many decimals | Round to 7 places |
| `prices: Invalid amount: "<x>"` | Price is not a plain decimal (`1e-7`, `1,5`, empty) | Write `"0.0000001"` |
| `rules[i].match must contain at least one condition` | `match` is empty, or its keys are misspelled (unknown keys are ignored) | Check the key names in [Rules](rules.md#match) |
| `rules[i].match.direction must be "in" or "out"` | Another value | Use `in` or `out` |
| `rules[i] needs at least one of post, vendor or tag` | A rule that does nothing | Add an effect |
| `rules[i].tag: key "<k>" must match [a-z][a-z0-9_-]+` | Tag key is uppercase, has spaces, or is one character | Use lowercase keys of two or more characters |
| `rules[i].tag: "<k>" is set by Accrual and cannot be tagged` | Key is `agent`, `vendor`, `muxid` or `txhash` | Use another key (for example `task`) |

## Data files and ledger

| Message | Cause | Fix |
|---|---|---|
| `Unsupported store version in <dir>` | `payments.json` has `version` other than 1 | Produced by another Accrual version; re-sync into a new directory |
| `Unsupported ledger file version` | `ledger.json` has `version` other than 1 | Run `classify` again |
| A raw `SyntaxError` such as `Unexpected token ... in JSON` | `payments.json` or `ledger.json` was edited or truncated | Restore it, or delete it and run the earlier step again |
| `Transaction <id> is unbalanced by <n> stroops of <commodity>` | Internal check: the postings of one transaction do not sum to zero. Not expected from valid data; `classify` stops without writing | Report it as a bug with the payment record |

## Amounts and addresses (library and import)

| Message | Cause |
|---|---|
| `Invalid amount: "<x>"` | Not `-?digits(.digits)?` |
| `Amount "<x>" has more than 7 decimal places` | Non-zero digits beyond the seventh place |
| `Only G or C addresses can be multiplexed` | `muxAddress` called with an M or W address |
| `Invalid strkey: non-canonical trailing bits` | Malformed base32 tail |

## Failures that are not errors

- **Zero transfers.** `<account>: 0 transfers, 0 fees from Horizon` means the filters
  matched nothing: wrong dates (remember `--to` is the end of that day, UTC), wrong
  network, or an account with no history. A `G` account that has never been funded
  gives `GET <url> failed: 404 Not Found` instead.
- **Many uncategorized.** `Posted N balanced transactions (M uncategorized)` is the
  signal to write more rules; see [Writing a rules file](../guides/writing-rules.md).
- **`n/a (no price)`.** A report row contains a commodity with no entry under
  `prices:`.
