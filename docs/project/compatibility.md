# Compatibility

Exact versions come from `package.json` (Accrual 0.1.0) and from the runs used to
write these docs.

## Runtime

| Component | Requirement | Tested with |
|---|---|---|
| Node.js | `>=22.12` (`engines` in `package.json`) | 24.15.0 locally; 24 in CI |
| npm | any that ships with those Node.js versions | 11.12.1 |
| Module format | ES modules (`"type": "module"`); TypeScript target ES2023, `NodeNext` resolution | |
| Operating systems | Any that run Node.js | Windows 11 (docs runs); `ubuntu-latest` (CI) |
| `@stellar/stellar-sdk` | exactly `17.5.0` | 17.5.0 |
| `yaml` | exactly `2.9.1` | 2.9.1 |

Both runtime dependencies are pinned to exact versions. Accrual itself decodes G, C, M and
W strkeys, so address handling does not depend on the SDK's support for newer prefixes;
the SDK supplies XDR and Stellar Asset Contract id derivation.

## Development tools

| Tool | Version |
|---|---|
| TypeScript | 6.0.3 |
| Vitest | 5.1.2 |
| ESLint | 10.16.0 |
| typescript-eslint | 8.74.0 |
| @eslint/js | 10.0.1 |
| @types/node | 26.6.11 |

## Stellar

| Item | Support |
|---|---|
| Horizon REST | The `/` root document (`network_passphrase`), `/accounts/{id}/payments` (with `join=transactions`, `include_failed=false`), `/accounts/{id}/transactions` (with `include_failed=true`) and `/operations/{id}/effects` |
| Stellar RPC JSON-RPC | `getEvents`, `getHealth` (needs `latestLedger` and `oldestLedger`), `getNetwork` (needs `passphrase`) |
| Protocol | The public testnet RPC reported protocol 30 (RPC version 30.0.1) when tested. Muxed contract addresses (`W...`, CAP-0084) and CAP-0067 event data are handled |
| Address types | `G`, `C`, `M`, `W` |
| Networks | `testnet`, `mainnet`, `futurenet`, `local` (only testnet verified) |
| Token events | SEP-41 `transfer` (3 topics) and Stellar Asset Contract `transfer` (4 topics) |

## Output formats

| Format | Target |
|---|---|
| Beancount | Beancount 3 syntax (`option`, `commodity`, `open`, transactions with metadata). Not checked with `bean-check` yet |
| CSV | RFC 4180 style quoting, UTF-8, `\n` line endings, comma separated, ten fixed columns |
| JSON | `payments.json` and `ledger.json` version 1; report JSON |

## Compatibility between Accrual versions

Pre-1.0: file formats carry a `version` field (currently `1`) and older tools refuse files
with another version, but flags, formats and library functions can change between 0.x
releases. The [changelog](changelog.md) lists changes. Re-run `classify` after upgrading
rather than reusing an old `ledger.json`.
