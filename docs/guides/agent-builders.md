# Agent platform builders

This guide is for engineers who run agents that pay for APIs, data or compute on
Stellar and want the cost per agent, per task and per vendor. Accrual reads what is
already on the chain; the part you control is how your agents label their payments so
that the books can attribute them.

## What can be attributed, and how

| Question | Source of the answer | What you must do |
|---|---|---|
| Which agent paid | The paying account | One Stellar account per agent, listed under `accounts:` with an `agent` name |
| Which vendor | The receiving account | List vendor addresses in `rules:` (or accept the address as the vendor) |
| Which task | The transaction memo | Put `task:<id>` in the memo of the payment |
| Which sub-account at the vendor | The mux id of the destination | Pay `M...` or `W...` addresses; match with `muxId` |
| What it cost | The amount, plus the network fee | Nothing; fees are booked automatically |

Accrual cannot learn a task from anywhere else. In particular, the request URL of an x402
or MPP call is not on the chain, and receipt import is not built yet (an open task in
[Wave issues](../wave-issues.md)). If a payment has no memo, its task is `(none)` in the
report.

## Label payments with a task memo

Stellar text memos hold up to 28 bytes, so keep ids short: `task:t-101`. When your agent
builds the payment transaction, add the memo to it. The example data uses exactly this
convention, and one rule turns it into a tag:

```yaml
rules:
  - match: { memoPrefix: "task:" }
    tag: { task: "$memoSuffix" }
```

`$memoSuffix` is the memo without the `task:` prefix, so the memo `task:t-101` becomes the
tag `task: t-101`. Memos are chosen by whoever builds the transaction. For payments your
agents send, that is you; for payments you receive, a memo is an unverified claim by the
sender, so do not use incoming memos for allocation without checking them.

What the real testnet runs showed with this convention (two payments with `task:` memos
and one without):

```text
TASK      TXS  NATIVE TOTALS  USD
(none)    4    1.0000300 XLM  0.1200036
report-1  1    5.0000000 XLM  0.6000000
report-2  1    2.5000000 XLM  0.3000000
```

The `(none)` row holds the payment without a memo and the three network fees. Fees carry
the agent but never a task, so a task's cost in Accrual is its payments, not its share of
fees; if you allocate fees to tasks, do it from the `Stellar network` rows yourself.

## Which payments are visible

- **Classic accounts (`G`)** are read from Horizon. Besides ordinary payments and path
  payments, **Stellar Asset Contract balance changes on `invoke_host_function`
  operations** are collected, which is how contract-driven token payments (x402, MPP, any
  SAC `transfer`) made by a classic account appear. You do not need RPC for these.
- **Contract accounts (`C`)** are read from RPC `getEvents` transfer events, within the
  RPC's retention window. Include the memo with the CAP-0067 `to_muxed_id` string form
  where your contract emits it: a string or bytes value there is stored as the memo.
- Transfers of tokens that are not Stellar Asset Contracts, made by a classic account, are
  not collected, because RPC is queried only for `C` and `W` accounts.

## Set up for a platform

1. **Account per agent.** Give each agent its own account (or its own mux id on a shared
   account). Accrual attributes by account.
2. **A rules file per environment.** Keep `accrual.rules.yaml` in the repository that
   deploys the agents, so new agents and new vendors are added in the same change.
3. **Names.** Use stable agent names; they are the group key of `report --by agent`.
4. **Scheduled sync.** Run daily or weekly, and always for contract accounts (the RPC
   forgets events after its window):

   ```sh
   accrual sync --account G... --account C... --rpc-url "$ACCRUAL_RPC_URL"
   accrual classify
   accrual report --by task --json > reports/tasks.json
   accrual export --format csv --out books
   ```

   `sync` is idempotent and accumulates in `.accrual/payments.json`, so keep that
   directory between runs (cache it in CI, or keep it on disk).
5. **A budget alert** is a script over the JSON report:

   ```sh
   accrual report --by agent --json | jq -r '.[] | select(.converted != null) | "\(.key) \(.converted)"'
   ```

   `converted` is a decimal string, or `null` when a price is missing.

## Per-task and per-customer attribution with mux ids

If your vendors give you sub-accounts as mux ids (an `M...` or `W...` destination), match
on the id instead of, or as well as, the memo. See
[Per-customer sub-accounts with mux ids](muxed-sub-accounts.md). Remember that only the
counterparty's id can be matched.

## Testing your setup without a network

Write a `payments.json` by hand (the format is in [Data files](../reference/data.md)) and
run `accrual sync --from-file`. That is how the demo works, and it lets you check
rules before real money flows. For a live check on testnet, `npm run testnet` creates two
throwaway accounts with Friendbot, pays between them with task memos and runs the whole
pipeline; it prints transaction hashes and never writes or prints the keys.

```text
paid 5 XLM (task:demo-1) in tx 2cc70d2e9ad9905c88922d46d0a04952a24cad66573712668ee9af69bb98b43f
paid 2.5 XLM (task:demo-2) in tx 7146143e4f7291a205189c37b2b4bfea28216e23750f6f4a46e812d7318d5795
GDRX...MOMZOMZW: 3 transfers, 2 fees from Horizon
Posted 5 balanced transactions (1 uncategorized) to <tmp>\data\ledger.json
```

(The `uncategorized` one is Friendbot's funding.)

## Common mistakes

- **One shared account for all agents.** Reports by agent then show one agent. Use
  separate accounts or mux ids.
- **Memos longer than the limit** or without a stable prefix. A memo that does not start
  with `task:` is not a task.
- **Never listing the agent in `accounts:`.** Its entries use a generated wallet account
  name and no `agent` tag.
- **Syncing contract accounts rarely.** Events older than the RPC window are gone.
- **Mapping every asset called USDC.** Map only the issuer you pay with; others stay
  distinct commodities on purpose.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Payments missing from the books | The account was not synced, the transfer was outside the date or ledger range, or it is an unsupported operation (offers, pools) |
| Task is `(none)` for a paid task | No memo, or a memo without the `task:` prefix |
| Duplicate-looking entries for G and C | Different transfers; true duplicates between sources are removed by `classify` |
| `n/a (no price)` | Add a price for the commodity |

See also [Troubleshooting](../project/troubleshooting.md) and [Errors](../reference/errors.md).
