# Security and accounting scope

This page states what Accrual does with your data and network, what the books it
produces do and do not establish, and what you remain responsible for. To report a
vulnerability see [Security](security.md).

## Security model

### Read-only, no keys

- Accrual reads public Stellar data. It never signs, builds or submits a transaction, and
  no command, flag, environment variable or library function accepts a secret key. The
  address parser rejects secret keys (`S...`) as invalid addresses.
- Give it public addresses (`G`, `C`, `M`, `W`) only. If a secret key is pasted into a
  rules file or command line by mistake, treat it as exposed and rotate it.
- The only environment variables are `ACCRUAL_NETWORK`, `ACCRUAL_HORIZON_URL` and
  `ACCRUAL_RPC_URL`. They contain a network name and URLs. If your RPC provider puts an
  API key in the URL, that URL is a credential: keep it out of repositories and shell
  history, and note that Accrual prints Horizon request URLs in some HTTP error messages
  (`GET <url> failed: ...`).
- The testnet example (`npm run testnet`) generates two throwaway keypairs in memory,
  funds them with Friendbot and discards them when it exits. The keys are never written
  to disk or printed.

### Network access

- Accrual contacts only the Horizon and Stellar RPC servers you name (or the default
  public Horizon host for the chosen network), and nothing else: no telemetry, no update
  check, no price feed. (The testnet example additionally calls Friendbot to fund its throwaway accounts.) It does not send your rules file or results anywhere.
- The Horizon and RPC operators can see which accounts you query. Use your own server if
  that matters.
- Before reading data from a server, `sync` checks that its network passphrase matches
  `--network`, so a mainnet server is never booked as testnet data by mistake.
- All requests are reads. Retrying on 429 and 502, 503, 504 therefore has no side effect.

### Untrusted on-chain text

Memos, asset codes and contract-provided strings are chosen by other people:

- **Spreadsheets.** In the CSV export, any text cell starting with `=`, `+`, `-`, `@`, a
  tab or a carriage return is prefixed with an apostrophe so it is not run as a formula.
- **Beancount.** Text is quoted; quotes and backslashes are escaped; line breaks become
  spaces, so a memo cannot end a string or start a directive. Metadata keys are
  restricted to lowercase letters, digits, `_` and `-`.
- **Look-alike assets.** Anyone can issue an asset with any code. Issued assets keep an
  issuer suffix unless you map them, so a counterfeit `USDC` is not added to the real
  one or priced as it. RPC events can name any asset in their fourth topic; the claim is
  accepted only if the contract id equals the id derived from that asset on the network.
- **Imports.** `--from-file` records are validated (types, addresses, amounts, times)
  before they reach the store.
- **Data files.** `payments.json` and `ledger.json` are read as JSON data. They are not
  executed.

### Dependencies

Two runtime dependencies: `@stellar/stellar-sdk` 17.5.0 and `yaml` 2.9.1. The strkey
codec for G, C, M and W addresses is implemented in the repository and is tested against
the SDK's own validators.

### What Accrual cannot protect

- The files in `.accrual/` and `books/` list your accounts' complete payment history.
  Protect them like financial records.
- A wrong rules file produces wrong books. The rules file is a control: review and version
  it.
- Input from a malicious or compromised Horizon or RPC server can be false. Use servers you
  trust, and cross-check totals against a second source for material amounts.

## Accounting scope

**Accrual is a bookkeeping tool, not an accountant.** Its output is a starting point for
an accountant and is not tax, legal or financial advice.

### What the books establish

- Each collected on-chain transfer or fee involving an owned account is recorded once,
  with the Stellar transaction hash, UTC date, amount in exact integer stroops, asset and
  counterparty.
- Each entry balances per commodity.
- Attribution to account, vendor, agent and task follows your rules and memos.

### What they do not establish

- **Completeness of the activity.** Offers, trades, liquidity pool operations, claimable
  balances, fees paid by others and non-transfer contract events are not booked, and
  contract history older than the RPC retention window is not collected unless synced
  earlier. See [Limitations](limitations.md).
- **Ownership and authorisation.** That an address belongs to you is stated by you in the
  rules file or on the command line.
- **Valuation.** Prices come from a fixed table you supply. Accrual does not look up
  market prices, does not use the price at the time of a transaction, and does not value
  balances.
- **Gains, losses, cost basis, tax lots.** None are computed. A path payment records the
  spent and received amounts and passes through `Equity:Conversions`; how to account for
  that is your accountant's decision.
- **Tax categories.** Account names are labels you choose.
- **Reconciliation to bank or exchange records.** No external statement is imported.
- **Cut-offs in your time zone.** Dates are UTC.
- **Mainnet behaviour.** The tool has not been run against mainnet.

### Responsibilities that stay with you

1. Review the rules file and the uncategorized entries before relying on the books.
2. Add opening balances and any off-chain entries in your ledger.
3. Reconcile totals to an independent source before closing a period.
4. Decide treatment of conversions, funding, refunds and fees with a qualified accountant.
5. Keep the evidence: `payments.json`, the rules file and the exports for each period.
