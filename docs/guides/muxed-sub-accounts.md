# Per-customer sub-accounts with mux ids

From Protocol 30, payments can go to `W...` muxed contract addresses
([CAP-0084](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0084.md)). A `W` address is a contract address plus a 64-bit id. Accrual
splits it into the base `C...` account and the id, and a rule can match on the id.

`examples/accrual.rules.yaml` has this rule:

```yaml
- match: { counterparty: "C...SEARCH", muxId: "7" }
  post: "Expenses:API:Search"
  vendor: "Search API (customer 7)"
```

In the example data the writer agent pays the search contract with mux id 7. The
resulting transaction carries the tag `muxid: "7"` in Beancount and the report
shows the vendor `Search API (customer 7)`. A second rule with `muxId: "8"` would
give customer 8 its own account.
