# Data files and exports

## payments.json (sync output and `--from-file` input)

```json
{ "payments": [ { "id": "op:1002", "source": "horizon", "time": "2026-11-03T10:15:00Z",
    "txHash": "…", "from": "G…", "to": "G…", "asset": "CODE:ISSUER", "amount": "5000000", "memo": "task:t-101" } ],
  "fees": [ { "txHash": "…", "time": "…", "payer": "G…", "amount": "100" } ] }
```

Amounts are whole stroops as strings. `from` and `to` are base `G` or `C`
addresses; mux ids go in `fromMuxId`/`toMuxId`. Path payments add `sentAsset`
and `sentAmount`. Imports are validated and a bad record is an error.

## Beancount

`accrual.beancount` declares commodities and accounts, then one transaction per
payment or fee, with `txhash`, `agent`, `task`, `vendor` metadata. Amounts have
seven decimals.

## CSV

One row per posting: `date, transaction_id, description, account, commodity, amount, agent, task, vendor, tx_hash`. Debits are positive. Text that starts with `=`, `+`, `-`, `@` is prefixed with `'` so spreadsheets do not run it as a formula.
