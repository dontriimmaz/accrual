# Data files

Accrual keeps two JSON files in the data directory (`.accrual` by default). Both
are plain text, safe to read in an editor, diff and commit to a private
repository. Neither contains a secret. Amounts are strings of whole stroops
because JSON numbers cannot hold every 64-bit value exactly.

## payments.json

Written by `sync`, read by `classify`. Also the format of the `--from-file` import
(only `payments` and `fees` are read from an import; the other keys are ignored).

```json
{
  "version": 1,
  "network": "testnet",
  "accounts": ["GBLBIOPI2A5CWY5XCNE6A7RIOBQLECAO425FMPYUM3J6TBUZ5RUVLXTO"],
  "payments": [
    {
      "id": "op:28052381325336577",
      "source": "horizon",
      "time": "2026-12-31T01:35:32Z",
      "txHash": "137ff5e4a48807a1be3d34a8f996dc7754a78e09cbfcdffd1b2a94877b4a191b",
      "from": "GBLBIOPI2A5CWY5XCNE6A7RIOBQLECAO425FMPYUM3J6TBUZ5RUVLXTO",
      "to": "GA3YGZZ2AD3FMHWHQIY3KJQ4NXC54JGLOH6HVZSCSM25LGRTHTA27DCF",
      "asset": "native",
      "amount": "50000000",
      "memo": "task:report-1"
    }
  ],
  "fees": [
    {
      "txHash": "137ff5e4a48807a1be3d34a8f996dc7754a78e09cbfcdffd1b2a94877b4a191b",
      "time": "2026-12-31T01:35:32Z",
      "payer": "GBLBIOPI2A5CWY5XCNE6A7RIOBQLECAO425FMPYUM3J6TBUZ5RUVLXTO",
      "amount": "100"
    }
  ]
}
```

(The records above are an excerpt of a real testnet run from 2026-12-31.)

### Top-level fields

| Field | Type | Meaning |
|---|---|---|
| `version` | `1` | Format version. Any other value: `Unsupported store version in <dir>` |
| `network` | string | `testnet`, `mainnet`, `futurenet` or `local`. Set by the first `sync`; a later `sync` for another network is refused |
| `accounts` | list of base addresses | Accounts passed to `sync --account`, sorted, no duplicates. Empty when only `--from-file` was used |
| `payments` | list of payment records | Sorted by `time`, then `id` |
| `fees` | list of fee records | Sorted by `time`, then `txHash` |

