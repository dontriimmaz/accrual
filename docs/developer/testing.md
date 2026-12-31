# Tests and golden files

## Running tests

```sh
npm test                               # everything: 48 tests in 8 files, about 15-40 s
npx vitest run test/rules.test.ts      # one file: about 5 s
npx vitest run -t "path payment"       # by test name
```

The suite is offline. It never contacts a network: Horizon and RPC are replaced by fake
`fetch` functions.

## What each file covers

| File | Tests | Covers |
|---|---|---|
| `amount.test.ts` | 3 | Exact round trips, rejected precision and garbage, half-away-from-zero rounding |
| `strkey.test.ts` | 5 | G, C, M, W parsing; agreement with the SDK's validators and decoders; bad checksum, prefix, junk; only G and C can be muxed |
| `rules.test.ts` | 4 | The shipped example parses; a `W` address in a rule reduces to base plus mux id; invalid names, addresses and empty matches give messages with the path; an empty file is accepted |
| `classify.test.ts` | 9 | Example data: balanced, account choice, tags, path payment through `Equity:Conversions`, fees, mux id rule, uncategorized; commodity naming; cross-source de-duplication; the balance check |
| `horizon.test.ts` | 5 | Fake Horizon: payments, path payments, create account, merge, SAC changes, fees, pagination and `from` stop, `to` bound, retry on 429, HTTP errors |
| `rpc-events.test.ts` | 7 | Real XDR events built with the SDK: bare `i128`, CAP-0067 map with id and with memo, asset name verification, ignored events; paging with cursor and empty pages, time and end-ledger filters, RPC errors |
| `export.test.ts` | 9 | Beancount and CSV golden files, per-transaction balance and opened accounts, formula and quote neutralisation, ledger round trip, report totals, missing prices, per agent and task, text and JSON |
| `cli.test.ts` | 6 | End to end on `examples/`: sync, classify, export, report reproduce the golden files; repeat sync is idempotent; networks are not mixed; usage errors; bad import; help and version |

Helpers: `test/helpers.ts` builds deterministic addresses from fixed seeds (public keys
only; no secrets); `test/ledger-fixture.ts` loads `examples/` into a store and a ledger.

## Golden files

`test/golden/example.beancount` and `test/golden/example.csv` are the exports of the
example data. `expectGolden(actual, path)` in `test/golden.ts` compares text with the file
byte for byte. It writes the file when it does not exist or when `UPDATE_GOLDEN=1`.

Workflow when an export must change:

1. Make the code change.
2. `npm test` fails with a diff on the golden file.
3. Decide whether the new output is right. If so, regenerate:

   ```sh
   UPDATE_GOLDEN=1 npm test
   ```

4. Read `git diff test/golden/` line by line. Every changed line should follow from your
   change.
5. Commit the golden files with the code. Update `docs/reference/exports.md` and the README
   excerpt if the format changed.

On Windows, `.gitattributes` forces LF so the files compare equal. A golden file with CRLF
fails every comparison.

The CLI test also compares the files the CLI writes with the golden files, so a change to an
export fails both the export test and the CLI test until the golden files are regenerated.

## Writing a new test

- **Source behaviour:** build the response the real API returns (prefer a recorded one),
  serve it through `fetchImpl`, and assert both the decoded records and the requests sent.
  `horizon.test.ts` has a small `fakeHorizon(routes)` helper, `rpc-events.test.ts` builds
  events with `nativeToScVal`.
- **Classification:** build a `Store` with `mergeIntoStore(emptyStore("testnet"), accounts,
  payments, fees)` and `parseRules` text, call `buildLedger`, assert postings and tags. Use
  stroop `bigint` values.
- **Exporters:** pass a hand-built `LedgerTx[]` to the function and assert text, or extend
  the example data and regenerate the golden files.
- **CLI:** call `run(args, log)` from `src/cli.ts` with a temporary `--data` directory,
  and collect `log` lines. Use `rejects.toThrow` for usage errors.

## Live checks (not part of CI)

- `npm run testnet` exercises Horizon against public testnet with throwaway accounts.
- For RPC, see [Contract account via RPC events](../guides/contract-account-rpc.md) for a
  bounded sync you can repeat against a public testnet RPC.
- A recorded-fixture task in [Wave issues](../wave-issues.md) would turn such runs into
  offline tests.
