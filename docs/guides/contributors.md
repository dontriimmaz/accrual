# Contributors: from issue to pull request

This is the step-by-step path for taking one of the open tasks. The rules and
conventions behind it are in [Contributing](../project/contributing.md); the
internals are in the [Developer guide](../developer/setup.md).

## 1. Pick a task

Open tasks, each sized for one week, are in [Wave issues](../wave-issues.md) and, once
created, as GitHub issues. Each has a Summary, the affected files, a test command and
Acceptance Criteria. Read the whole section before you start, then comment on the issue
to say you are taking it. Tasks fall into groups:

| Kind | Examples | Touches |
|---|---|---|
| New exporter | Ledger-cli journal, QuickBooks/Xero CSV | `src/export/`, `src/cli.ts`, `src/index.ts`, `test/export.test.ts`, `test/golden/` |
| New source or sync behaviour | Data-lake source, incremental sync | `src/sources/`, `src/cli.ts`, `src/store.ts` |
| Enrichment | Receipt import, historical prices | new module, `src/classify.ts`, `src/prices.ts` |
| Tests and CI | Recorded real responses, `bean-check` job | `test/`, `.github/workflows/ci.yml` |
| Docs | Guides | `docs/`, `docs/SUMMARY.md` |

## 2. Set up

You need Node.js 22.12 or later, Git and npm.

```sh
git clone https://github.com/<your-fork>/accrual
cd accrual
npm ci
npm run check        # typecheck, lint, test, build: should pass before you change anything
```

`npm run check` is slow on some machines because ESLint walks the whole repository. To
iterate faster, run the parts separately:

```sh
npm run typecheck                         # tsc --noEmit
npx vitest run test/export.test.ts        # one test file (about 5 s)
node node_modules/eslint/bin/eslint.js src   # lint one folder
```

## 3. Make the change

1. Create a branch named for the task.
2. Write the test first or alongside the code. Tests live in `test/`, one file per module,
   and run offline.
3. Keep amounts as `bigint` stroops. Convert to decimal text only in exporters and reports.
4. Follow the existing module boundaries ([Architecture](../developer/architecture.md)): a
   new source returns `Payment[]` (and fees); a new exporter is a pure
   `(txs: LedgerTx[]) => string`.
5. If the change alters an export on purpose, regenerate the golden files:

   ```sh
   UPDATE_GOLDEN=1 npm test
   git diff test/golden/       # read every changed line
   ```

   Never regenerate to make a failing test pass without understanding the difference.
6. Update the docs in the same pull request: the reference page for the flag, key or
   format you changed ([CLI](../reference/cli.md), [Rules](../reference/rules.md),
   [Data files](../reference/data.md), [Exports](../reference/exports.md)), the README
   table, and the changelog entry.

## 4. Check what CI checks

CI (`.github/workflows/ci.yml`) runs, in order: `npm ci`, `npm run typecheck`,
`npm run lint`, `npm test`, `npm run build`, `npm run demo`, and
`bash scripts/create-issues.sh --dry-run`. Run the same list locally before opening the
pull request. The last step parses `docs/wave-issues.md`; if you edit that file, keep
the section layout described in [Wave issues](../wave-issues.md).

## 5. Open the pull request

- One focused change per pull request, with a
  [Conventional Commit](https://www.conventionalcommits.org) title such as
  `feat(export): hledger and ledger-cli journal export`.
- Write `Closes #<issue number>` in the description so the task is tracked.
- Tick the Acceptance Criteria in the description and say which command you ran for
  each. Include real output when the issue asks for it.
- Never include keys, `.env` files or real account data. Testnet and local networks only.

## 6. Review and finish

A maintainer reviews against the issue's Acceptance Criteria. Expect requests for tests
on edge cases (empty input, muxed addresses, failed transactions), for docs updates and
for golden-file diffs to be explained. Work done inside a Drips Wave is governed by the
[Wave terms](https://docs.drips.network/wave/terms-and-rules/); the maintainer's
participation steps are in the
[Drips maintainer guide](https://docs.drips.network/wave/maintainers/participating-in-a-wave/).

## Small first contributions

- Add a rule example or a worked walkthrough to the docs and run every command in it.
- Add a test with a recorded real Horizon or RPC response (see the "record real testnet
  responses" task).
- Improve an error message that does not say which input is wrong; for example, import
  address errors do not include the record path.
