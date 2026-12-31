# Rules file

The rules file is a YAML document that tells `classify` which addresses you own,
what your assets are called, what they are worth, and how to name each
counterparty. The default name is `accrual.rules.yaml`; use `--rules` to choose
another. A complete working example is `examples/accrual.rules.yaml`. To build one
step by step, read [Writing a rules file](../guides/writing-rules.md).

All top-level keys are optional, and an empty file is valid. The file is
checked as a whole: the first problem stops `classify` with a message that names
the path of the bad value, for example `rules[2].post: "Food:Lunch" is not a valid
account name ...`. (Rule errors exit with code 1.)

**Unknown keys are ignored without a warning**, both at the top level and inside
`match`. A misspelled top-level key such as `rulez:` is accepted and does nothing,
and `rules` that never match leave everything in `Uncategorized`. A misspelled key
that is the only condition in a `match` is caught (`match must contain at least one
condition`).

## Top-level keys

| Key | Type | Default | Meaning |
|---|---|---|---|
| `reportingCurrency` | commodity symbol | `USD` | Currency for report totals and the Beancount `operating_currency` option |
| `accounts` | mapping | `{}` | Addresses you own |
| `assets` | mapping | `{}` | Asset string to commodity symbol |
| `prices` | mapping | `{}` | Conversion rates for reports |
| `rules` | list | `[]` | Ordered match rules |

### Value types used below

- **Commodity symbol:** 2 to 24 characters, starts with a capital letter, ends with a
  capital letter or digit, in between `A-Z`, `0-9`, `'`, `.`, `_`, `-`. `USD`, `USDC`,
  `USDC-QRSL` and `XLM.X` are valid; `usd`, `X` and anything longer than 24
  characters are not.
- **Ledger account name:** starts with `Assets`, `Liabilities`, `Equity`, `Income` or
  `Expenses`, then one or more `:Segment` parts. A segment starts with a capital letter
  or a digit and continues with letters, digits and `-`. Valid: `Expenses:API:Weather`,
  `Expenses:2026-Q4`. Invalid: `Expenses` (no segment), `Expenses:api` (lowercase),
  `Expenses:API_X` (underscore), `Expenses:Network Fees` (space), `Food:Lunch`. These
  are Beancount's rules, so the same names work in the Beancount export.
- **Address:** a valid `G`, `C`, `M` or `W` strkey. A bad checksum or prefix is
  rejected (`invalid address "..." (Invalid strkey: checksum mismatch)`). A secret key
  (`S...`) is not an address and is rejected.
- **String:** YAML strings and numbers are accepted and read as text. Quote anything
  that looks like a number when exactness matters (see mux ids below).

## reportingCurrency

```yaml
reportingCurrency: USD
```

Must be a commodity symbol. `report --currency X` overrides it for one run.

## accounts

```yaml
accounts:
  GCFIRY65OQE7DFP5KLNS2PF2LVZMUZYJX4OZIEQ36N2IQANUB5XVYOJR:
    name: "Assets:Agents:Researcher"
    agent: researcher
  CACQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQKBIFAUCQLC2U: { name: "Assets:Agents:Writer", agent: writer }
```

| Key | Type | Required | Meaning |
|---|---|---|---|
| (the mapping key) | address | yes | A `G`, `C`, `M` or `W` address. `M` and `W` are reduced to the base account and the id is dropped |
| `name` | ledger account name | yes | The account used for the wallet side of every payment of this address |
| `agent` | string | no | Tagged as `agent` on every transaction on this side. Reports by agent group on it |

These addresses count as **owned**, in addition to the accounts passed to `sync`.
A payment between two owned addresses is a transfer between own accounts. An owned
address with no entry here is booked to a generated account
`Assets:Wallet:<first 4>-<last 6 characters of the address>`, for example
`Assets:Wallet:CAYP-HXH2JA`, with no agent tag.

## assets

```yaml
assets:
  "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL": USDC
```

