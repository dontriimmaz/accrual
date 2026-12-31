# Importing into Beancount

Accrual writes a self-contained Beancount 3 file. This guide shows how to check
it, how to use it next to an existing ledger, and what to query once it is in.

> **Verification status.** `bean-check` and `bean-query` are not installed in the
> environment used to write these docs, so the commands below were **not run** against
> the generated file. What is verified is the structure: the test suite checks that
> every generated transaction balances per commodity and that every account used has an
> `open` directive, and the golden file `test/golden/example.beancount` is the
> reviewed output. An open task adds `bean-check` to CI (see
> [Wave issues](../wave-issues.md)). Treat the first `bean-check` run on your data as
> part of your acceptance step.

## 1. Produce the file

```sh
accrual classify --rules accrual.rules.yaml
accrual export --format beancount --rules accrual.rules.yaml --out books
```

Passing `--rules` adds `option "operating_currency"` with your `reportingCurrency`.
The file is `books/accrual.beancount`; its structure is in
[Beancount output](../reference/exports.md#beancount).

## 2. Check it

Install Beancount in a Python environment you control (this is Beancount's own
tooling, not Accrual's):

```sh
python -m venv .venv
.venv/bin/pip install beancount     # Windows: .venv\Scripts\pip install beancount
.venv/bin/bean-check books/accrual.beancount
```

`bean-check` prints nothing and exits 0 when the file parses, every transaction
balances and every account is opened before use. Output lines are errors; the usual
causes with Accrual files are listed in the table.

| Symptom | Cause | What to do |
|---|---|---|
| Error on a commodity or account name | A name outside Beancount's grammar. Accrual validates names from your rules file and builds commodity names itself, so this should not happen | Report it with the offending name |
| Duplicate directive complaints after merging with an existing ledger | Both files declare the same commodity or open the same account | Remove the duplicate directive from the generated file or the main ledger |
| Options ignored or conflicting | `option "title"` and `option "operating_currency"` belong to the top-level file | Delete the two option lines from the generated file when you include it |
| A transaction does not balance | Not expected: Accrual checks this itself before writing | Report it as a bug with the transaction |

## 3. Use it next to an existing ledger

Keep your own ledger as the top-level file and include the generated one:

```beancount
; main.beancount
option "title" "Company books"
option "operating_currency" "USD"

include "books/accrual.beancount"
```

Practical points:

- The generated file opens each account on the date of its first transaction. If your
  main ledger already opens `Assets:Agents:Researcher` earlier, remove the duplicate
  line.
- **Opening balances are yours to add.** Accrual books only the payments it syncs. If the
  wallet held 500 USDC before your first synced payment, add a balancing entry in your
  ledger, for example against `Equity:Opening-Balances`. Accrual writes no `pad` or
  `balance` entries.
- Funding payments are booked against whatever account your rules choose (the example
  uses `Equity:Funding`). Change `post:` to the account your accountant wants, then
  re-run `classify` and `export`.
- Commodities such as `USDC` and `XLM` appear with the `1970-01-01 commodity` directive.
  Add `price` directives in your own ledger if you want Beancount to convert; Accrual
  does not write them (report prices live in the rules file and only feed
  `accrual report`).

## 4. Queries

Tags are written as metadata, so they are queryable. These BQL statements show the
shape; run them with `bean-query books/accrual.beancount "<statement>"`:

```text
SELECT account, sum(position) WHERE account ~ "^Expenses" GROUP BY account
SELECT entry_meta('vendor') AS vendor, sum(position) WHERE account ~ "^Expenses" GROUP BY vendor
SELECT entry_meta('task') AS task, sum(position) WHERE account ~ "^Expenses" GROUP BY task
```

The metadata (`agent`, `vendor`, `task`, `muxid`, `txhash`) belongs to the transaction,
so use `entry_meta` to read it. These queries were also not run here. The results should agree with `accrual report` for the native commodity totals; they will
differ only where Beancount converts and Accrual uses its own price table.

## 5. Tie the books to the chain

`txhash` metadata on every transaction is the Stellar transaction hash. To check one
entry, query Horizon for it (see
[Reviewers and auditors](reviewers-auditors.md#tracing-an-entry-to-the-chain)).

## Common mistakes

- **Importing the generated file twice** into the same ledger. Re-exporting produces the
  same entries; replace the file rather than appending.
- **Mixing networks.** Do not combine a testnet export with real books.
- **Editing the generated file by hand.** The next export overwrites it. Put adjustments
  in your own ledger, or change the rules and re-run `classify`.
- **Forgetting the UTC date.** Entries are dated by UTC close time.
