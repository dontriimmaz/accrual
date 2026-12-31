# Reviewers and auditors

This guide is for someone who has to decide whether a set of books produced by
Accrual can be relied on: a reviewer, an auditor, an engineer on the finance team. It
explains what the output asserts, how to reproduce it independently, how to trace
an entry to the chain, and what is outside its scope. For the accounting-scope
statement see [Security and accounting scope](../project/security-and-scope.md).

## What the output establishes

- **Every entry has a source.** Each ledger transaction has the Stellar transaction hash
  (`txHash`, Beancount `txhash:`) and an id that identifies the Horizon operation
  (`op:<id>`), the RPC event (`ev:<id>`), or the fee (`fee:<hash>:<payer suffix>`).
- **Every transaction balances** per commodity, checked before the ledger is written.
- **Amounts are exact.** Integer stroops, never floating point.
- **Nothing is dropped silently.** A payment that touches an owned account is booked,
  to `Uncategorized` if no rule applies, and the `classify` summary counts them.
- **Output is deterministic.** The same `payments.json` and rules file always produce
  the same `ledger.json` and exports.

## What it does not establish

- That the rules file is right. The vendor and account names are the rules author's
  judgement; Accrual applies them.
- That the data is complete (see [coverage](#coverage-what-is-and-is-not-collected)).
- Valuation. Prices are one fixed table in the rules file and apply to reports only; no
  realised gains, no cost basis, no tax treatment.
- Anything about accounts that were not synced, or about off-chain events.

## Reproducing the books independently

Because the steps are deterministic and the files are plain JSON, a second person can
check the whole chain. On the real testnet account from the
[Horizon walkthrough](classic-account-horizon.md):

```sh
accrual sync --account G... --data .first
accrual sync --account G... --data .second     # a separate run, ideally on another machine
diff .first/payments.json .second/payments.json
accrual classify --data .second
diff .first/ledger.json .second/ledger.json
```

Both `diff` commands printed nothing in the test run: identical collected data and
identical ledgers. (For a range that includes very recent ledgers, two runs minutes apart
can differ because new payments arrived; use `--to` with a past date.)

Then fix the rules file's version: store it in version control and record its hash
next to the exports.

```sh
sha256sum accrual.rules.yaml .accrual/payments.json books/accrual.csv
```

## Checks on the exports

**Balance by commodity.** In `accrual.csv` every transaction's rows sum to zero, so the
sum of the `amount` column per `commodity` over the whole file is zero:

```sh
awk -F, 'NR>1{s[$5]+=$6} END{for(c in s) printf "%s %.7f\n", c, s[c]}' books/accrual.csv
```

```text
XLM 0.0000000
```

(awk uses floating point, so treat tiny non-zero results on very large files as
rounding in awk, and prefer a decimal tool for exactness.)

**Row counts.** Payments produce two rows each, path payments four, fees two. A
ledger of N transactions with P path payments has 2N + 2P rows.

**Fees.** Sum `Expenses:NetworkFees` and compare it with the sum of `fee_charged` for the
account's transactions from Horizon; only fees the account paid are included, and
failed transactions' fees are included too.

**Uncategorized.** Filter the CSV for `Uncategorized` accounts. Each row should be
explained or turned into a rule.

**Conversions.** For path payments, `Equity:Conversions` rows come in pairs of two
commodities. The net balance of that account is the cumulative effect of conversions.

## Tracing an entry to the chain

Take the `txhash` of an entry and ask the server that Accrual used.

Classic account, Horizon:

```sh
curl -s https://horizon-testnet.stellar.org/transactions/<txhash>
curl -s https://horizon-testnet.stellar.org/transactions/<txhash>/operations
```

For the entry in the walkthrough, the transaction response contained
`"ledger": 6531454`, `"created_at": "2026-12-31T01:35:32Z"`, `"fee_charged": "100"`,
`"memo": "task:report-1"`, `"successful": true`, which match the stored fee record and the
payment's date and memo. In the operations response, `id` matches the entry id
(`op:<id>`), `amount` matches in decimal (`"5.0000000"` is 50,000,000 stroops), and `from`,
`to` and the asset match.

Contract account, RPC: use `getEvents` with `startLedger` set to the event's ledger and a
`transfer` topic filter, or `getTransaction` for the hash, and compare the decoded
topics (sender, receiver) and the `i128` amount with the record. The event id in `ev:<id>`
is the RPC event's own id. RPC only serves the retention window; for older entries use a
block explorer or your archive.

## Coverage: what is and is not collected

| Collected | Not collected |
|---|---|
| Payments, path payments, create account, account merge, Stellar Asset Contract balance changes (transfer, mint, burn, clawback) for G/M accounts | Offers and trades, liquidity pool deposits and withdrawals, claimable balances, trustline and other operations |
| Fees the synced account paid, including failed transactions | Fees paid by another account (fee-bump, sponsor); zero fees |
| SAC and SEP-41 `transfer` events for C/W accounts | Other contract events, and non-SAC token transfers of a G account (RPC is queried only for C/W accounts) |
| Records inside `--from`/`--to` and the RPC retention window | History older than the RPC window for contract accounts |

Failed transactions' payments are not booked (only their fees).

Because only owned accounts' sides are booked, **a payment between two third parties is
never booked**, even if it appears in an intermediate record.

## What to look at in the rules file

- `accounts:`. Every address you consider yours is listed, with the right agent.
- `assets:`. Each mapped asset string is the issuer you expect. A mapped look-alike would
  be priced as the real asset.
- `prices:`. The rates and their source. Prices are undated.
- `rules:`. Order, specificity, and any broad rules (`memoPrefix` alone) that set `post`.
- Run `accrual classify` and read the uncategorized count.

## Limits of verification (for the tool)

- The test suite runs offline against fake Horizon and RPC servers with realistic
  response shapes, plus real XDR for RPC events. Golden files fix the exports.
- By hand on 2026-12-22 and 2026-12-31 the testnet example and sync runs were done
  against public testnet servers (see [Limitations](../project/limitations.md)). Mainnet
  has not been run.
- Beancount validation with `bean-check` has not been run by the maintainers yet.

## Reporting a problem

Open an issue at
[github.com/dontriimmaz/accrual/issues](https://github.com/dontriimmaz/accrual/issues)
with the transaction id, the payment record from `payments.json` and the rule that
applied. For security-sensitive reports use the private channel in
[Security](../project/security.md).
