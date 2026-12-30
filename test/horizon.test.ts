import { describe, expect, it } from "vitest";
import { fetchHorizonPayments, getHorizonPassphrase } from "../src/sources/horizon.js";
import { AGENT, ISSUER, WEATHER, g, m } from "./helpers.js";

const BASE = "https://horizon.test";
const page = (records: unknown[], next?: string) => ({ _links: next ? { next: { href: next } } : {}, _embedded: { records } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fake Horizon: path prefix -> responses, one per call. Records every requested URL. */
function fakeHorizon(routes: Record<string, unknown[]>) {
  const calls: string[] = [];
  const impl = async (url: string) => {
    calls.push(url);
    const path = new URL(url).pathname + (new URL(url).searchParams.get("cursor") ? "?cursor" : "");
    const queue = routes[path];
    if (!queue?.length) return json({ error: "unexpected" }, 404);
    return json(queue.shift());
  };
  return { impl, calls };
}

const tx = (hash: string, extra: object = {}) => ({ hash, created_at: "2026-11-03T10:15:00Z", memo: "task:t-1", memo_type: "text", fee_charged: "100", fee_account: AGENT, ...extra });
const op = (id: string, type: string, extra: object) => ({
  id, type, created_at: "2026-11-03T10:15:00Z", transaction_hash: `h${id}`, transaction_successful: true, transaction: tx(`h${id}`), ...extra,
});

describe("Horizon source", () => {
  it("reads payments, path payments, account creation, merges and SAC transfers, plus fees", async () => {
    const mergeEffects = { _embedded: { records: [{ type: "account_credited", account: AGENT, amount: "7.5000000" }] } };
    const fake = fakeHorizon({
      ["/accounts/" + AGENT + "/payments"]: [
        page([
          op("5", "invoke_host_function", {
            asset_balance_changes: [
              { type: "transfer", from: AGENT, to: WEATHER, amount: "0.2500000", asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: ISSUER },
              { type: "transfer", from: g(7), to: g(8), amount: "1.0000000", asset_type: "native" },
              { type: "mint", to: AGENT, amount: "3.0000000", asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: ISSUER },
            ],
          }),
          op("4", "account_merge", { account: g(5), into: AGENT }),
          op("3", "create_account", { funder: g(4), account: AGENT, starting_balance: "10.0000000" }),
          op("2", "path_payment_strict_receive", {
            from: AGENT, to: WEATHER, amount: "1.4000000", asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: ISSUER,
            source_amount: "12.0000000", source_asset_type: "native",
          }),
          op("1", "payment", { from: AGENT, to: WEATHER, to_muxed: m(2, "99"), to_muxed_id: "99", amount: "0.5000000", asset_type: "native" }),
        ]),
      ],
      ["/operations/4/effects"]: [mergeEffects],
      ["/accounts/" + AGENT + "/transactions"]: [
        page([tx("h2", { fee_charged: "250" }), tx("failed", { fee_charged: "100" }), tx("sponsored", { fee_account: g(6) }), tx("zero", { fee_charged: "0" })]),
      ],
    });
    const { payments, fees } = await fetchHorizonPayments({ baseUrl: BASE, account: AGENT, fetchImpl: fake.impl });

    expect(payments.map((p) => p.id)).toEqual(["op:1", "op:2", "op:3", "op:4", "op:5:0", "op:5:2"]);
    const [pay, path, create, merge, sac, mint] = payments;
    expect(pay).toMatchObject({ source: "horizon", asset: "native", amount: "5000000", toMuxId: "99", memo: "task:t-1", to: WEATHER });
    expect(path).toMatchObject({ asset: `USDC:${ISSUER}`, amount: "14000000", sentAsset: "native", sentAmount: "120000000" });
    expect(create).toMatchObject({ from: g(4), to: AGENT, asset: "native", amount: "100000000" });
    expect(merge).toMatchObject({ from: g(5), to: AGENT, amount: "75000000" });
    expect(sac).toMatchObject({ from: AGENT, to: WEATHER, amount: "2500000", asset: `USDC:${ISSUER}` });
    expect(mint).toMatchObject({ from: ISSUER, to: AGENT, amount: "30000000" });
    // Only fees the account itself paid are counted; the zero-fee and sponsored rows are skipped.
    expect(fees.map((f) => [f.txHash, f.amount])).toEqual([["failed", "100"], ["h2", "250"]]);
    expect(fake.calls.every((u) => u.startsWith(BASE))).toBe(true);
  });

  it("follows pagination newest-first and stops at the --from bound", async () => {
    const old = { ...op("1", "payment", { from: AGENT, to: WEATHER, amount: "1.0000000", asset_type: "native" }), created_at: "2026-10-01T00:00:00Z" };
    const recent = op("2", "payment", { from: AGENT, to: WEATHER, amount: "2.0000000", asset_type: "native" });
    const next = `${BASE}/accounts/${AGENT}/payments?cursor=abc`;
    const fake = fakeHorizon({
      ["/accounts/" + AGENT + "/payments"]: [page([recent], next)],
      ["/accounts/" + AGENT + "/payments?cursor"]: [page([old], `${BASE}/never`)],
      ["/accounts/" + AGENT + "/transactions"]: [page([])],
    });
    const { payments } = await fetchHorizonPayments({ baseUrl: BASE, account: AGENT, from: new Date("2026-11-01T00:00:00Z"), fetchImpl: fake.impl });
    expect(payments.map((p) => p.id)).toEqual(["op:2"]);
    expect(fake.calls.some((u) => u.includes("/never"))).toBe(false);
  });

  it("applies an exclusive upper bound and rejects contract accounts", async () => {
    const fake = fakeHorizon({
      ["/accounts/" + AGENT + "/payments"]: [page([op("1", "payment", { from: AGENT, to: WEATHER, amount: "1.0000000", asset_type: "native" })])],
      ["/accounts/" + AGENT + "/transactions"]: [page([])],
    });
    const out = await fetchHorizonPayments({ baseUrl: BASE, account: AGENT, to: new Date("2026-11-03T10:15:00Z"), fetchImpl: fake.impl });
    expect(out.payments).toEqual([]);
    await expect(fetchHorizonPayments({ baseUrl: BASE, account: "C".padEnd(56, "A"), fetchImpl: fake.impl })).rejects.toThrow();
  });

  it("retries rate limits and reports the network passphrase", async () => {
    let n = 0;
    const impl = async () => (++n === 1 ? new Response("slow down", { status: 429, headers: { "retry-after": "0" } }) : json({ network_passphrase: "Test SDF Network ; September 2015" }));
    expect(await getHorizonPassphrase(BASE, impl)).toBe("Test SDF Network ; September 2015");
    expect(n).toBe(2);
  });

  it("surfaces HTTP errors with the URL", async () => {
    const impl = async () => json({}, 500);
    await expect(getHorizonPassphrase(BASE, impl as never)).rejects.toThrow(/500/);
  });
});
