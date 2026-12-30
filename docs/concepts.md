# Concepts and worked numbers

## Stroops

Stellar amounts have seven decimal places. Accrual stores every amount as an
integer number of stroops (`1 USDC = 10,000,000 stroops`) and converts only for
display, so sums are exact.

## Double entry

Every transaction has postings that sum to zero per commodity. Debits are
positive, credits negative.

A payment of 0.5 USDC from the Researcher agent to a weather API (rule:
`post: "Expenses:API:Weather"`):

| Account | Amount |
|---|---|
| `Expenses:API:Weather` | 0.5000000 USDC |
| `Assets:Agents:Researcher` | -0.5000000 USDC |

The network fee of 100 stroops (0.00001 XLM) for that transaction:

| Account | Amount |
|---|---|
| `Expenses:NetworkFees` | 0.0000100 XLM |
| `Assets:Agents:Researcher` | -0.0000100 XLM |

## Path payments

The agent sends 12 XLM; the vendor receives 1.4 USDC. Accrual books both legs
through `Equity:Conversions`, so each commodity balances on its own:

| Account | Amount |
|---|---|
| `Assets:Agents:Researcher` | -12.0000000 XLM |
| `Equity:Conversions` | 12.0000000 XLM |
| `Equity:Conversions` | -1.4000000 USDC |
| `Expenses:Compute` | 1.4000000 USDC |

## Commodities and look-alike assets

Anyone can issue an asset named `USDC`. An issued asset therefore becomes
`USDC-<last 4 of issuer>` unless your rules map it (`assets:`). Only map assets
you trust.

## Reporting currency

`accrual report` totals expenses per key in native commodities and, when
`prices:` has a rate for every commodity in that row, in the reporting currency.
With `XLM: "0.12"`, the 550 stroops of fees in the example data (0.000055 XLM)
convert to 66 stroops of USD (0.0000066), rounded half away from zero. A row with
a commodity that has no price shows `n/a (no price)` instead of a wrong total.

## Where data lives

`sync` writes raw payments to `.accrual/payments.json`; `classify` writes
`.accrual/ledger.json`. Re-run `classify` after editing rules without syncing again.
