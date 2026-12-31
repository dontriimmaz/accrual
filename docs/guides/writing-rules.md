# Walkthrough: writing a rules file from scratch

This guide builds a rules file in five steps against the example payments
(`examples/payments.json`: eight payments, four fees, two agents). After each step it
re-runs `classify` and shows what changed, so you can see what every key does. The
output is from real runs. The finished file is `examples/accrual.rules.yaml`; the
complete key reference is [Rules file](../reference/rules.md).

Setup (any empty directory; `accrual` is `node dist/cli.js` if you did not `npm link`):

```sh
cp examples/payments.json .
accrual sync --from-file payments.json
```

The work loop is always: edit the rules file, run `accrual classify`, read the
`(N uncategorized)` count and a report, repeat. No new sync is needed.

## Step 0: an empty rules file books nothing

```sh
: > accrual.rules.yaml
accrual classify
```

```text
Posted 0 balanced transactions (0 uncategorized) to .accrual\ledger.json
```

Zero. A payment is booked only when one side is an **owned** account: an address passed
to `sync --account`, or one listed under `accounts:`. This sync used `--from-file`, so
it recorded no accounts, and the rules file lists none. (When you sync with
`--account`, those addresses are owned automatically.)

## Step 1: `accounts` - who is yours

```yaml
accounts:
  GCFIRY65OQE7DFP5KLNS2PF2LVZMUZYJX4OZIEQ36N2IQANUB5XVYOJR: { name: "Assets:Agents:Researcher", agent: researcher }
  CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U: { name: "Assets:Agents:Writer", agent: writer }
```

```text
Posted 12 balanced transactions (8 uncategorized) to .accrual\ledger.json
```

All 12 transactions now exist. `name` is the ledger account of the wallet; `agent` is the
tag that `report --by agent` groups by. Eight of the transactions have an uncategorized
side because no rule says what the counterparties are.

```text
AGENT       TXS  NATIVE TOTALS                       USD
researcher  9    0.0000550 XLM, 4.6500000 USDC-QRSL  n/a (no price)
writer      1    3.2500000 USDC-QRSL                 n/a (no price)
```

Two things to notice: the commodity is `USDC-QRSL`, the unmapped issued asset
(issuer suffix), and there is no USD total because no price is known.

## Step 2: `assets` and `prices` - names and values

```yaml
assets:
  "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL": USDC
prices:
  USD:
    XLM: "0.12"
    USDC: "1"
```

`assets` maps the exact asset string to your commodity symbol: only that asset from
that issuer becomes `USDC`. `prices` says one XLM is 0.12 USD and one USDC 1 USD. Quote
the numbers. `reportingCurrency` is not set, so reports use the default, `USD`.

```text
AGENT       TXS  NATIVE TOTALS                  USD
researcher  9    0.0000550 XLM, 4.6500000 USDC  4.6500066
writer      1    3.2500000 USDC                 3.2500000
```

Still 8 uncategorized, because step 2 changes names and values, not accounts.

## Step 3: `rules` with `counterparty`, `post` and `vendor`

```yaml
rules:
  - match: { counterparty: "GCATS5YOVB6ROX2WUNKGNQ2MP3GMXDMKSG2O4N5CLX3A6W4PZGZZI55U" }
    post: "Expenses:API:Weather"
    vendor: "Weather API"
  - match: { counterparty: "GDWUSKGGFDI4FRXK5EBTRECZSVQSSWJHHJOGH6JWG3AUMFFMQ435DIAG" }
    post: "Expenses:Compute"
    vendor: "Compute Co"
```

```text
Posted 12 balanced transactions (3 uncategorized) to .accrual\ledger.json

VENDOR                                                    TXS  NATIVE TOTALS   USD
CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST  1    3.2500000 USDC  3.2500000
Compute Co                                                2    3.4000000 USDC  3.4000000
Stellar network                                           4    0.0000550 XLM   0.0000066
Weather API                                               3    1.2500000 USDC  1.2500000
```

Eight became three. The remaining three are the search API (an unnamed contract: its
vendor is the whole address, the fallback when no rule sets a vendor) and the two
inbound funding payments. `post` names the account on the other side; `vendor` is the
label in reports and the Beancount payee. Without `vendor`, the vendor is the last
segment of `post` (`Weather`).

## Step 4: `muxId`, `direction`, `memoPrefix`, `tag` and variables

```yaml
  - match: { counterparty: "CADAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMSST", muxId: "7" }
    post: "Expenses:API:Search"
    vendor: "Search API (customer $muxId)"
  - match: { counterparty: "GDFJHLAXAUMHA4OWPOB4P7YO72AQR2HMIUYFOXLXE2DZGM633K7HZDQP", direction: in }
    post: "Equity:Funding"
    vendor: "Treasury"
  - match: { memoPrefix: "task:" }
    tag: { task: "$memoSuffix", source-memo: "$memo" }
```

