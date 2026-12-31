# Glossary

**Account (ledger account).** A name in your chart of accounts, such as
`Assets:Agents:Researcher` or `Expenses:API:Weather`. It starts with one of
`Assets`, `Liabilities`, `Equity`, `Income`, `Expenses`, followed by `:` and
capitalised words. Not the same thing as a Stellar account.

**Accrual data directory.** The folder (default `.accrual`) that holds
`payments.json` and `ledger.json`. One directory holds one network.

**Agent.** The name you give an owned account with `accounts.<address>.agent`.
It becomes the `agent` tag on every transaction of that account.

**Asset string.** How Accrual writes an asset: `native`, `CODE:ISSUER` (for
example `USDC:GD6R...`), or a `C...` contract id for a token that is not a classic
asset.

**Base address.** The `G...` or `C...` address underneath a muxed `M...` or `W...`
address.

**Beancount.** A plain-text double-entry accounting format and toolset. Accrual
writes Beancount 3 syntax. See [Importing into Beancount](guides/beancount-import.md).

**CAP-0067.** The Stellar protocol change that made classic operations emit
token events and defined an optional map form of transfer event data
(`amount` and `to_muxed_id`).

**CAP-0084.** The Protocol 30 change that added muxed contract addresses with the
`W` prefix.

**Classify.** The step that applies the rules file to `payments.json` and writes
balanced transactions to `ledger.json`.

**Commodity.** The unit of a posting: `XLM`, `USDC`, `USDC-QRSL`. See
[Commodity names](concepts.md#commodity-names-and-look-alike-assets).

**Counterparty.** The other side of a payment, from the point of view of the owned
account. For an outgoing payment it is the receiver; for an incoming one the sender.

**Debit and credit.** In Accrual a positive posting amount is a debit and a negative
one a credit. A transaction's postings sum to zero per commodity.

**Equity:Conversions.** The clearing account that balances the two commodities of
a path payment.

**Fee.** The network fee a transaction charged, in XLM, booked to
`Expenses:NetworkFees` against the paying account.

**Friendbot.** The testnet service that funds new accounts. Its payment shows up as
an incoming `create_account` transfer.

**Horizon.** Stellar's REST API for classic account history. Accrual reads
payments and transactions from it for `G` and `M` accounts.

**Mux id.** The 64-bit decimal number carried by an `M...` or `W...` address, kept
as a string in data files.

**Muxed address.** An address that wraps a base address and a mux id. `M...` wraps
`G...`; `W...` wraps `C...`.

**Owned account.** An address you passed to `sync --account` or listed under
`accounts:` in the rules file. Payments are only booked when at least one side is
owned.

**Path payment.** A payment that converts one asset into another on the way. It has
a sent asset and amount and a received asset and amount.

**Posting.** One line of a transaction: account, signed amount, commodity.

**Reporting currency.** The commodity reports convert into, set by
`reportingCurrency` (default `USD`) or `--currency`.

**Retention window.** How far back Stellar RPC serves events. It is a number of
ledgers set by the RPC operator (120,960 ledgers, about seven days at five-second
ledgers, on the public testnet RPC when tested).

**RPC (Stellar RPC).** The JSON-RPC service for Soroban data. Accrual calls
`getEvents`, `getHealth` and `getNetwork`.

**SAC (Stellar Asset Contract).** The built-in token contract that exposes a classic
asset through the SEP-41 token interface.

**SEP-41.** The token interface for Soroban contracts. Its `transfer` event is what
Accrual reads for contract accounts.

**Stroop.** One ten-millionth of a unit. All amounts are integer stroops internally.

**Store.** The contents of `payments.json`: network, accounts, payments and fees.

**Tag.** A key and value attached to a transaction (`agent`, `task`, `vendor`,
`muxid`, and your own). Tags appear as Beancount metadata and drive the reports.

**Transaction (ledger).** A dated set of balanced postings with a narration, an
optional payee and tags. Not the same as a Stellar transaction; the Stellar
transaction hash is kept as `txHash`.

**Uncategorized.** `Expenses:Uncategorized` and `Income:Uncategorized`: where
payments that no rule gave an account are posted.

**W address.** A muxed contract address (CAP-0084).
