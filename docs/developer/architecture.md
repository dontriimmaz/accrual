# Architecture

```text
src/cli.ts            commands and flags
src/sources/horizon.ts, rpc-events.ts, http.ts   collection (read-only, retry on 429/5xx)
src/strkey.ts         G, C, M and W (CAP-0084) addresses
src/store.ts          payments.json read, merge, validated import
src/rules.ts          rules file parsing and validation
src/classify.ts       payments to balanced transactions
src/ledger.ts         balance check, ledger.json
src/export/           beancount.ts, csv.ts
src/report.ts         totals by agent, task, vendor
src/prices.ts         price table and conversion
```

Design points:

- Integer stroops (`bigint`) everywhere; decimal text only at the edges.
- A transfer between a classic and a contract account can show up in both Horizon and RPC; one RPC record is dropped for each matching Horizon record.
- An RPC event may claim an asset in a fourth topic; it is believed only when the contract id equals the SAC id derived from that asset.
- Horizon history is read newest-first so a bounded date range stops early.
