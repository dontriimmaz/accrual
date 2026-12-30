# Security

## Reporting

Report vulnerabilities privately through GitHub's "Report a vulnerability"
button on this repository's Security tab. Do not open a public issue.

## Scope

- Accrual is read-only. It never needs a secret key, never signs and never
  submits a transaction. Do not give it one.
- It sends requests only to the Horizon and Stellar RPC URLs you pass or set in
  `ACCRUAL_HORIZON_URL` and `ACCRUAL_RPC_URL`, and to the default public
  Horizon hosts for the named networks. It does not send your rules file or
  results anywhere.
- Memos, asset codes and URLs come from the chain and can be chosen by anyone.
  CSV export neutralises leading formula characters, and Beancount output
  quotes text. Issued assets keep an issuer suffix so a look-alike asset code
  is never merged with a real one.
- The output is a starting point for an accountant, not tax advice.
