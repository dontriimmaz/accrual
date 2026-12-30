# Contributing

## Setup

You need Node.js 22.12 or later (CI uses 24).

```sh
npm ci
npm run check   # typecheck, lint, test, build
```

Tests run offline. They use fake Horizon and RPC servers and the example data in
`examples/`. Nothing in the test suite touches a network.

## Before opening a pull request

Run what CI runs (`.github/workflows/ci.yml`):

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run demo
bash scripts/create-issues.sh --dry-run
```

If an export changes on purpose, regenerate the golden files in `test/golden/`
with `UPDATE_GOLDEN=1 npm test`, then read the diff before committing it.

## Guidelines

- One focused change per pull request, with [Conventional Commit](https://www.conventionalcommits.org) messages.
- Say `Closes #<issue>` in the pull request.
- Keep amounts as integer stroops (`bigint`) inside the code. Convert to decimal text only for display and export.
- New source behaviour needs a test against a response shaped like the real API. Prefer a recorded real response.
- Public text (README, docs, changelog) states what works and what is not done yet, and what was verified.
- Never commit keys, `.env` files or real account data.

Open work is listed in [docs/wave-issues.md](docs/wave-issues.md).
