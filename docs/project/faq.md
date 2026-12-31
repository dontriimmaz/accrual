# FAQ

## General

**What is Accrual?**
A command line tool and TypeScript library that reads the payment history of Stellar
accounts and produces double-entry books (Beancount, CSV) and spending reports per
agent, task and vendor. See the [Introduction](../README.md).

**Does it need my secret key?**
No. It only reads public data and has no code path that accepts a secret key. See
[Security and accounting scope](security-and-scope.md).

**Is the output tax-ready?**
No. It is a starting point for an accountant. It does not give tax advice, value assets,
or compute gains and losses.

**Is it a hosted service?**
No. You run it yourself; it contacts only the Horizon and RPC servers you choose.

**Which networks work?**
`testnet`, `mainnet`, `futurenet` and `local` are accepted. Only testnet has been run
against live servers. See [Limitations](limitations.md).

**Is it published to npm?**
Not yet. Build it from the repository; see the [Quick start](../quickstart.md) and
[Using the library](../guides/integrators.md).

**What license?** Apache-2.0.

## Collecting data

**Why are my contract account's old transfers missing?**
Stellar RPC keeps about seven days of events. Anything older cannot be read through RPC.
Sync contract accounts regularly and keep `payments.json`.
[Details](../guides/contract-account-rpc.md#the-retention-window-caveat).

**Why does a contract sync take so long?**
Each `getEvents` response covers a bounded span of ledgers and Accrual follows the cursor
to the end without printing progress. Use `--start-ledger` and `--end-ledger`.

**Can I sync a classic and a contract account together?**
Yes, pass both `--account` values and `--rpc-url`. Transfers seen by both sources are
de-duplicated at classify time.

**Does `sync` delete anything?**
No. It merges by id and never removes records. To start over, delete the data directory.

**Can I use two networks?**
Yes, with two `--data` directories. One directory holds one network.

**I have a file of payments from another system. Can I use it?**
Yes, if you convert it to the [payments.json format](../reference/data.md) and run
`sync --from-file`.

## Classification

**Why is everything uncategorized?**
No rule matches. Check that the counterparty address in `match` is the other side of the
payment and is a base address, and read [Writing a rules file](../guides/writing-rules.md).

**Why did classify post 0 transactions?**
No owned account. With `--from-file`, list your addresses under `accounts:`.

**Can I use my own chart of accounts?**
Yes. Account names must start with `Assets`, `Liabilities`, `Equity`, `Income` or
`Expenses` and use `:Capitalised-Words` segments, with no spaces or underscores.

**Why is the same USDC shown under two names?**
Different issuers. Unmapped issued assets are named `CODE-<last 4 of issuer>`. Map the one
you trust with `assets:`.

**How do I attribute payments to tasks?**
Put `task:<id>` in the memo and use `memoPrefix: "task:"` with `tag: { task: "$memoSuffix" }`.

**Can rules match the amount?**
No. Conditions are counterparty, mux id, memo, memo prefix, asset and direction.

**Which rule wins if two match?**
For each field (`post`, `vendor`, each tag) the first matching rule that sets it.

## Output

**Which accounting software can import the output?**
Beancount directly; any spreadsheet or tool that reads CSV. Ledger-cli and QuickBooks/Xero
exports are not built yet.

**Why does a path payment have four postings?**
Two commodities cannot balance against each other, so both legs pass through
`Equity:Conversions`. See [Concepts](../concepts.md#path-payments-and-equityconversions).

**Why are fees not in my task report?**
Fees have the agent and the vendor `Stellar network` but no task, so they appear under
`(none)` in a report by task.

**Can I change the fee account name?**
Not today; it is `Expenses:NetworkFees`. A contributor could add a rules key.

**Why is the date different from my local date?**
Dates are UTC.

**Can the report show a currency other than USD?**
Yes: `reportingCurrency: EUR` with a `prices.EUR` table, or `--currency EUR`.

## Contributing and project

**How do I contribute?**
[Contributors](../guides/contributors.md) and [Contributing](contributing.md).

**Where are open tasks?**
[Wave issues](../wave-issues.md).

**Who maintains it?**
[dontriimmaz](https://github.com/dontriimmaz) on GitHub.
