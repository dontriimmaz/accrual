# Concepts and worked numbers

Every number on this page was produced by running Accrual 0.1.0 (the built
`dist/` code) on the example data in `examples/` or on the small inputs shown. The
example data is `examples/payments.json` with `examples/accrual.rules.yaml`.

## Stroops: exact integer amounts

Stellar amounts have seven decimal places. The smallest unit is one stroop:
`1 unit = 10,000,000 stroops`. Accrual stores and adds every amount as an integer
stroop count (a JavaScript `bigint`) and converts to decimal text only when it
prints or exports. Floating point is never used, so a sum of a thousand payments
is exact.

| Text | Stroops | Note |
|---|---|---|
| `12.5` | `125000000` | |
| `0.0000001` | `1` | smallest amount |
| `1.00000000` | `10000000` | trailing zero digits are accepted |
| `922337203685.4775807` | `9223372036854775807` | largest 64-bit amount, still exact |
| `-3.25` | `-32500000` | signs are accepted by the parser |
| `0.00000001` | error | `Amount "0.00000001" has more than 7 decimal places` |
| `1e5`, `1,5`, empty | error | `Invalid amount: "1e5"` |

Formatting always prints seven decimals: `125000000` becomes `12.5000000`, `-1`
becomes `-0.0000001`, `100` becomes `0.0000100`.

The usual network fee is 100 stroops, which is `0.0000100` XLM. In data files
amounts are strings of whole stroops (`"5000000"` is 0.5), so they survive JSON
without losing precision.

## Double-entry postings

A **transaction** is a set of **postings**. Each posting has an account, a signed
amount and a commodity. Positive is a debit, negative a credit. Accrual refuses to
write a transaction whose postings do not sum to zero separately for each
commodity (`Transaction <id> is unbalanced by N stroops of <commodity>`).

### A payment

The researcher agent pays 0.5 USDC to the weather API (`op:1002` in the example
data, memo `task:t-101`). The rule for that counterparty has
`post: "Expenses:API:Weather"`:

| Account | Amount |
|---|---|
| `Expenses:API:Weather` | `0.5000000 USDC` |
| `Assets:Agents:Researcher` | `-0.5000000 USDC` |

In stroops, `+5000000` and `-5000000`: they sum to zero. The transaction also
carries tags: `agent: researcher`, `task: t-101`, `vendor: Weather API`.

### A fee

The same Stellar transaction cost the agent a fee of 100 stroops. Fees are always
XLM, are paid by the fee-paying account, and are booked as their own transaction
(`fee:<txhash>:<last 6 characters of the payer>`):

| Account | Amount |
|---|---|
| `Expenses:NetworkFees` | `0.0000100 XLM` |
| `Assets:Agents:Researcher` | `-0.0000100 XLM` |

Fees carry the `agent` tag and the vendor `Stellar network`, but no `task` tag, so
in a report by task they fall under `(none)`. A fee that someone else paid for
you (fee-bump or sponsorship) is not booked to your account, and a fee of zero is
skipped.

### Money coming in

An inbound payment debits the wallet and credits the account named by a rule's
`post`. In the example, the treasury sends 100 USDC to the researcher and a rule
sends it to `Equity:Funding`:

| Account | Amount |
|---|---|
| `Assets:Agents:Researcher` | `100.0000000 USDC` |
| `Equity:Funding` | `-100.0000000 USDC` |

With no matching rule the credit goes to `Income:Uncategorized`. Outbound payments
with no rule go to `Expenses:Uncategorized`. Neither is dropped, and `classify`
prints how many transactions touched an `Uncategorized` account.

### Transfers between your own accounts

If both sides of a payment are accounts you own, Accrual books a plain transfer
with the narration `Transfer between own accounts`, applies no rules, and sets no
vendor. Ownership means: an address passed to `sync --account` or listed under
`accounts:` in the rules file. A 5 XLM move from the researcher to the writer
produces `Assets:Agents:Writer +5.0000000 XLM` and
`Assets:Agents:Researcher -5.0000000 XLM`, tagged `agent: researcher` (the sender).
Transfers are not expenses, so reports do not count them.

## Path payments and Equity:Conversions

A path payment sends one asset and delivers another. Horizon reports both the
amount delivered (`amount`) and the amount the sender spent (`source_amount`).
Accrual stores them as `amount`/`asset` and `sentAmount`/`sentAsset`.

