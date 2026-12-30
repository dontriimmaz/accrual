# Introduction

Accrual rebuilds an agent's Stellar payment history into double-entry books, with
cost per task, per agent and per vendor, and exports for Beancount and
spreadsheets.

Agents that pay for APIs and services over x402, MPP or plain USDC payments leave
a complete but raw history on Stellar. Finance teams need that history as
accounting entries. Accrual is a command-line tool and TypeScript library that
you run yourself. It reads public Stellar data, needs no key and sends nothing
anywhere.

## How it works

1. **Collect** with `accrual sync`: Horizon for classic `G` accounts, Stellar RPC `getEvents` for contract `C` accounts.
2. **Classify** with `accrual classify`: your rules file maps counterparties, memos and mux ids to ledger accounts, vendors and tags.
3. **Post**: every payment becomes a balanced transaction; network fees go to `Expenses:NetworkFees`.
4. **Export** with `accrual export` (Beancount, CSV) and **report** with `accrual report`.

## Status

Version 0.1.0, unreleased. Tested offline against fake Horizon and RPC servers.
Not yet verified in CI against a live network. See the README limitations and
[Wave issues](wave-issues.md) for what is open.

Accounting output is a starting point for an accountant, not tax advice.

## Quick start

```sh
npm ci && npm run build
npm run demo
```

See [Setup and environment](developer/setup.md) and [Command line](reference/cli.md).
