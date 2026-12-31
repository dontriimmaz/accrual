# Walkthrough: a contract account via RPC events

Contract accounts (`C...`, and the muxed `W...` form) do not have Horizon payment
history. Token transfers involving them are contract events, and Accrual reads
them from Stellar RPC `getEvents`. This guide covers what is read, how to choose
a ledger range, the retention-window caveat, and what the real runs looked like.

Everything below was run on 2026-12-31 against the public testnet RPC
(`https://soroban-testnet.stellar.org`) and a third-party testnet contract that was
chosen because it had recent transfers. Its address is shown as `C...` below because
it is not an account of this project.

## 1. What is read

For one contract account Accrual sends `getEvents` with four filters, covering the
two event shapes (SEP-41 transfers have three topics, Stellar Asset Contract transfers
add a fourth topic with the asset name) and both roles of the account:

```text
[transfer, <account>, *, *]     [transfer, <account>, *]     account is the sender
[transfer, *, <account>, *]     [transfer, *, <account>]     account is the receiver
```

Each matching event becomes one payment record (`id` = `ev:<event id>`,
`source` = `rpc`):

| Event part | Becomes |
|---|---|
| topic 1, topic 2 | `from`, `to` (base addresses; a muxed address is split into base and mux id) |
| the contract id, or topic 3 | `asset` (see below) |
| data: an `i128`, or a map `{amount, to_muxed_id}` (CAP-0067) | `amount`; a `u64` `to_muxed_id` becomes `toMuxId`; a string or bytes `to_muxed_id` becomes `memo` |
| `ledgerClosedAt`, `txHash` | `time`, `txHash` |

Events from failed calls (`inSuccessfulContractCall: false`), events with a negative
amount, and events that are not a well-formed `transfer` are ignored.