```text
Posted 12 balanced transactions (0 uncategorized) to .accrual\ledger.json

TASK    TXS  NATIVE TOTALS                  USD
(none)  5    0.0000550 XLM, 0.5000000 USDC  0.5000066
t-101   2    2.5000000 USDC                 2.5000000
t-102   2    1.6500000 USDC                 1.6500000
t-201   1    3.2500000 USDC                 3.2500000
```

- `muxId: "7"` narrows the search contract rule to payments to mux id 7;
  `$muxId` in the vendor expands to `7` (the vendor became
  `Search API (customer 7)`). Payments to other ids of that contract would not match
  this rule.
- `direction: in` limits the funding rule to payments that arrive. Without it, a
  payment from the treasury and a refund to it would be treated the same way.
- A rule with only `tag` adds metadata and leaves the account choice to other rules.
  `memoPrefix: "task:"` matches memos beginning `task:`; `$memoSuffix` is the memo
  without that prefix (`t-101`) and `$memo` the whole memo.

In Beancount the transaction carries the tags as metadata, sorted by key:

```text
2026-11-11 * "Search API (customer 7)" "Payment to CADAMB...MSST (task:t-201)"
  txhash: "00000000000000000000000000000000000000000000000000000000000007d2"
  agent: "writer"
  muxid: "7"
  source-memo: "task:t-201"
  task: "t-201"
  vendor: "Search API (customer 7)"
  Expenses:API:Search  3.2500000 USDC
  Assets:Agents:Writer  -3.2500000 USDC
```

Tag keys must be lowercase, two or more characters, and not one of the reserved
`agent`, `vendor`, `muxid`, `txhash`.

## Step 5: `reportingCurrency` and the other conditions

Set the report currency when it is not USD:

```yaml
reportingCurrency: EUR
prices:
  EUR:
    XLM: "0.11"
    USDC: "0.92"
```

The prices table is keyed by reporting currency, so change both together (or pass
`--currency` for a single run).

The conditions not used above:

```yaml
  - match: { memo: "monthly subscription" }       # exact, case-sensitive memo
    post: "Expenses:Subscriptions"
  - match: { asset: native, direction: out }      # asset string or commodity (XLM works too)
    tag: { kind: "xlm-spend" }
  - match: { counterparty: "W..." }               # a W/M address means base account AND mux id
    post: "Expenses:API:Search"
```

## How rules combine: order matters

Every matching rule contributes, and for each field the first one that sets it wins.
Put the specific rules first. For a demonstration, this broad rule placed first:

```yaml
rules:
  - match: { memoPrefix: "task:" }
    post: "Expenses:Tasks"
  - match: { counterparty: "GCATS5..." }
    post: "Expenses:API:Weather"
    vendor: "Weather API"
```

books every payment with a `task:` memo to `Expenses:Tasks`, including the ones to the
weather API, while the vendor still comes from the second rule (`Weather API`),
because only the second rule sets `vendor`. Placing the first rule at the top of the
full file from step 4 moved five payments (every payment with a `task:` memo) to
`Expenses:Tasks` in a real run, and the report by vendor was unchanged. The two rules
each filled in a field the other left empty.

## Checklist before you trust the rules

1. `classify` reports `(0 uncategorized)`, or you can name every remaining one.
2. `report --by vendor` has no vendor that is a bare address unless you intend it.
3. `report --by agent` has no `(none)` row.
4. Every commodity in the report has a price, or you accept `n/a (no price)`.
5. The assets you map are the ones you verified, not look-alikes.
6. Keep the rules file in version control; it is part of the audit trail.

## Common mistakes

- **Unquoted numbers.** `muxId: 18446744073709551615` loses precision in YAML; quote
  it. Quote prices too.
- **Misspelled keys are ignored.** `memoprefix` alone is caught
  (`match must contain at least one condition`), but a typo next to a valid key (for
  example `{ counterparty: G..., memoprefx: "x" }`) just drops the extra condition.
- **Account names.** `Expenses:Network Fees` (space), `Expenses:api` (lowercase) and
  `Expenses:API_X` (underscore) are rejected. Use `Expenses:NetworkFees`-style names.
- **Matching on the wrong side.** `counterparty` is always the other party, never your
  own account. For an incoming payment it is the sender.
- **Expecting rules on own transfers.** Rules are not applied between two owned
  accounts.
- **Putting the broad rule first.** See the order section.
