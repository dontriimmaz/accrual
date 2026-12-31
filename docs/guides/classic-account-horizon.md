# Walkthrough: a classic account via Horizon

This walkthrough books the history of a classic (`G...`) account from Horizon,
from an empty directory to a Beancount file and a report. It uses a real run on
the public testnet on 2026-12-31 with two throwaway accounts: an "agent" that was
funded by Friendbot and then paid a "vendor" three times, twice with a task memo.
Replace the addresses with your own. Everything is testnet: no real funds.

You need the build from the [Quick start](../quickstart.md) and network access to a
Horizon server.

## 1. Know what you are syncing

- The address to sync is the account that pays (or receives): your agent's `G...`
  address. Public keys only; Accrual never needs the secret.
- `M...` (muxed) is accepted and reduced to its `G...` base.
- Decide the period. `--from 2026-12-31 --to 2026-12-31` is one UTC day. Without
  `--from` and `--to` the whole history is read, newest first, which is fine for a
  young account and slow for an old one.
- Decide the network: `testnet` is the default. Mainnet is not covered here (see
  [Limitations](../project/limitations.md)).

```text
agent   GBLBIOPI2A5CWY5XCNE6A7RIOBQLECAO425FMPYUM3J6TBUZ5RUVLXTO   (throwaway testnet account)
vendor  GA3YGZZ2AD3FMHWHQIY3KJQ4NXC54JGLOH6HVZSCSM25LGRTHTA27DCF   (throwaway testnet account)
```

## 2. Sync

```sh
accrual sync --account GBLBIOPI2A5CWY5XCNE6A7RIOBQLECAO425FMPYUM3J6TBUZ5RUVLXTO --from 2026-12-31 --to 2026-12-31
```

```text
GBLBIOPI2A5CWY5XCNE6A7RIOBQLECAO425FMPYUM3J6TBUZ5RUVLXTO: 4 transfers, 3 fees from Horizon
Store now holds 4 payments and 3 fees in .accrual\payments.json
```

Four transfers: Friendbot's funding (a `create_account` operation) and three payments
to the vendor. Three fees: the three transactions the agent itself submitted (the
funding transaction's fee was not the agent's). Behind the scenes Accrual first asked
Horizon's root for the network passphrase, then read `/accounts/<G>/payments` and
`/accounts/<G>/transactions` newest first, joining transactions to get memos and fees.

