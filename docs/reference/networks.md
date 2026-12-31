# Networks

`--network` (or `ACCRUAL_NETWORK`) names which Stellar network the servers must
serve. Before reading any data from a server, `sync` asks it for its network
passphrase (Horizon's root document, or RPC `getNetwork`) and compares it with the
table below. A mismatch stops the command with
`<url> serves "<passphrase>", not the <network> network`, which prevents a mainnet
URL from being booked into a testnet data directory by accident.

| `--network` | Network passphrase | Default Horizon URL |
|---|---|---|
| `testnet` (default) | `Test SDF Network ; September 2015` | `https://horizon-testnet.stellar.org` |
| `mainnet` | `Public Global Stellar Network ; September 2015` | `https://horizon.stellar.org` |
| `futurenet` | `Test SDF Future Network ; October 2022` | `https://horizon-futurenet.stellar.org` |
| `local` | `Standalone Network ; February 2017` | none: `--horizon-url` is required |

There is no default Stellar RPC URL for any network. A `C` or `W` account always
needs `--rpc-url` (or `ACCRUAL_RPC_URL`). The verification runs for this
documentation used the public testnet RPC, `https://soroban-testnet.stellar.org`.

## Choosing servers

- **Horizon** serves classic account history. Use the default public host, a host from
  your infrastructure provider, or your own. Anything that exposes the Horizon REST API
  at its root works; a trailing `/` is ignored.
- **Stellar RPC** serves events for contract accounts. Hosts differ in how many
  ledgers of events they retain: the public testnet RPC reported
  `ledgerRetentionWindow: 120960` ledgers (seven days at five-second ledgers) when
  this was written, and servers can set another value. `getHealth` reports
  `oldestLedger` and `latestLedger`; `getEvents` outside that range fails with
  `startLedger must be within the ledger range: <oldest> - <latest>`.
- **Local network.** Run a standalone node (for example with the Stellar Quickstart
  Docker image in local mode), point `--horizon-url` at its Horizon and `--rpc-url` at
  its RPC, and use `--network local`.

## One network per data directory

The first `sync` into a data directory stores its network in `payments.json`. Syncing
another network into it fails with
`<dir> already holds testnet data; use another --data directory for mainnet`. Keep one
directory per network:

```sh
accrual sync --account G... --network testnet --data .accrual-testnet
```

Imported files (`--from-file`) are labelled with the `--network` you pass; they are
not checked against any network.

## Protocol notes

- Muxed contract addresses (`W...`, CAP-0084) exist from Protocol 30. The public
  testnet RPC reported protocol version 30 when tested. Accrual decodes `W`
  addresses itself and does not depend on the SDK knowing the prefix.
- Contract events in the CAP-0067 map form (`amount` plus `to_muxed_id`) are
  decoded; the bare `i128` amount form is decoded too.
- All dates are UTC. Ledger close time is the clock used for `--from`, `--to` and
  transaction dates.