In the example data (`op:1005`) the researcher spends 12 XLM and the compute vendor
receives 1.4 USDC. One commodity cannot balance against another, so the transaction
passes through `Equity:Conversions` and each commodity balances on its own:

| Account | Amount | Commodity sum |
|---|---|---|
| `Assets:Agents:Researcher` | `-12.0000000 XLM` | XLM: -12 + 12 = 0 |
| `Equity:Conversions` | `12.0000000 XLM` | |
| `Equity:Conversions` | `-1.4000000 USDC` | USDC: -1.4 + 1.4 = 0 |
| `Expenses:Compute` | `1.4000000 USDC` | |

Only the `Expenses:Compute` leg is counted in reports: the spend is 1.4 USDC. The
implied rate (1.4 / 12 = 0.11667 USDC per XLM) is not recorded, and Accrual does
not compute a realised gain or loss. `Equity:Conversions` accumulates the net
effect (here +12 XLM and -1.4 USDC); how to treat that balance is a decision for
your accountant.

## Cross-source de-duplication

A token transfer between a classic account and a contract account can be visible
twice: once as a Horizon `invoke_host_function` balance change and once as an RPC
`transfer` event. If you sync both accounts, both records are stored (their ids
differ: `op:<id>:<n>` and `ev:<id>`). When `classify` builds the ledger it drops
one RPC record for each Horizon record with the same transaction hash, sender,
receiver, asset and amount.

```text
store: op:1  (horizon, tx aa, G... -> C..., USDC, 20000000)
       ev:.. (rpc,     tx aa, G... -> C..., USDC, 20000000)
after dedupe: [ 'op:1' ]

store: ev:2, op:1, ev:3 with the same key
after dedupe: [ 'op:1', 'ev:2' ]
```

The match is one-to-one. Two identical RPC events against one Horizon record keep
one of them, so a genuine second transfer of the same amount in the same
transaction is not lost. The stored `payments.json` is never changed by
de-duplication; it happens each time `classify` runs.

## Commodity names and look-alike assets

A commodity is the ticker used in postings. Anyone can issue an asset with the code
`USDC`, so using the code alone would add a look-alike to the real one and price
it as the real one. Accrual therefore names issued assets `CODE-<last 4 characters
of the issuer>` unless you map them in the rules file.

| Asset string | Commodity |
|---|---|
| `native` | `XLM` |
| `USDC:GD6ROJ...BQRSL` (issuer ends `QRSL`) | `USDC-QRSL` |
| `USDC:GCFIRY...XYOJR` (a different issuer) | `USDC-YOJR` |
| `usdc:GD6ROJ...BQRSL` | `USDC-QRSL` (code is upper-cased) |
| `1ABC:GD6ROJ...BQRSL` | `A1ABC-QRSL` (must start with a letter) |
| a `C...` token contract id | `TOKEN-<last 6 characters>`, for example `TOKEN-CQLC2U` |
| `USDC:GD6ROJ...BQRSL` with `assets: {"USDC:GD6ROJ...": USDC}` | `USDC` |

Map only assets you have checked. A mapped asset gets the price you give it under
`prices:`, an unmapped one has no price, so its report totals show
`n/a (no price)` until you decide otherwise. In a real testnet run an unmapped
issued asset showed up as `USDC-FLA5`, exactly this behaviour.

RPC events carry an asset name in a fourth topic, but any contract can claim to be
"USDC". Accrual believes the claim only when the contract id equals the id derived
from that classic asset on the network you synced. Otherwise the asset is the
contract id itself.

## Muxed addresses

A muxed address adds a 64-bit id to an account address so that one account can
serve many sub-accounts. `M...` wraps a `G...` account (classic); `W...` wraps a
`C...` contract (Protocol 30, CAP-0084). Both encode 32 bytes of key followed by 8
bytes of big-endian id.

For `GCFIRY...XYOJR` and id `7`, and for `CACQKB...QLC2U` and id `7`:

```text
M  MCFIRY65OQE7DFP5KLNS2PF2LVZMUZYJX4OZIEQ36N2IQANUB5XVYAAAAAAAAAAAA5XMC
   -> kind M, base GCFIRY65OQE7DFP5KLNS2PF2LVZMUZYJX4OZIEQ36N2IQANUB5XVYOJR, muxId "7"
W  WACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKAAAAAAAAAAAA6L4C
   -> kind W, base CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U, muxId "7"
```

