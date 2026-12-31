# Contributing

This page holds the rules for contributions. For a step-by-step path from picking an issue
to a merged pull request, read [Contributors](../guides/contributors.md); for repository
internals, the [Developer guide](../developer/setup.md). The same rules are in
`CONTRIBUTING.md` in the repository root.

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

If an export changes on purpose, regenerate the golden files in `test/golden/` with
`UPDATE_GOLDEN=1 npm test`, then read the diff before committing it. The
[testing guide](../developer/testing.md) explains the workflow.

## Guidelines

- One focused change per pull request, with
  [Conventional Commit](https://www.conventionalcommits.org) messages.
- Say `Closes #<issue>` in the pull request so the task is tracked.
- Keep amounts as integer stroops (`bigint`) inside the code. Convert to decimal text only
  for display and export.
- New source behaviour needs a test against a response shaped like the real API. Prefer a
  recorded real response.
- Public text (README, docs, changelog) states what works, what is not done yet, and what
  was verified. Keep it factual.
- Update the docs page for any flag, rules key, file field, export column or error message
  you change.
- Never commit keys, `.env` files or real account data. Use testnet and local networks only.

## Reporting bugs and proposing features

Use the issue templates in `.github/ISSUE_TEMPLATE/`. A useful bug report has the command,
the message, `accrual --version`, `node -v` and the smallest `payments.json` and rules file
that reproduce it. For vulnerabilities, see [Security](security.md).

## Work and points

Open work is listed in [Wave issues](../wave-issues.md), sized for one contributor in a
one-week Wave sprint. Participation in a Drips Wave follows the
[Wave terms](https://docs.drips.network/wave/terms-and-rules/).
