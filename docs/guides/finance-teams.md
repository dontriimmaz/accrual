# Finance teams and accountants

This guide is for the person who has to put agent spending into the books. You do
not need to read Stellar data yourself. You need a list of the agents' accounts,
a list of the vendors they pay, and your chart of accounts. Accrual turns the chain
history into dated, balanced entries and into totals per agent, task and vendor.

Accrual's output is a starting point for an accountant. It is not tax advice and does
not decide how any amount is treated for tax or reporting. See
[Security and accounting scope](../project/security-and-scope.md).

## What you will have at the end of the month

| You get | From | Use |
|---|---|---|
| `books/accrual.beancount` | `accrual export --format beancount` | Import into a Beancount ledger ([guide](beancount-import.md)) |
| `books/accrual.csv` | `accrual export --format csv` | Open in a spreadsheet or load into other software; one row per posting |
| A spend table | `accrual report --by vendor` (or `agent`, `task`) | Review, budget, allocate cost |
| `.accrual/payments.json`, `.accrual/ledger.json` | `sync`, `classify` | Evidence and re-runs. Archive them with the exports |

## Before the first month: gather three lists

1. **The agents' accounts.** For each agent: its Stellar address (starts with `G` for a
   classic account or `C` for a contract account), a name for it in your chart of
   accounts (`Assets:Agents:Researcher`), and the agent's name. Ask the engineering
   team; these are public addresses, not secrets. If you are ever sent a string that
   starts with `S`, it is a secret key: do not use it, and tell the sender to rotate it.
2. **The vendors.** The address of each service the agents pay, and the expense account
   each belongs to (`Expenses:API:Weather`, `Expenses:Compute`). Unknown addresses start
   in `Expenses:Uncategorized` and you resolve them from the first report.
3. **The assets.** Which asset codes and issuers are your approved currencies (for
   example the USDC you hold, with its issuer address). Anything not approved stays as a
   suffixed commodity (`USDC-QRSL`) so a look-alike never merges with the real one.

The engineering team or you can then write the [rules file](writing-rules.md). Keep it in
version control; it is the mapping your accountant signs off.

## Month-end procedure

Choose the period in UTC. Accrual dates every entry by the UTC date of the ledger close,
so the cut-off is midnight UTC, not your local midnight. Tell your accountant.

**1. Collect.**

```sh
accrual sync --account G... --account G... --from 2026-11-01 --to 2026-11-30
```

For contract (`C...`) accounts add `--rpc-url`; the RPC only holds about seven days of
events, so run it at least weekly or the early part of the month is lost
([why](contract-account-rpc.md#the-retention-window-caveat)). Re-running `sync` is safe:
records are merged by id.

**2. Classify.**

```sh
accrual classify --rules accrual.rules.yaml
```

```text
Posted 12 balanced transactions (0 uncategorized) to .accrual\ledger.json
```

If the number in brackets is not 0, look at the uncategorized entries
(`report --by vendor` lists unknown counterparties by their full address), decide the account
for each, add rules, and run `classify` again. You do not need to sync again.

**3. Review.**

```sh
accrual report --by vendor
accrual report --by agent
accrual report --by task
```

```text
VENDOR                   TXS  NATIVE TOTALS   USD
Compute Co               2    3.4000000 USDC  3.4000000
Search API (customer 7)  1    3.2500000 USDC  3.2500000
Stellar network          4    0.0000550 XLM   0.0000066
Weather API              3    1.2500000 USDC  1.2500000
```

Read the table as: number of transactions, the totals in the actual currencies, and the
converted total in your reporting currency. A row that shows `n/a (no price)` has a
currency with no rate in the rules file; add the rate your policy uses. Prices in the
rules file are one fixed rate for the whole run, not period-end or transaction-date
rates; if your policy needs dated rates, convert from the native totals yourself.

**4. Export.**

```sh
accrual export --format beancount --rules accrual.rules.yaml --out books
accrual export --format csv --out books
```

**5. Close.** Archive `.accrual/`, `books/` and the rules file together, and record the
rules file's version. A second person can reproduce the same books from `payments.json`
and the rules file, see [Reviewers and auditors](reviewers-auditors.md).

## Reading the entries

A payment of 0.5 USDC to the weather API, in the CSV (two rows, one per posting):

```text
2026-11-03,op:1002,Payment to GCATS5...I55U (task:t-101),Expenses:API:Weather,USDC,0.5000000,researcher,t-101,Weather API,<tx hash>
2026-11-03,op:1002,Payment to GCATS5...I55U (task:t-101),Assets:Agents:Researcher,USDC,-0.5000000,researcher,t-101,Weather API,<tx hash>
```

- Debit (positive) to the expense, credit (negative) from the agent's wallet.
- `transaction_id` groups the rows of one entry; `tx_hash` is the Stellar transaction.
- Network fees are separate entries to `Expenses:NetworkFees`, in XLM, with the vendor
  `Stellar network` and no task.
- **Conversions.** If an agent pays in one asset and the vendor receives another (path
  payment), the entry passes through `Equity:Conversions` so each currency balances. The
  expense is the amount received by the vendor. Accrual does not compute exchange gain or
  loss; ask your accountant how to treat the balance in `Equity:Conversions`.
- **Own transfers** between your agents' accounts are booked as transfers, not expenses.
- **Funding and refunds.** An incoming payment is posted against the account your rule
  names (for example `Equity:Funding`), or `Income:Uncategorized` if there is no rule. A
  refund routed to the same expense account as the original spend reduces it in the
  report.

## What is not in the books

- **Opening balances.** Accrual books only the payments it collected. Balances before the
  first synced payment are not known; add them in your ledger.
- **Trades and pools.** Order-book trades, liquidity pool movements, offers and claimable
  balances are not booked.
- **Fees paid by someone else** (fee-bump or sponsor) are not in the paying agent's books.
- **Contract history older than the RPC window**, unless you synced it earlier.
- **Mainnet.** The tool has been run against testnet only; test it on your accounts and
  reconcile against a block explorer before relying on it.

## Spreadsheet use

`accrual.csv` opens in any spreadsheet. A pivot with `account` as rows, `commodity` as
columns and the sum of `amount` gives a trial balance; filter `account` starting with
`Expenses:` for spend. Text that begins with `=`, `+`, `-` or `@` (possible in memos,
which anyone can set) is prefixed with an apostrophe so it is not evaluated as a formula.

## Common mistakes

- **Treating the report's converted column as a valuation.** It is units times a fixed
  rate from your rules file.
- **Month boundaries in local time.** Entries are dated in UTC.
- **Running the contract sync late.** Transfers past the retention window cannot be
  collected.
- **Leaving `Uncategorized` entries.** They are real money movements without a category;
  clear them before closing.
- **Editing the exported file.** Change the rules and re-run `classify` and `export`; the
  next export overwrites hand edits.

## Troubleshooting

| Problem | Look at |
|---|---|
| Totals differ from a block explorer | Window, network, and the [coverage table](reviewers-auditors.md#coverage-what-is-and-is-not-collected) |
| An unexpected vendor row with a long address | No rule for that counterparty |
| `n/a (no price)` | Missing entry under `prices:` for a commodity in that row |
| Error messages | [Errors](../reference/errors.md), [Troubleshooting](../project/troubleshooting.md) |
