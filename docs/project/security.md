# Security

## Reporting

Report vulnerabilities privately through GitHub's "Report a vulnerability" button on this
repository's Security tab. Do not open a public issue. Include the version
(`accrual --version`), what you did, and what you expected.

## Scope

- Accrual is read-only. It never needs a secret key, never signs and never submits a
  transaction. Do not give it one.
- It sends requests only to the Horizon and Stellar RPC URLs you pass or set in
  `ACCRUAL_HORIZON_URL` and `ACCRUAL_RPC_URL`, and to the default public Horizon hosts for
  the named networks. It does not send your rules file or results anywhere.
- Memos, asset codes and URLs come from the chain and can be chosen by anyone. CSV export
  neutralises leading formula characters, and Beancount output quotes text. Issued assets
  keep an issuer suffix so a look-alike asset code is never merged with a real one.
- The output is a starting point for an accountant, not tax advice.

The full model, including what the books do and do not establish, is on
[Security and accounting scope](security-and-scope.md).

## In scope for reports

- Anything that makes Accrual write to a network, or accept or print a secret.
- Output injection: text from the chain that escapes quoting in the Beancount or CSV
  export.
- Unsafe parsing of a data, import or rules file.
- Wrong books from a response shape the code claims to support (amounts, direction,
  asset naming, de-duplication).

## Handling secrets in contributions

Never commit keys, seed phrases, `.env` files or real account data. `.env.example` lists
variable names only. The testnet example keeps its throwaway keys in memory.
