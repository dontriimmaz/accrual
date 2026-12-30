# Setup and environment

Node.js 22.12 or later (CI uses 24).

```sh
npm ci
npm run check      # typecheck, lint, test, build
npm run demo       # offline example
npm run testnet    # testnet example (network access needed)
```

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `ACCRUAL_NETWORK` | `testnet` | Default for `--network` |
| `ACCRUAL_HORIZON_URL` | public Horizon for the network | Horizon base URL |
| `ACCRUAL_RPC_URL` | none | Stellar RPC URL for `C` accounts |
| `UPDATE_GOLDEN` | unset | Set to `1` while running `npm test` to rewrite `test/golden/` |

No variable holds a secret. `npm run testnet` creates throwaway keys in memory
and funds them with Friendbot; it never writes or prints them.

## Tests

`npm test` runs Vitest offline: strkey (G, C, M, W), amounts, rules, classification
of `examples/`, golden Beancount and CSV, fake Horizon and RPC servers (RPC events
are real XDR built with the SDK), and the CLI end to end.

## What was verified live

On 2026-12-22 `npm run testnet` ran against public testnet Horizon (3 transfers,
2 fees synced, classified and exported) and real testnet RPC `getEvents`
transfer events decoded. A full contract-account sync, `W...` events and mainnet
were not run against a live server.
