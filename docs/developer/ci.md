# Continuous integration

CI is one GitHub Actions workflow, `.github/workflows/ci.yml`, named **CI**.

| Setting | Value |
|---|---|
| Triggers | `push` to `main`, and every `pull_request` |
| Permissions | `contents: read` only |
| Job | `check`, on `ubuntu-latest`, no matrix |
| Node.js | 24 (`actions/setup-node@v4`, with the npm cache) |
| Checkout | `actions/checkout@v4` |

## The steps, in order

| # | Step | Command | What it proves |
|---|---|---|---|
| 1 | Install | `npm ci` | The lockfile installs cleanly on a fresh machine |
| 2 | Typecheck | `npm run typecheck` | `tsc --noEmit` over `src`, `test` and config files, strict mode |
| 3 | Lint | `npm run lint` | `eslint .` with the recommended ESLint and typescript-eslint rule sets |
| 4 | Test | `npm test` | All 48 tests, offline, including the golden files and the CLI end to end |
| 5 | Build | `npm run build` | `tsc -p tsconfig.build.json` emits `dist/` with declarations |
| 6 | Run the offline example | `npm run demo` | The built CLI runs the whole pipeline on `examples/` without error |
| 7 | Check the Wave issue backlog parses | `bash scripts/create-issues.sh --dry-run` | `docs/wave-issues.md` still has the structure the issue-creation script needs; no `gh` calls are made |

A step failing stops the job, and the pull request shows a red check. The badge in the
README shows the state of `main`.

## What CI does not do

- It makes no network calls beyond installing dependencies. `npm run testnet` and RPC
  runs are manual.
- It does not run on Windows or macOS.
- It does not check documentation links or run `bean-check`; both are possible additions
  (the second is an open task in [Wave issues](../wave-issues.md)).
- It does not publish anything.

## Reproducing a CI failure locally

```sh
npm ci
npm run typecheck && npm run lint && npm test && npm run build && npm run demo
bash scripts/create-issues.sh --dry-run
```

Common causes:

| Failure | Usual cause |
|---|---|
| Golden file mismatch in `export.test.ts` or `cli.test.ts` | An export changed. Regenerate with `UPDATE_GOLDEN=1 npm test` and review the diff, or fix the code |
| `npm run demo` fails but tests pass | `dist/` is stale or `examples/` changed; the demo uses the built CLI |
| `create-issues.sh` fails | `docs/wave-issues.md` section lost its `Complexity` or `Type` line, or a required `###` heading |
| Lint failure in `examples/*.mjs` | Globals are declared in `eslint.config.js` (`console`, `fetch`, `process`); other globals need adding |
| Tests fail only on one OS | Line endings. The repository forces LF through `.gitattributes` |

## The issue-script check

`scripts/create-issues.sh --dry-run` splits `docs/wave-issues.md` at every `## ` heading
outside code fences, and for each section requires: a `- Complexity:` line with
`Trivial`, `Medium` or `High`; a `- Type:` line; and the headings `### Summary`,
`### Acceptance Criteria` and `### Tech Stack`. It then prints `would create: <title>
[complexity:..., type:...]` lines. Without `--dry-run` it uses `gh` to create labels and
issues, skipping titles that already exist.