The key is an asset string: `native`, `CODE:ISSUER` or a `C...` contract id. The
value is the commodity symbol used in postings, exports and `prices`. Unmapped
issued assets become `CODE-<last 4 of issuer>`, and unmapped contract tokens
`TOKEN-<last 6>` (see [Commodity names](../concepts.md#commodity-names-and-look-alike-assets)).
The key `native` may also be mapped to rename `XLM`. Map only assets you have
verified come from the issuer you expect.

## prices

```yaml
prices:
  USD:
    XLM: "0.12"
    USDC: "1"
```

`prices.<reporting currency>.<commodity>` is the number of units of the currency
that one unit of the commodity is worth. Up to seven decimal places; more is an error
(`prices: Amount "0.123456789" has more than 7 decimal places`). Quote the values,
because a YAML number such as `1e-7` is read as the text `1e-7` and rejected.
Prices are used only by `report`. They are not dated: one price applies to the whole
ledger, so a table of fixed rates is the appropriate level of precision for a
demonstration but not for period-end valuation.

## rules

```yaml
rules:
  - match: { counterparty: "GCATS5YOVB6ROX2WUNKGNQ2MP3GMXDMKSG2O4N5CLX3A6W4PZGZZI55U" }
    post: "Expenses:API:Weather"
    vendor: "Weather API"
  - match: { memoPrefix: "task:" }
    tag: { task: "$memoSuffix" }
```

A list of rules. Each is a mapping with `match` and at least one of `post`,
`vendor`, `tag` (otherwise: `rules[i] needs at least one of post, vendor or tag`).

### match

At least one condition is required. When several are given, all must hold.

| Key | Type | Matches |
|---|---|---|
| `counterparty` | address | The other side of the payment (the receiver of an outgoing payment, the sender of an incoming one), compared as a base address. If given as `M` or `W`, the id is also required to match (it sets `muxId`) |
| `muxId` | string of digits | The mux id of the counterparty, as a decimal string |
| `memo` | string | The memo, exactly (case sensitive) |
| `memoPrefix` | string | Memos that start with the string. A payment with no memo is compared as the empty string |
| `asset` | string | The asset string (`native`, `CODE:ISSUER`, `C...`) or the commodity symbol (`XLM`, `USDC`) |
| `direction` | `in` or `out` | `out` when an owned account sends, `in` when it receives |

Notes:

- `counterparty` given as a plain `G` or `C` address matches every mux id of that
  account. Add `muxId`, or use an `M`/`W` address, to narrow it.
- Quote mux ids: an unquoted `muxId: 18446744073709551615` is read by YAML as a
  floating point number and becomes `18446744073709552000`.
- `memoPrefix: ""` matches every payment.
- Rules are not applied to payments between two owned accounts.

### Effects: post, vendor, tag

| Key | Type | Effect |
|---|---|---|
| `post` | ledger account name | The other side's account. For an outgoing payment the debit account (usually `Expenses:...`); for an incoming payment the credit account (`Income:...`, `Equity:...`) |
| `vendor` | string, may use variables | The `vendor` tag and the Beancount payee. If no rule sets it: the last segment of `post` (for example `Weather`), or the full counterparty address if there is no `post` either |
| `tag` | mapping of key to string, may use variables | Extra tags on the transaction. Keys match `[a-z][a-z0-9_-]+` (at least two characters, lowercase). `agent`, `vendor`, `muxid` and `txhash` are reserved and rejected |

Variables available in `vendor` and `tag` values:

| Variable | Expands to |
|---|---|
| `$memo` | The whole memo, or empty |
| `$memoSuffix` | The memo without the matching rule's `memoPrefix` (the whole memo if the rule has no prefix or the memo does not start with it) |
| `$counterparty` | The counterparty's base address |
| `$muxId` | The counterparty's mux id, or empty |

Any other `$word` is left as written. `$memoSuffix` is matched before `$memo`.

### How rules combine

Rules are tried from top to bottom and **all** matching rules contribute. For each
field the first matching rule that sets it wins:

- `post`: the first matching rule that has one.
- `vendor`: the first matching rule that has one.
- each `tag` key: the first matching rule that sets that key.

So a broad rule can add a task tag after a specific rule chose the account, as in
the example above (two rules both apply to a memo `task:t-101` payment to the
weather API). Put specific rules before general ones. A later rule never overrides
an earlier one for the same field.

Generated tags, added after the rules: `agent` (from `accounts`), `vendor` (as above),
`muxid` (when the counterparty has an id).

## Complete reference example

```yaml
reportingCurrency: USD

accounts:
  GCFIRY65OQE7DFP5KLNS2PF2LVZMUZYJX4OZIEQ36N2IQANUB5XVYOJR: { name: "Assets:Agents:Researcher", agent: researcher }

assets:
  "USDC:GD6ROJBYLKQMOW3E7N4M2YBPUHMZD7PL65VRHRMO24BOVSBV5H3BQRSL": USDC

prices:
  USD:
    XLM: "0.12"
    USDC: "1"

rules:
  - match: { counterparty: "GCATS5YOVB6ROX2WUNKGNQ2MP3GMXDMKSG2O4N5CLX3A6W4PZGZZI55U" }
    post: "Expenses:API:Weather"
    vendor: "Weather API"
  - match: { direction: in, asset: USDC }
    post: "Equity:Funding"
  - match: { memoPrefix: "task:" }
    tag: { task: "$memoSuffix" }
```

## Errors

Every rules file message, with its cause and fix, is in [Errors](errors.md#rules-file).