### Payment record

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | string | yes | Unique key. `op:<Horizon operation id>` for a payment-type operation, `op:<id>:<n>` for the n-th balance change of an `invoke_host_function` operation, `ev:<RPC event id>` for an RPC event. Merging replaces a record with the same id |
| `source` | `"horizon"` or `"rpc"` | yes | Where the record came from; used for [de-duplication](../concepts.md#cross-source-de-duplication) |
| `time` | string | yes | Ledger close time, ISO 8601 UTC, `YYYY-MM-DDTHH:MM:SS` with optional fraction, ending in `Z` |
| `txHash` | string | yes | Stellar transaction hash (any string is accepted on import) |
| `from` | address | yes | Base `G` or `C` address of the sender. Muxed addresses are rejected on import |
| `to` | address | yes | Base `G` or `C` address of the receiver |
| `fromMuxId` | string | no | Decimal mux id of the sender, if any |
| `toMuxId` | string | no | Decimal mux id of the receiver, if any |
| `asset` | string | yes | `native`, `CODE:ISSUER`, or a `C...` contract id |
| `amount` | string | yes | Whole stroops delivered: digits only, no sign, no decimal point |
| `sentAsset` | string | no | Path payments: the asset the sender spent |
| `sentAmount` | string | no | Path payments: stroops the sender spent. On import it must be digits only if present |
| `memo` | string | no | The transaction memo (text memos as written; hash and id memos as Horizon renders them). From RPC events, a string or bytes `to_muxed_id` in CAP-0067 map form (bytes as base64) |

Notes on how sources fill the record:

- `create_account` is stored as a payment of `native` from the funder to the new
  account (`amount` = starting balance). `account_merge` is a payment of the merged
  balance, read from the operation's effects.
- A Stellar Asset Contract `mint` appears with the issuer as `from`; a `burn` or
  `clawback` with the issuer as `to`.
- For path payments, `amount`/`asset` is what arrived and `sentAmount`/`sentAsset`
  what was spent.
- Unknown extra fields in an imported record are kept as they are and ignored by
  the later steps.

### Fee record

| Field | Type | Meaning |
|---|---|---|
| `txHash` | string | The transaction that paid the fee |
| `time` | string | Ledger close time (same format as payments) |
| `payer` | address | Base `G` or `C` fee-paying account |
| `amount` | string | Whole stroops (always XLM) |

Fees are unique by `txHash` plus `payer`.

### Import validation

`sync --from-file` checks each record before anything is stored. The first failure
exits with code 2 and `Cannot import <file>: <reason>`:

| Reason | Cause |
|---|---|
| `"payments" must be a list` (or `"fees"`) | The key exists but is not an array |
| `payments[i].<field> must be a string` | A required string is missing or has another type (`id`, `time`, `txHash`, `from`, `to`, `asset`, `amount`; fees: `time`, `txHash`, `payer`, `amount`) |
| `... must be a base G or C address` | `from`, `to` or `payer` is an `M` or `W` address. Put the id in `fromMuxId`/`toMuxId` |
| An address error such as `Invalid strkey character "x"` | `from`, `to` or `payer` is not a valid address. The message does not include the record path |
| `payments[i].amount must be a whole number of stroops` | The amount has a sign, a decimal point or other characters |
| `payments[i].time must be an ISO-8601 UTC timestamp` | Not `YYYY-MM-DDTHH:MM:SSZ` form |
| `payments[i].source must be "horizon" or "rpc"` | Missing or another value |
| `payments[i].sentAmount must be a whole number of stroops` | Present but not digits |

## ledger.json

Written by `classify`, read by `export` and `report`. It is the books as data.

```json
{
  "version": 1,
  "transactions": [
    {
      "id": "op:1002",
      "date": "2026-11-03",
      "time": "2026-11-03T10:15:00Z",
      "narration": "Payment to GCATS5...I55U (task:t-101)",
      "payee": "Weather API",
      "txHash": "00000000000000000000000000000000000000000000000000000000000003ea",
      "tags": { "agent": "researcher", "task": "t-101", "vendor": "Weather API" },
      "postings": [
        { "account": "Expenses:API:Weather", "amount": "5000000", "commodity": "USDC" },
        { "account": "Assets:Agents:Researcher", "amount": "-5000000", "commodity": "USDC" }
      ]
    }
  ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `version` | `1` | Format version. Another value: `Unsupported ledger file version` |
| `transactions` | list | Sorted by `time`, then by `id` (so `ev:` sorts before `fee:` before `op:` at the same instant) |
| `id` | string | Payment id, or `fee:<txHash>:<last 6 characters of the payer>` for a fee |
| `date` | string | `YYYY-MM-DD`, the first 10 characters of `time`: the UTC date |
| `time` | string | Ledger close time |
| `narration` | string | `Payment to <first 6>...<last 4> (<memo>)`, `Payment from ...`, `Transfer between own accounts` or `Network fee`. The memo is appended in parentheses when there is one |
| `payee` | string, optional | The vendor tag. Absent for own transfers |
| `txHash` | string | The Stellar transaction hash |
| `tags` | mapping of string to string | `agent`, `vendor`, `muxid`, plus rule tags such as `task` |
| `postings` | list | `account`, `amount` (signed whole stroops as a string; positive is a debit), `commodity`. Two postings for a simple payment or fee, four for a path payment |

For each commodity in a transaction, the posting amounts sum to zero. This is
checked before the file is written.

## Directory layout

```text
.accrual/
  payments.json     from sync
  ledger.json       from classify
books/              from export (--out)
  accrual.beancount
  accrual.csv
```

`.accrual/` and `books/` are in the repository's `.gitignore`. If you commit them,
use a private repository: they hold your accounts' payment history.
