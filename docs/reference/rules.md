# Rules file

YAML with these top-level keys, all optional.

| Key | Meaning |
|---|---|
| `reportingCurrency` | Commodity symbol for reports, default `USD` |
| `accounts` | Owned addresses (`G`, `C`, `M`, `W`; muxed forms are reduced) mapped to `{ name, agent }`. `name` is the ledger account |
| `assets` | `native`, `CODE:ISSUER` or `C...` mapped to a commodity symbol |
| `prices` | `<currency>: { <commodity>: "<price>" }`, up to 7 decimals |
| `rules` | Ordered list of `{ match, post, vendor, tag }` |

## match

All given conditions must hold: `counterparty` (the other side; a `W`/`M` address also sets `muxId`), `muxId`, `memo`, `memoPrefix`, `asset` (asset string or commodity), `direction` (`in` or `out`).

## Effects

- `post`: ledger account for the other side. Names start with `Assets`, `Liabilities`, `Equity`, `Income` or `Expenses`, then capitalised words (`Expenses:API:Weather`).
- `vendor`: vendor tag. Defaults to the last part of `post`, or the counterparty.
- `tag`: extra tags. Values may use `$memo`, `$memoSuffix` (memo without the matched prefix), `$counterparty`, `$muxId`. The tags `agent`, `vendor`, `muxid`, `txhash` are set by Accrual.

For each field the first matching rule that sets it wins. Errors name the path in
the file (`rules[2].post`).
