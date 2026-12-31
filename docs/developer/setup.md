# Setup and repository layout

## Prerequisites

- Node.js 22.12 or later (`engines` in `package.json`). CI uses Node.js 24.
- npm, and Git.
- Network access for `npm ci`, and for `npm run testnet` only.

## Get the code and verify it

```sh
git clone https://github.com/dontriimmaz/accrual
cd accrual
npm ci
npm run check
```

`npm run check` runs `typecheck`, `lint`, `test` and `build` in order and stops at the first
failure. A clean run on a fresh clone is the baseline for any change.

## Scripts

| Script | Runs | Notes |
|---|---|---|
| `npm run build` | `tsc -p tsconfig.build.json` | Compiles `src/` to `dist/` with declarations. Needed before `demo`, `testnet`, and the `accrual` binary |
| `npm run typecheck` | `tsc --noEmit` | Checks `src`, `test`, `eslint.config.js`, `vitest.config.ts` |
| `npm run lint` | `eslint .` | ESLint 10 with `@eslint/js` recommended and `typescript-eslint` recommended; `dist/`, `node_modules/` and `coverage/` ignored. Slow on some machines: run `node node_modules/eslint/bin/eslint.js src` for one folder |
| `npm test` | `vitest run` | All files matching `test/**/*.test.ts`; 20 s timeout per test |
| `npm run check` | the four above in order | What contributors run before a pull request |
| `npm run demo` | `node examples/offline-demo.mjs` | Offline pipeline on `examples/`; needs `build` first. Runs in CI |
| `npm run testnet` | `node examples/testnet.mjs` | Live testnet run; needs network, and `build` first. Not in CI |

Handy variants:

```sh
npx vitest run test/classify.test.ts      # one test file
npx vitest run -t "path payment"          # tests whose name matches
UPDATE_GOLDEN=1 npm test                  # regenerate golden files
node dist/cli.js --help                   # the built CLI without npm link
```

## Environment variables

| Variable | Used by | Meaning |
|---|---|---|
| `ACCRUAL_NETWORK` | CLI | Default `--network` (`testnet`) |
| `ACCRUAL_HORIZON_URL` | CLI, `npm run testnet` | Default Horizon URL |
| `ACCRUAL_RPC_URL` | CLI | Default RPC URL |
| `UPDATE_GOLDEN` | tests | `1` rewrites `test/golden/*` from the current output |

No variable holds a secret. `npm run testnet` creates throwaway keys in memory, funds them
with Friendbot (`https://friendbot.stellar.org`), makes two real testnet payments and
syncs them back; it never writes or prints the keys.

## Repository layout

```text
src/
  cli.ts               commands, flags, exit codes, network table
  index.ts             the library entry point (re-exports)
  amount.ts            stroop parsing, formatting, price multiplication
  strkey.ts            G, C, M and W (CAP-0084) address codec
  types.ts             Payment, FeeRecord, Store, Posting, LedgerTx
  store.ts             payments.json: read, write, validate import, merge
  rules.ts             rules file parsing and validation
  prices.ts            price table and conversion
  classify.ts          payments and fees to balanced transactions
  ledger.ts            balance check, sorting, ledger.json
  report.ts            totals by agent, task or vendor; text and JSON
  export/beancount.ts  Beancount 3 output
  export/csv.ts        CSV output
  sources/horizon.ts   Horizon collection
  sources/rpc-events.ts  Stellar RPC getEvents collection and event decoding
  sources/http.ts      fetch with retry, HttpError, FetchLike
test/
  *.test.ts            amount, classify, cli, export, horizon, rpc-events, rules, strkey
  golden/              example.beancount, example.csv
  golden.ts            golden-file helper (UPDATE_GOLDEN)
  helpers.ts           deterministic test addresses
  ledger-fixture.ts    the example data as a store and a ledger
examples/
  payments.json        offline demo input
  accrual.rules.yaml   example rules
  offline-demo.mjs     runs the pipeline offline
  testnet.mjs          runs the pipeline against public testnet
scripts/create-issues.sh   turns docs/wave-issues.md into GitHub issues
docs/                  this documentation (GitBook source; root set in .gitbook.yaml)
.github/workflows/ci.yml, ISSUE_TEMPLATE/, pull_request_template.md
```

Test suite: 48 tests in 8 files (amount 3, classify 9, cli 6, export 9, horizon 5,
rpc-events 7, rules 4, strkey 5).

## Configuration files

| File | Purpose |
|---|---|
| `tsconfig.json` | Strict TypeScript, target ES2023, `NodeNext` modules, `noEmit`; includes `src`, `test`, config files |
| `tsconfig.build.json` | Extends the above, emits to `dist/` with declarations, `rootDir` is `src` |
| `eslint.config.js` | Flat ESLint config; declares the globals `console`, `fetch` and `process` for the `.mjs` examples |
| `vitest.config.ts` | `include: test/**/*.test.ts`, `testTimeout: 20000` |
| `.gitattributes` | `* text=auto eol=lf`: LF line endings, which the golden files depend on |
| `.gitignore` | `node_modules/`, `dist/`, `coverage/`, `.accrual/`, `books/`, `.env`, `.env.*` (except `.env.example`), `*.log` |
| `.gitbook.yaml` | GitBook root `./docs/`, `README.md` and `SUMMARY.md` |

Line endings matter: the golden-file tests compare bytes, so checkouts must use LF (the
`.gitattributes` rule handles this on Windows).

## Docs

`docs/SUMMARY.md` is the table of contents GitBook reads. A new page must be added there,
and relative links must resolve. `docs/wave-issues.md` has a strict layout parsed by
`scripts/create-issues.sh`; see the note at its top.
