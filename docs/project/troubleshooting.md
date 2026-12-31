# Troubleshooting

Start with the message: every error is listed with cause and fix in
[Errors](../reference/errors.md). This page is organised by symptom.

## Install and build

| Symptom | Cause and fix |
|---|---|
| `npm ci` fails with an engine warning or syntax errors | Node.js is older than 22.12. Check `node -v` |
| `Cannot find module '.../dist/cli.js'` | Run `npm run build` first. The demo, the testnet example and the `accrual` command use `dist/` |
| `accrual: command not found` | You did not run `npm link`. Use `node dist/cli.js` |
| `npm run check` takes very long | ESLint scans the whole tree. Run `npm run typecheck`, `npx vitest run <file>` and `node node_modules/eslint/bin/eslint.js src` separately |
| `import` errors when using the package from another project | Accrual is an ES module. Use `import` (or dynamic `import()`) and set `"type": "module"` in your project |

## Sync

| Symptom | Cause and fix |
|---|---|
| `accrual: fetch failed` | No connection to the URL (wrong host, offline, TLS, proxy). The message has no URL; test it with `curl`. Check `--horizon-url`, `--rpc-url` and the matching environment variables |
| `GET <url>/accounts/G.../payments... failed: 404 Not Found` | The account does not exist on that network (never funded, or a mainnet account on testnet) |
| `<url> serves "<passphrase>", not the <network> network` | `--network` and the server disagree. Correct whichever is wrong |
| `--rpc-url (or ACCRUAL_RPC_URL) is required...` | A `C` or `W` account needs an RPC server |
| `startLedger must be within the ledger range: A - B` | `--start-ledger` is outside what the RPC retains. Use a value from `A` to `B`, or drop the flag |
| `0 transfers, 0 fees` | Wrong range, network or account. Remember `--to` is the end of that UTC day |
| Sync seems stuck | A contract-account scan prints nothing until it ends. Use ledger bounds, and check the server with `getHealth` |
| `already holds testnet data; use another --data directory` | One data directory per network |
| `Horizon history exceeds 1000 pages` / `RPC event scan exceeds 1000 pages` | Narrow the range and sync in pieces; results merge |
| HTTP 429 appears after retries | The server is rate limiting. Wait, or use your own or a paid endpoint |

## Classify

| Symptom | Cause and fix |
|---|---|
| `Posted 0 balanced transactions` | No owned accounts. List addresses under `accounts:` (needed after `--from-file`) or sync with `--account` |
| `ENOENT ... accrual.rules.yaml` | No rules file in the current directory. Pass `--rules` or create one |
| `rules[i].post: "..." is not a valid account name` | Use `Root:Capitalised` names without spaces or underscores |
| `rules[i].match must contain at least one condition` | Empty `match` or only misspelled keys. See [match keys](../reference/rules.md#match) |
| Many `Uncategorized` entries | No rule matches the counterparty. In `payments.json`, `from`/`to` are base addresses; a rule for a muxed destination must use the base address (and `muxId`) |
| A rule never applies | An earlier rule already set that field (the first match wins), the counterparty is the wrong side, the address has a typo, or the payment is between two owned accounts (rules are skipped) |
| `muxId` rule does not match | The id must be a quoted decimal string; and it is compared with the counterparty's id, not your own |
| A misspelled top-level key had no effect | Unknown keys are ignored. Compare with [Rules](../reference/rules.md) |
| Everything is in `USDC-XXXX` | The asset is not mapped under `assets:`. Map the issuer you trust |

## Reports and exports

| Symptom | Cause and fix |
|---|---|
| `n/a (no price)` | A commodity in the row has no price under `prices.<currency>` for the reporting currency in use (check `--currency`) |
| `(none)` task row is large | Fees and untagged payments. Add the memo convention or accept it |
| A refund or funding is missing from the report | Reports count only `Expenses:` postings |
| `report` ignores my prices | It reads `accrual.rules.yaml` from the current directory by default. Pass `--rules`. A missing default file is silently treated as no prices |
| `Format "ledger" is not implemented yet` | Ledger-cli and QuickBooks/Xero exports are not built |
| Dates are a day off | Entries use UTC dates |
| Spreadsheet shows `'=...` | Intentional neutralisation of text that starts with `=`, `+`, `-` or `@` |

## Beancount

See the [Beancount guide](../guides/beancount-import.md). For `bean-check` errors on a merged
ledger, check duplicate `open` or `commodity` directives and duplicate `option` lines first.

## Data files

| Symptom | Cause and fix |
|---|---|
| `Unexpected token ... in JSON` | A data file is truncated or edited. Restore it or delete it and re-run the step that creates it |
| `Unsupported store version` / `Unsupported ledger file version` | The file was written by a different format version. Sync into a new directory or re-run `classify` |
| `Cannot import <file>: ...` | See [import validation](../reference/data.md#import-validation) |

## Still stuck

Collect: the exact command and message, `accrual --version`, `node -v`, and the relevant
record from `payments.json`. Open an issue at
[github.com/dontriimmaz/accrual/issues](https://github.com/dontriimmaz/accrual/issues). Never include secret
keys or private data.