**Asset naming.** A Stellar Asset Contract names its classic asset in topic 3
(`native` or `CODE:ISSUER`). Any contract can write that, so Accrual accepts the name
only if the event's contract id equals the contract id derived from that asset on the
synced network. Otherwise the asset is the contract id itself, which Accrual
[names](../concepts.md#commodity-names-and-look-alike-assets) `TOKEN-<last 6>` unless
you map it under `assets:`.

**No fees.** Contract accounts do not pay transaction fees, so a contract-only sync
stores no fee records. If a classic account pays the fee, sync that account too.

## 2. Pick a ledger range

RPC keeps only a window of recent ledgers. Check what your server has:

```sh
curl -s -X POST https://soroban-testnet.stellar.org -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}'
```

```json
{"jsonrpc":"2.0","id":1,"result":{"status":"healthy","latestLedger":6531398,"latestLedgerCloseTime":"1798680652","oldestLedger":6410439,"oldestLedgerCloseTime":"1798075854","ledgerRetentionWindow":120960}}
```

That window is 120,960 ledgers: with five-second ledgers, seven days. Anything older
is not served, and **it cannot be recovered through RPC**. A sync that starts earlier
than `oldestLedger` fails with:

```text
accrual: RPC getEvents error -32600: startLedger must be within the ledger range: 6410489 - 6531448
```

Choose the range with `--start-ledger` (inclusive) and `--end-ledger` (exclusive):

- A transaction's ledger is in Horizon's `/transactions/<hash>` as `ledger`, and
  `getHealth` gives the latest one. At five seconds per ledger, one day is about
  17,280 ledgers.
- `--from` and `--to` also work, but they only filter events by close time **after**
  they are fetched. They do not shorten the scan, so combine them with ledger bounds.

### The retention-window caveat

If you give no `--start-ledger`, Accrual reads the whole retained window. It calls
`getHealth` and starts at the smaller of the latest ledger and the oldest ledger plus
16, because the oldest ledger moves forward while the scan runs, and prints a warning:

```text
No --start-ledger given; scanning the RPC retention window from ledger 6410521.
Warning: transfers older than this window are NOT included. Sync contract accounts regularly.
```

Consequences:

- **Anything older than the window is silently out of scope.** Run `sync` at least
  once inside the window of every period you need, for example weekly, and keep the
  `payments.json` (it accumulates; records are never removed). A month-end close that
  starts on day 9 cannot include transfers from day 1 through RPC alone.
- **A full-window scan of a busy account is slow.** Each `getEvents` response scans a
  bounded number of ledgers and Accrual follows the cursor to the end, with no progress
  output. In the runs: a quiet account (6 transfers in the window) took 31 seconds;
  a very busy contract did not finish in over 200 seconds. Use ledger bounds for busy
  accounts.

## 3. Sync

A bounded range on the busy contract (1,600 ledgers):

```sh
accrual sync --account C... --rpc-url https://soroban-testnet.stellar.org --start-ledger 6529401 --end-ledger 6531000
```

```text
C...: 2554 transfers from RPC events
Store now holds 2554 payments and 0 fees in .accrual\payments.json
```

That took 13 seconds. The window start of the quiet account:

```sh
accrual sync --account C... --rpc-url https://soroban-testnet.stellar.org
```

```text
No --start-ledger given; scanning the RPC retention window from ledger 6410521.
Warning: transfers older than this window are NOT included. Sync contract accounts regularly.
C...: 6 transfers from RPC events
Store now holds 6 payments and 0 fees in .accrual\payments.json
```

Set the server once with the environment instead of a flag:

```sh
export ACCRUAL_RPC_URL=https://soroban-testnet.stellar.org
```

A real record from the bounded run (addresses shortened):

```json
{
  "id": "ev:0028043563757617152-0000000016",
  "source": "rpc",
  "time": "2026-12-30T22:44:27Z",
  "txHash": "4bbef18c...d96629d8c",
  "from": "CAYPAQ...XH2JA",
  "to": "GDBXA4...KDOBH",
  "asset": "native",
  "amount": "168800000000"
}
```

`asset: "native"` shows the contract id was verified as the native-asset contract.
`amount` is 168,800,000,000 stroops, 16,880 XLM.

## 4. Classify

Contract accounts need an `accounts:` entry just like classic ones. With only an empty
rules file the same 2,554 records are booked, all uncategorized:

```text
Posted 2554 balanced transactions (2554 uncategorized) to .accrual\ledger.json
```

and, because nothing is mapped, issued assets take the issuer-suffix names and the
wallet is a generated name. From that real run, the first Beancount transaction:

```text
2026-12-30 * "GDBXA45U...WDOBH" "Payment to GDBXA4...DOBH"
  txhash: "4bbef18c34c7096305564be6a17ce4542d223b38bd4fd0b94957372d96629d8c"
  vendor: "GDBXA45U...WDOBH"
  Expenses:Uncategorized  16880.0000000 XLM
  Assets:Wallet:CAYP-HXH2JA  -16880.0000000 XLM
```

and an issued asset appeared as the commodity `USDC-FLA5` (issuer suffix). For your own
contract account, give it a name and an agent, map the assets you trust, and add
rules for the counterparties:

```yaml
accounts:
  C...: { name: "Assets:Agents:Writer", agent: writer }
assets:
  "USDC:G...": USDC
rules:
  - match: { counterparty: "G...", direction: out }
    post: "Expenses:API:Search"
    vendor: "Search API"
```

## 5. Mixing both source types

If an agent has a classic account and a contract account, sync both into the same data
directory:

```sh
accrual sync --account G... --account C... --rpc-url https://rpc.example --start-ledger 6529401
```

The ledger bounds apply only to the `C`/`W` accounts; `--from`/`--to` apply to both.
A token transfer between the two accounts is visible to Horizon (as a balance change
on an `invoke_host_function` operation) and to RPC (as an event). `classify` removes the
duplicate, see [Cross-source de-duplication](../concepts.md#cross-source-de-duplication).

## 6. Muxed contract addresses

A `W...` payment destination appears in events as the contract plus a mux id. Rules can
match on that id; see [Per-customer sub-accounts with mux ids](muxed-sub-accounts.md).

## Common mistakes

- **No `--rpc-url`.** The error is `--rpc-url (or ACCRUAL_RPC_URL) is required to sync
  contract account C...` (exit 2).
- **A start ledger that is too old** (outside retention): `startLedger must be within the
  ledger range`. Query `getHealth` and use a ledger inside it.
- **Relying on RPC for history.** Plan the sync cadence around the retention window, or
  keep earlier history from an earlier run.
- **Expecting non-transfer events.** `mint`, `burn`, `clawback` and other events from
  contracts are not collected from RPC.
- **Treating "0 transfers" as success.** An empty result can mean a window with no
  activity or an `--end-ledger` before the activity.

## Limits of verification

The sync path was run against live public testnet RPC with a bounded range and the
full window as above. A `W...` event, a CAP-0067 map-form event from a live server,
and mainnet were not run against live servers; those are covered by tests that decode
real XDR built with the SDK.
