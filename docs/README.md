# Introduction

Accrual rebuilds the payment history of Stellar accounts into double-entry books.
You give it the addresses of the accounts your agents spend from, a rules file
that says what each counterparty and memo means, and it produces balanced
transactions, a Beancount file, a CSV file and spending reports per agent, per
task and per vendor.

It is a command line tool (`accrual`) and a TypeScript library. You run it
yourself, on your own machine or in your own CI. There is no hosted service, it
needs no secret key, and it only reads public Stellar data.

## The problem

Software agents now pay for APIs, compute and data over x402, MPP and ordinary
asset payments on Stellar. Every one of those payments is recorded on the ledger,
and the record is complete, but it is raw:

- A payment shows two addresses, an asset code, an amount and maybe a memo. It
  does not say that `GCATS5...I55U` is the weather API, that the money belongs to
  the "researcher" agent, or that it was spent on task `t-101`.
- Amounts are integers with seven decimal places, issued assets can share a code
  (anyone can issue an asset called `USDC`), and a single transaction can carry
  a network fee, a payment and a currency conversion.
- Contract accounts (`C...` addresses) do not appear in Horizon's payment
  history. Their transfers are contract events on Stellar RPC, which keeps only a
  limited window of them.

A finance team needs the opposite: one list of dated, balanced entries, each with
an expense account, an agent, a task and a vendor, in a format that bookkeeping
software can import. Accrual builds that list.

## Who it is for

| You are | You want | Start with |
|---|---|---|
| A finance team member or accountant | Books for agent spending, ready to review and import | [Finance teams and accountants](guides/finance-teams.md) |
| An agent platform builder | Cost per agent and per task from on-chain history | [Agent platform builders](guides/agent-builders.md) |
| A developer embedding the library | Functions to fetch, classify and export from your own code | [Using the library](guides/integrators.md) |
| A reviewer or auditor | To check that the books match the chain | [Reviewers and auditors](guides/reviewers-auditors.md) |
| A contributor | To pick up an open task and ship it | [Contributors](guides/contributors.md) |

## What it does

- Reads the history of one or more accounts. Classic accounts (`G...`, and the
  muxed `M...` form) are read from Horizon: payments, path payments, account
  creation and merge, Stellar Asset Contract balance changes, and every network
  fee the account paid, including fees of failed transactions. Contract accounts
  (`C...`, and the muxed `W...` form) are read from Stellar RPC `getEvents`
  transfer events.
- Splits muxed addresses into the base account and a mux id, and lets rules match
  on the mux id.
- Applies a rules file you write: owned accounts, asset names, prices and ordered
  match rules that choose an account, a vendor and tags.
- Posts balanced double-entry transactions. Payments between your own accounts
  are transfers, path payments are booked through `Equity:Conversions`, and fees go
  to `Expenses:NetworkFees`. Anything no rule matches goes to
  `Expenses:Uncategorized` or `Income:Uncategorized` and is counted, never
  dropped.
- Exports Beancount and CSV, and prints or emits JSON spending reports.
- Keeps every amount as an integer count of stroops until the moment of display,
  so totals are exact.

## What it does not do

- It does not give tax advice, value assets for tax purposes, or compute gains or
  losses. The output is a starting point for an accountant. See
  [Security and accounting scope](project/security-and-scope.md).
- It does not sign, submit or move anything. It is read-only and has no code path
  that accepts a secret key.
- It does not export Ledger-cli or QuickBooks/Xero formats yet (`--format ledger`
  and `--format qbo-csv` return an error), does not import x402 or MPP receipt
  logs, has no historical price lookup (prices come from a table in your rules
  file), has no incremental sync and no data-lake source. These are open tasks in
  [Wave issues](wave-issues.md).
- It does not book offers, order-book trades, liquidity pool operations or
  claimable balances, and it does not read mainnet or testnet history that its
  sources no longer serve (Stellar RPC keeps about seven days of events).
- It has not been run against mainnet. See [Limitations](project/limitations.md)
  for what has and has not been verified.

## Status

Version 0.1.0, pre-1.0 and not yet published to npm. Interfaces, file formats and
flags can change before 1.0; the changelog lists every change. The offline test
suite (48 tests) and the offline demo run in CI. The testnet example and a
bounded-range contract-account sync were run by hand against public testnet
servers; the dates and details are in [Limitations](project/limitations.md).

## How the pieces fit together

```text
  Horizon (G, M accounts)  ---+
  Stellar RPC (C, W accts) ---+--> accrual sync ---> .accrual/payments.json
  payments file (--from-file) +                              |
                                                             v
                       accrual.rules.yaml ------> accrual classify
                       (accounts, assets,                    |
                        prices, rules)                       v
                                                    .accrual/ledger.json
                                                             |
                                       +---------------------+---------------------+
                                       v                                           v
                              accrual export                               accrual report
                       books/accrual.beancount                       text table or --json
                       books/accrual.csv                       (by agent, task or vendor)
```

Each step reads the previous step's file, so you can re-run `classify` after
editing rules without going back to the network, and re-run `export` or `report`
without re-classifying. The files are plain JSON and are documented in
[Data files](reference/data.md).

## Reading order

1. [Quick start](quickstart.md): run the offline demo and read its output.
2. [Concepts and worked numbers](concepts.md): stroops, postings, conversions,
   de-duplication, commodity names, mux ids and report totals, with numbers from
   real runs. The [glossary](glossary.md) defines the terms.
3. The guide for your role, then the [reference](reference/cli.md) when you need
   an exact flag, key or error message.

Maintainer: [dontriimmaz](https://github.com/dontriimmaz). Source:
[github.com/dontriimmaz/accrual](https://github.com/dontriimmaz/accrual).
License: Apache-2.0.
