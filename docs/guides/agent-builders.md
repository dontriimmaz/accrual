# Agent platform builders

Make your agents' payments easy to book:

- Put a task id in the transaction memo, for example `task:t-101`, and add the rule `match: { memoPrefix: "task:" }` with `tag: { task: "$memoSuffix" }`. Memos are limited to 28 bytes of text on classic transactions.
- Use one account per agent, or one muxed address per agent or customer (`M...` for classic, `W...` for contract accounts) and match on `muxId`.
- Keep a stable list of vendor addresses so rules stay small.

Use the library in a service instead of the CLI:

```ts
import { buildLedger, fetchHorizonPayments, parseRules, emptyStore, mergeIntoStore } from "accrual";
```

See [TypeScript library](../reference/library.md).
