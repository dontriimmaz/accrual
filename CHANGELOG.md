# Changelog

This project follows [Semantic Versioning](https://semver.org). No version has
been released yet.

## Unreleased

### Added

- `accrual sync`: Horizon payments (payments, path payments, account creation and merge, Stellar Asset Contract balance changes) and fees for G accounts; Stellar RPC `getEvents` SAC and SEP-41 transfers for C accounts, with pagination; `--from-file` import of a payments file.
- Muxed addresses: M and W (CAP-0084) are split into the base account and the mux id, and rules can match on the mux id.
- `accrual classify`: rules file with accounts, assets, prices and match rules; balanced double-entry transactions; path payments booked through `Equity:Conversions`; network fees to `Expenses:NetworkFees`.
- `accrual export`: Beancount and CSV.
- `accrual report`: spending by agent, task or vendor, in native commodities and a reporting currency.
- Offline example (`npm run demo`) and a testnet example (`npm run testnet`).
- GitBook documentation under `docs/`: introduction, concepts with worked numbers, quick start, guides for finance teams, agent builders, library users, reviewers and contributors, walkthroughs (classic account, contract account, rules file, Beancount, mux ids), full CLI, rules, data, export, library and error reference, security and accounting scope, limitations, compatibility, FAQ, troubleshooting and a developer guide.
- `scripts/create-issues.sh`, which creates GitHub issues from `docs/wave-issues.md`.
