# Finance teams and accountants

Goal: monthly books for the agents you run.

1. Ask the engineering team for the agent addresses (`G...` or `C...`).
2. Write a rules file: one `accounts` entry per agent, one rule per vendor. See [Rules file](../reference/rules.md).
3. Sync the month:

```sh
accrual sync --account G... --account C... --from 2026-11-01 --to 2026-11-30 \
  --network mainnet --rpc-url https://your-rpc.example
accrual classify --rules accrual.rules.yaml
```

4. Check what was left uncategorized: the `classify` output counts transactions in `Expenses:Uncategorized` and `Income:Uncategorized`. Add rules and run `classify` again.
5. Export: `accrual export --format beancount --rules accrual.rules.yaml --out books` or `--format csv` for a spreadsheet (one row per posting; debits positive).
6. Report: `accrual report --by vendor`, `--by task`, `--by agent`.

Notes:

- Contract-account history comes from Stellar RPC, which keeps a limited window of events. Sync contract accounts at least weekly.
- Prices are fixed rates from your rules file. Use the rate your accountant specifies.
- The output is a starting point for an accountant, not tax advice.