The largest id is 18446744073709551615 (2^64 - 1). Only `G` and `C` addresses can be
muxed (`muxAddress` on an `M` address fails with `Only G or C addresses can be
multiplexed`).

Where Accrual meets a muxed address:

- **`sync --account` and `accounts:` keys:** an M or W address is reduced to its
  base account; the id is discarded. Horizon is used for G and M, RPC for C and W.
- **Payment records:** `from`/`to` always hold the base address. Ids are kept in
  `fromMuxId` and `toMuxId`. Horizon supplies `from_muxed_id`/`to_muxed_id`; RPC
  events supply a `to_muxed_id` in the CAP-0067 map form.
- **Rules:** `match.muxId` compares with the mux id of the **counterparty** (the
  other side). `match.counterparty` given as an M or W address means "that base
  account **and** that mux id". Given as a G or C address it matches every id.
  `$muxId` in `vendor` and `tag` templates expands to the id.
- **Books:** a transaction with a counterparty id gets the tag `muxid`.

The mux id of your own side is stored in `payments.json` but is not used by rules
and does not produce a `muxid` tag. The
[mux id guide](guides/muxed-sub-accounts.md) shows a complete example.

## Reports, totals and price conversion

`accrual report --by agent|task|vendor` reads `ledger.json` and, for every
transaction, adds up each posting whose account starts with `Expenses:`. The row
key is the transaction's tag of that name, or `(none)` if it has none. Per row it
shows the count of distinct transactions (`TXS`), a total per commodity, and a
total in the reporting currency when a price exists for every commodity in the row.

From the example data, by vendor:

```text
VENDOR                   TXS  NATIVE TOTALS   USD
Compute Co               2    3.4000000 USDC  3.4000000
Search API (customer 7)  1    3.2500000 USDC  3.2500000
Stellar network          4    0.0000550 XLM   0.0000066
Weather API              3    1.2500000 USDC  1.2500000
```

Reading `Compute Co`: the two expense postings are 2.0 USDC (`op:1004`) and 1.4 USDC
(`op:1005`, the path payment): 20000000 + 14000000 = 34000000 stroops = 3.4. The
row counts 2 transactions. `Stellar network` is the four fees:
100 + 100 + 100 + 250 = 550 stroops = 0.0000550 XLM.

Conversion multiplies each commodity's row total by `prices.<currency>.<commodity>`
(units of the reporting currency per one unit of the commodity) and rounds half away
from zero to a whole stroop. With `XLM: "0.12"`, 550 stroops x 0.12 = 66 stroops, so
0.0000066 USD. A commodity that already equals the reporting currency converts 1:1
(with `--currency USDC`, USDC totals need no price entry; XLM still does).

Rounding happens once per commodity per row, on the total, not per transaction.
With a price of 0.1, three fees of 5 stroops total 15 stroops and convert to
`round(1.5) = 2` stroops; converting each fee alone would give `round(0.5) = 1`
three times, 3 stroops. Negative amounts round the same way away from zero
(`-5` x 0.1 = `-1`), and 4 x 0.1 = 0.4 rounds to 0.

If any commodity in a row has no price, the converted total is not shown
(`n/a (no price)` in the table, `null` in JSON), rather than a partial sum. The
reporting currency is the `reportingCurrency` key in the rules file (default
`USD`) unless `--currency` overrides it. Running the example with
`--currency EUR` prints `n/a (no price)` for every row, because the table has no
EUR prices.

Because only `Expenses:` postings are counted, a refund routed with `post:
"Expenses:API:Weather"` and `direction: in` reduces that expense (its posting is
negative); income, funding and own transfers never appear in reports.

## Dates and time zones

A transaction's date is the UTC date of the ledger close time (`2026-11-03T10:15:00Z`
is `2026-11-03`). `--from` is inclusive from 00:00:00 UTC; `--to` includes the whole
named day. A payment at 23:30 in your local month end can fall into the next UTC
month. Accountants should be told that cut-off is UTC.

## Where data lives

| Step | Reads | Writes |
|---|---|---|
| `sync` | Horizon, RPC, or `--from-file` | `<data>/payments.json` |
| `classify` | `payments.json`, rules file | `<data>/ledger.json` |
| `export` | `ledger.json` (and rules file for Beancount) | `<out>/accrual.beancount` or `<out>/accrual.csv` |
| `report` | `ledger.json`, rules file for prices | standard output |

`<data>` defaults to `.accrual`. See [Data files](reference/data.md) for every field.
