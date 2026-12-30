# TypeScript library

`import … from "accrual"` (after `npm run build`; not published to npm yet). Main exports:

| Export | Purpose |
|---|---|
| `fetchHorizonPayments({ baseUrl, account, from, to })` | Payments and fees for a `G` account |
| `fetchTransferEvents({ rpcUrl, account, networkPassphrase, startLedger })` | SAC/SEP-41 transfers for a `C` account |
| `parseRules(yaml)` / `loadRules(path)` | Rules file |
| `buildLedger(store, rules)` | Balanced `LedgerTx[]` |
| `toBeancount(txs)` / `toCsv(txs)` | Exports |
| `buildReport(txs, by, currency, prices)` | Report rows |
| `parseAddress(text)` | Split G/C/M/W into base and mux id |
| `parseAmount`, `formatAmount` | Stroops conversion |

Both sources accept a `fetchImpl` option, which the tests use to serve fake responses.
