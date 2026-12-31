# Per-customer sub-accounts with mux ids

A muxed address adds a 64-bit id to an account address. `M...` wraps a classic
`G...` account; from Protocol 30, `W...` wraps a contract `C...` account
([CAP-0084](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0084.md)).
A vendor can use one account and give each of its customers, or each of your tasks,
a different id. This guide shows how Accrual books such payments, with a complete
payments file and rules file, and the output of a real run.

Background on the encoding is in [Concepts](../concepts.md#muxed-addresses).

## What Accrual does with a mux id

1. The address is split into the **base** account and the **mux id** (a decimal
   string). Payment records keep the base address in `from`/`to` and the id in
   `fromMuxId`/`toMuxId`.
2. A rule's `match.muxId` compares with the mux id of the **counterparty**: the
   receiver of an outgoing payment, the sender of an incoming one.
3. `match.counterparty` given as an `M` or `W` address means "that base account and that
   id". Given as `G` or `C`, it matches every id.
4. `$muxId` can be used in `vendor` and `tag` values.
5. The transaction gets the tag `muxid`, which appears as Beancount metadata.

The mux id on **your own** side is stored in `payments.json` but is not used by rules
and does not produce a `muxid` tag.

## Example: one search contract, three sub-accounts

The writer agent (contract `CACQKB...QLC2U`) pays a search API contract
(`CADAMB...MSST`) four times, to mux ids 7, 8, 7 and 9. The payments go into
`payments.json` (this is the import format: contract events already reduced to base
addresses and mux ids):

```json
{
  "payments": [
    { "id": "ev:0000000100000000-0000000001", "source": "rpc", "time": "2026-11-11T09:00:00Z",
      "txHash": "00000000000000000000000000000000000000000000000000000000000007d2",
      "from": "CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U",
      "to": "CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST", "toMuxId": "7",
      "asset": "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL",
      "amount": "32500000", "memo": "task:t-201" },
    { "id": "ev:0000000200000000-0000000001", "source": "rpc", "time": "2026-11-11T09:30:00Z",
      "txHash": "00000000000000000000000000000000000000000000000000000000000007d3",
      "from": "CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U",
      "to": "CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST", "toMuxId": "8",
      "asset": "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL",
      "amount": "12000000", "memo": "task:t-202" },
    { "id": "ev:0000000300000000-0000000001", "source": "rpc", "time": "2026-11-12T09:00:00Z",
      "txHash": "00000000000000000000000000000000000000000000000000000000000007d4",
      "from": "CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U",
      "to": "CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST", "toMuxId": "7",
      "asset": "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL",
      "amount": "5000000", "memo": "task:t-203" },
    { "id": "ev:0000000400000000-0000000001", "source": "rpc", "time": "2026-11-13T09:00:00Z",
      "txHash": "00000000000000000000000000000000000000000000000000000000000007d5",
      "from": "CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U",
      "to": "CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST", "toMuxId": "9",
      "asset": "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL",
      "amount": "1000000", "memo": "task:t-204" }
  ],
  "fees": []
}
```

Rules, one per id, with the base-account rule last as a catch-all for ids you have not
named. Customer 8 is matched with its `W` address (the base contract and id 8 in one
string) to show both forms:

```yaml
reportingCurrency: USD
accounts:
  CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U: { name: "Assets:Agents:Writer", agent: writer }
assets:
  "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL": USDC
prices:
  USD: { USDC: "1" }
rules:
  - match: { counterparty: "CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST", muxId: "7" }
    post: "Expenses:API:Search:Customer7"
    vendor: "Search API (customer 7)"
  - match: { counterparty: "WADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMAAAAAAAAAAABAKDS" }
    post: "Expenses:API:Search:Customer8"
    vendor: "Search API (customer 8)"
  - match: { counterparty: "CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST" }
    post: "Expenses:API:Search:Other"
    vendor: "Search API (other ids: $muxId)"
  - match: { memoPrefix: "task:" }
    tag: { task: "$memoSuffix" }
```

Run it:

```sh
accrual sync --from-file payments.json
accrual classify --rules rules.yaml
accrual report --by vendor --rules rules.yaml
accrual export --format beancount --rules rules.yaml
```

```text
Imported 4 payments and 0 fees from payments.json
Store now holds 4 payments and 0 fees in .accrual\payments.json
Posted 4 balanced transactions (0 uncategorized) to .accrual\ledger.json
Spending by vendor (reporting currency USD)
VENDOR                     TXS  NATIVE TOTALS   USD
Search API (customer 7)    2    3.7500000 USDC  3.7500000
Search API (customer 8)    1    1.2000000 USDC  1.2000000
Search API (other ids: 9)  1    0.1000000 USDC  0.1000000
Wrote books\accrual.beancount
```

Customer 7's two payments are 3.25 + 0.5 = 3.75 USDC. The `W...` address in the second
rule was reduced to base `CADAMB...MSST` plus id `8` when the file was read. The
third rule has no id, so it catches every id not matched above, and `$muxId` puts the
id (9) into the vendor.

Two of the resulting Beancount transactions:

```text
2026-11-11 * "Search API (customer 7)" "Payment to CADAMB...MSST (task:t-201)"
  txhash: "00000000000000000000000000000000000000000000000000000000000007d2"
  agent: "writer"
  muxid: "7"
  task: "t-201"
  vendor: "Search API (customer 7)"
  Expenses:API:Search:Customer7  3.2500000 USDC
  Assets:Agents:Writer  -3.2500000 USDC

2026-11-13 * "Search API (other ids: 9)" "Payment to CADAMB...MSST (task:t-204)"
  txhash: "00000000000000000000000000000000000000000000000000000000000007d5"
  agent: "writer"
  muxid: "9"
  task: "t-204"
  vendor: "Search API (other ids: 9)"
  Expenses:API:Search:Other  0.1000000 USDC
  Assets:Agents:Writer  -0.1000000 USDC
```

(The example addresses are synthetic: `CADAMB...` is the contract made of 32 bytes of
`0x03`, so it is a valid address but not a real contract.)

## Making the mux addresses yourself

The library builds them, which helps when you need the `W...` string for a rules file:

```js
import { muxAddress, parseAddress } from "accrual";
const w8 = muxAddress("CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST", "8");
// WADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMAAAAAAAAAAABAKDS
parseAddress(w8); // { kind: "W", base: "CADAMB...MSST", muxId: "8" }
```

## Where mux ids come from in real data

- **Horizon:** `payment` operations to an `M...` destination carry `to_muxed_id`;
  Stellar Asset Contract balance changes carry `destination_muxed_id`.
- **RPC events:** the CAP-0067 map form of a `transfer` event carries `to_muxed_id` as
  a `u64`. If that field is a string or bytes it is a memo instead, and Accrual stores
  it as `memo`. An event whose address topic is itself an `M` or `W` address is
  split the same way.

## Common mistakes

- **Expecting inbound ids to match.** `muxId` compares with the counterparty's id. A
  customer paying your `W...` address is recorded with `toMuxId`, which is your own side,
  so rules cannot match it today.
- **Unquoted ids.** Write `muxId: "7"`. A YAML number above 2^53 loses precision.
- **Rule order.** The base-account catch-all must come after the id-specific rules, or
  it sets `post` and `vendor` first.
- **Reading ids as accounts.** Two ids of one account are the same account on chain; the
  separation is a bookkeeping view that your rules create.
