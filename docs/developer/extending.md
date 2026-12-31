# Extending Accrual

How to add an exporter, a source, a rules condition or a report key. In each case, change
the code, add tests, and update the reference pages in the same pull request.

## Add an exporter

An exporter is a pure function from ledger transactions to text. The Ledger-cli and
QuickBooks/Xero tasks in [Wave issues](../wave-issues.md) follow this recipe.

1. **Create `src/export/<name>.ts`** exporting `toXxx(txs: LedgerTx[], ...opts): string`,
   modelled on `src/export/csv.ts`. Rules to keep:
   - Use `formatAmount(p.amount)` for every amount; never `Number()`.
   - Escape text from the chain (memos, tags, narrations). The test
     `neutralises spreadsheet formulas and quotes in on-chain memos` shows the cases.
   - Output must be deterministic and end with a newline.
2. **Export it** from `src/index.ts`: `export { toXxx } from "./export/<name>.js";`.
3. **Wire the CLI** in `exportBooks` in `src/cli.ts`:
   - Remove the format from the "not implemented yet" line (`ledger` and `qbo-csv` are
     listed there today), and add it to the accepted list and the `--format must be ...`
     message.
   - Write to `join(out, "accrual.<ext>")` with `writeFileEnsuringDir` and `log` the path.
   - Update the `HELP` text.
4. **Tests.** In `test/export.test.ts` add a golden test
   (`expectGolden(toXxx(txs), "test/golden/example.<ext>")`), generated from the example
   data with `UPDATE_GOLDEN=1 npm test`, plus a test that each entry balances and one for
   hostile text. Add a CLI case to `test/cli.test.ts` that the file is written.
5. **Docs.** Add a section to [Exports](../reference/exports.md) with every column or
   syntax element, the format list in [CLI](../reference/cli.md) and the README, remove it from
   the limitations list, and add a changelog line.

## Add a source

A source turns an external history into `Payment[]` (and `FeeRecord[]` when fees exist).

1. **Create `src/sources/<name>.ts`.** Follow `horizon.ts` and `rpc-events.ts`: take an
   options object with `from`, `to`, `fetchImpl`, `pageLimit` and `maxPages` where relevant,
   use `getJson`/`fetchWithRetry` from `http.ts`, and keep it read-only.
2. **Make ids stable and unique**, with a prefix that does not collide (`op:`, `ev:`). The
   same record must produce the same id on every run so that merging is idempotent.
3. **Use base addresses** in `from`/`to` (use `parseAddress`) and put mux ids in
   `fromMuxId`/`toMuxId`. Amounts are stroop strings.
4. **The `source` field.** `Payment.source` is the union `"horizon" | "rpc"` in
   `src/types.ts`, validated in `parseImport` and used by `dedupeAcrossSources`. A new value
   needs a change to all three, and a decision about how its records de-duplicate.
5. **Wire the CLI** in `sync` in `src/cli.ts`: route by account kind or a new flag, verify
   the server's network passphrase against `NETWORKS`, log one line per account.
6. **Tests** with a fake `fetchImpl` serving responses shaped like the real API (prefer a
   recorded one). Assert decoded records, paging, bounds, retries and error messages.
7. **Docs.** [Data files](../reference/data.md) (id format), [CLI](../reference/cli.md),
   [Networks](../reference/networks.md) and a guide or section.

## Add a rules condition or effect

1. **`src/rules.ts`:** add the field to `RuleMatch` or `Rule`, parse and validate it in
   `parseRules` (give errors a path such as `rules[i].match.<key>`), and keep the
   "needs at least one" checks correct.
2. **`src/classify.ts`:** extend `matches` (a condition) or the effect handling in
   `paymentToTx`, and `RuleContext` if new data is needed.
3. **Tests** in `test/rules.test.ts` (valid and invalid) and `test/classify.test.ts`.
4. **Docs:** [Rules file](../reference/rules.md) and
   [Errors](../reference/errors.md) for new messages.

Remember the combination rule: for each field the first matching rule that sets it wins.

## Add a report key

`ReportBy` in `src/report.ts` is `"agent" | "task" | "vendor"` and rows are grouped by
`tx.tags[by]`. A new key must be a tag the classifier always or usually sets. Add it to the
type, to the validation in `report` in `src/cli.ts`, to the help text, and document it.

## Change a data file format

`payments.json` and `ledger.json` have `version: 1`. If a change is not backward compatible,
bump the version, make readers reject unknown versions with the existing messages
(`Unsupported store version in <dir>`, `Unsupported ledger file version`), document the
change in the changelog and in [Data files](../reference/data.md).

## Definition of done

- `npm run check` and `npm run demo` pass; `bash scripts/create-issues.sh --dry-run` passes.
- New behaviour has a test against a response shaped like the real API.
- Reference docs, README and changelog are updated; commands in the docs were run.
- No secrets, no mainnet access, no real account data.