Syncing again, with or without a date range, adds only what is new: the store still
holds `4 payments and 3 fees`. Open `.accrual/payments.json` to read the raw records;
the fields are in [Data files](../reference/data.md#paymentsjson).

## 3. Write a first rules file

Start with the minimum: who is yours, and what are the vendors. Save as
`accrual.rules.yaml`:

```yaml
reportingCurrency: USD
accounts:
  GBLBIOPI2A5CWY5XCNE6A7RIOBQLECAO425FMPYUM3J6TBUZ5RUVLXTO: { name: "Assets:Agents:Researcher", agent: researcher }
prices:
  USD:
    XLM: "0.12"
rules:
  - match: { counterparty: "GA3YGZZ2AD3FMHWHQIY3KJQ4NXC54JGLOH6HVZSCSM25LGRTHTA27DCF" }
    post: "Expenses:API:Reports"
    vendor: "Report API"
  - match: { memoPrefix: "task:" }
    tag: { task: "$memoSuffix" }
```

The price is a fixed demonstration rate, not market data; use the rate your
accountant tells you.

## 4. Classify and look for gaps

```sh
accrual classify
```

```text
Posted 7 balanced transactions (1 uncategorized) to .accrual\ledger.json
```

Seven transactions: four payments and three fees. One is uncategorized. Find it in
the export or in `ledger.json`: it is the 10,000 XLM from Friendbot, booked as
`Income:Uncategorized` because no rule matched its sender. Real accounts have the same
pattern: funding from a treasury, refunds from vendors, airdrops. Add a rule for it
(the funder's address is in `payments.json`, field `from`):

```yaml
  - match: { counterparty: "GAIH3ULLFQ4DGSECF2AR555KZ4KNDGEKN4AFI4SU2M7B43MGK3QJZNSR", direction: in }
    post: "Equity:Funding"
    vendor: "Friendbot"
```

```sh
accrual classify
```

```text
Posted 7 balanced transactions (0 uncategorized) to .accrual\ledger.json
```

Changing a rule never needs a new sync.

## 5. Report

```sh
accrual report --by task
```

```text
Spending by task (reporting currency USD)
TASK      TXS  NATIVE TOTALS  USD
(none)    4    1.0000300 XLM  0.1200036
report-1  1    5.0000000 XLM  0.6000000
report-2  1    2.5000000 XLM  0.3000000
```

`(none)` is the 1 XLM payment with no memo plus the three fees. By vendor:

```sh
accrual report --by vendor
```

```text
Spending by vendor (reporting currency USD)
VENDOR           TXS  NATIVE TOTALS  USD
Report API       3    8.5000000 XLM  1.0200000
Stellar network  3    0.0000300 XLM  0.0000036
```

Check the arithmetic: 5 + 2.5 + 1 = 8.5 XLM; at 0.12 USD that is 1.02. Fees are
3 x 100 stroops = 300 stroops = 0.00003 XLM.

## 6. Export

```sh
accrual export --format beancount --rules accrual.rules.yaml
accrual export --format csv
```

The first two transactions of `books/accrual.beancount`:

```text
2026-12-31 * "Friendbot" "Payment from GAIH3U...ZNSR"
  txhash: "6cf6380a7e147994ac1e06d0c9370a1b9ed437c95ed86c0017ea10f23159b358"
  agent: "researcher"
  vendor: "Friendbot"
  Assets:Agents:Researcher  10000.0000000 XLM
  Equity:Funding  -10000.0000000 XLM

2026-12-31 * "Stellar network" "Network fee"
  txhash: "137ff5e4a48807a1be3d34a8f996dc7754a78e09cbfcdffd1b2a94877b4a191b"
  agent: "researcher"
  vendor: "Stellar network"
  Expenses:NetworkFees  0.0000100 XLM
  Assets:Agents:Researcher  -0.0000100 XLM
```

## 7. Verify one transaction against the chain

The `txhash` is the lookup key. Ask Horizon directly:

```sh
curl -s https://horizon-testnet.stellar.org/transactions/137ff5e4a48807a1be3d34a8f996dc7754a78e09cbfcdffd1b2a94877b4a191b
```

The response includes (abridged) `"ledger": 6531454`, `"created_at": "2026-12-31T01:35:32Z"`,
`"fee_account": "GBLBIOPI..."`, `"fee_charged": "100"`, `"memo": "task:report-1"`,
`"successful": true`. These match the stored record: fee 100 stroops, the memo that
became the task tag, and the UTC date of the transaction.

## What Horizon sync collects

| Horizon operation | Booked as |
|---|---|
| `payment` | A payment of `amount` in `asset`. Mux ids from `from_muxed_id` / `to_muxed_id` |
| `path_payment_strict_send`, `path_payment_strict_receive` | A payment with `sentAsset` and `sentAmount` (conversion postings) |
| `create_account` | A native payment of the starting balance from the funder |
| `account_merge` | A native payment of the merged balance to the destination (one extra request per merge for the operation's effects) |
| `invoke_host_function` | One payment per Stellar Asset Contract balance change that involves the account: `transfer`, `mint` (from the issuer), `burn` and `clawback` (to the issuer). This is how x402 and MPP payments from classic accounts show up |
| Failed transactions | Their payments are skipped, but their fees are booked |
| Anything else (offers, liquidity pools, claimable balances, trustline changes) | Not booked |

Fees: only fees the synced account itself paid. Transactions whose fee source is
another account (fee bumps, sponsors) and zero fees are skipped.

## Common mistakes

- **Forgetting `--to` is inclusive.** `--to 2026-12-31` includes all of 31 December UTC.
- **Using local dates.** All bounds are UTC, so the end of a month in a non-UTC time
  zone can land in the next month's books.
- **Syncing the wrong network.** A mainnet account on testnet fails with
  `GET <url> failed: 404 Not Found` (the account does not exist there).
- **Not listing the account in `accounts:`.** The books still work, using a generated
  `Assets:Wallet:<...>` account and no agent tag.
- **Expecting trades.** Order-book trades and liquidity pool movements are not booked.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `0 transfers, 0 fees` | Wrong date range or network |
| `fetch failed` | URL or connection problem; the URL is not printed |
| Very slow sync of an old account | Add `--from`; the whole history is read otherwise |
| `Horizon history exceeds 1000 pages` | Sync month by month |

More in [Troubleshooting](../project/troubleshooting.md).
