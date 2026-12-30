import { Address, Asset, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { decodeTransferEvent, fetchTransferEvents, transferFilters, type RpcEvent } from "../src/sources/rpc-events.js";
import { ISSUER, c, g } from "./helpers.js";

const PASS = "Test SDF Network ; September 2015";
const b64 = (v: xdr.ScVal) => v.toXDR("base64");
const addr = (a: string) => new Address(a).toScVal();
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });

function event(over: Partial<RpcEvent> & { topics?: xdr.ScVal[]; data?: xdr.ScVal }): RpcEvent {
  const { topics, data, ...rest } = over;
  return {
    type: "contract", ledger: 100, ledgerClosedAt: "2026-11-11T11:00:00Z", contractId: c(7), id: "0000000429496729600-0000000001",
    topic: (topics ?? [xdr.ScVal.scvSymbol("transfer"), addr(c(1)), addr(g(2))]).map(b64), value: b64(data ?? i128(25_000_000n)),
    txHash: "ab".repeat(32), inSuccessfulContractCall: true, ...rest,
  };
}

describe("decodeTransferEvent", () => {
  it("decodes a SEP-41 transfer with a bare i128 amount", () => {
    expect(decodeTransferEvent(event({}), PASS)).toEqual({
      id: "ev:0000000429496729600-0000000001", source: "rpc", time: "2026-11-11T11:00:00Z", txHash: "ab".repeat(32),
      from: c(1), to: g(2), asset: c(7), amount: "25000000",
    });
  });

  it("decodes the CAP-0067 map form with a to_muxed_id and a text memo", () => {
    const withId = nativeToScVal({ amount: 5n, to_muxed_id: 42n }, { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "u64"] } });
    expect(decodeTransferEvent(event({ data: withId }), PASS)).toMatchObject({ amount: "5", toMuxId: "42" });
    const withMemo = nativeToScVal({ amount: 6n, to_muxed_id: "task:t-9" }, { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "string"] } });
    expect(decodeTransferEvent(event({ data: withMemo }), PASS)).toMatchObject({ amount: "6", memo: "task:t-9" });
  });

  it("names the asset only when the contract is the real SAC for that asset", () => {
    const usdc = new Asset("USDC", ISSUER);
    const claim = (s: string) => event({ contractId: usdc.contractId(PASS), topics: [xdr.ScVal.scvSymbol("transfer"), addr(c(1)), addr(g(2)), nativeToScVal(s)] });
    expect(decodeTransferEvent(claim(`USDC:${ISSUER}`), PASS)?.asset).toBe(`USDC:${ISSUER}`);
    // Any contract can emit a fourth topic claiming to be USDC; the contract id does not match, so it stays a contract asset.
    const fake = event({ contractId: c(9), topics: [xdr.ScVal.scvSymbol("transfer"), addr(c(1)), addr(g(2)), nativeToScVal(`USDC:${ISSUER}`)] });
    expect(decodeTransferEvent(fake, PASS)?.asset).toBe(c(9));
    const native = event({ contractId: Asset.native().contractId(PASS), topics: [xdr.ScVal.scvSymbol("transfer"), addr(c(1)), addr(g(2)), nativeToScVal("native")] });
    expect(decodeTransferEvent(native, PASS)?.asset).toBe("native");
  });

  it("ignores events that are not well-formed successful transfers", () => {
    expect(decodeTransferEvent(event({ topics: [xdr.ScVal.scvSymbol("mint"), addr(g(2))] }), PASS)).toBeUndefined();
    expect(decodeTransferEvent(event({ topics: [xdr.ScVal.scvSymbol("transfer"), addr(c(1))] }), PASS)).toBeUndefined();
    expect(decodeTransferEvent(event({ inSuccessfulContractCall: false }), PASS)).toBeUndefined();
    expect(decodeTransferEvent(event({ type: "diagnostic" }), PASS)).toBeUndefined();
    expect(decodeTransferEvent(event({ data: nativeToScVal("x") }), PASS)).toBeUndefined();
    expect(decodeTransferEvent(event({ data: i128(-1n) }), PASS)).toBeUndefined();
  });
});

describe("fetchTransferEvents", () => {
  const reply = (result: unknown) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), { status: 200 });

  it("sends topic filters for sender and receiver and pages with a cursor until the latest ledger", async () => {
    const bodies: { method: string; params: Record<string, unknown> }[] = [];
    const pages = [
      { events: [event({ id: "0000000429496729600-0000000001" })], cursor: "0000000429496729600-0000000001", latestLedger: 500 },
      { events: [], cursor: "0000000858993459200-0000000001", latestLedger: 500 }, // empty page: not the end yet
      { events: [event({ id: "0000002147483648000-0000000001", ledger: 500 })], cursor: "0000002147483648000-0000000001", latestLedger: 500 },
    ];
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(init?.body as string));
      return reply(pages.shift());
    };
    const out = await fetchTransferEvents({ rpcUrl: "https://rpc.test", account: c(1), networkPassphrase: PASS, startLedger: 90, pageLimit: 2, fetchImpl });
    expect(out.map((p) => p.id)).toEqual(["ev:0000000429496729600-0000000001", "ev:0000002147483648000-0000000001"]);
    expect(bodies).toHaveLength(3);
    expect(bodies[0].params).toMatchObject({ startLedger: 90, filters: transferFilters(c(1)), pagination: { limit: 2 } });
    expect(bodies[0].params).not.toHaveProperty("pagination.cursor");
    // After the first page only the cursor is sent: startLedger and a cursor are mutually exclusive in the RPC API.
    expect(bodies[1].params).not.toHaveProperty("startLedger");
    expect((bodies[1].params.pagination as { cursor: string }).cursor).toBe("0000000429496729600-0000000001");
  });

  it("filters by close time and end ledger after fetching", async () => {
    const result = {
      events: [
        event({ id: "a", ledgerClosedAt: "2026-10-31T23:59:59Z" }),
        event({ id: "b", ledgerClosedAt: "2026-11-05T00:00:00Z", ledger: 120 }),
        event({ id: "c", ledgerClosedAt: "2026-11-05T00:00:01Z", ledger: 200 }),
      ],
      cursor: "0000000858993459200-0000000001",
      latestLedger: 300,
    };
    const out = await fetchTransferEvents({
      rpcUrl: "https://rpc.test", account: c(1), networkPassphrase: PASS, startLedger: 1, endLedger: 150, from: new Date("2026-11-01T00:00:00Z"),
      fetchImpl: async () => reply(result),
    });
    expect(out.map((p) => p.id)).toEqual(["ev:b"]);
  });

  it("reports RPC errors and rejects classic accounts", async () => {
    const failing = async () => new Response(JSON.stringify({ error: { code: -32602, message: "startLedger must be within range" } }), { status: 200 });
    await expect(fetchTransferEvents({ rpcUrl: "https://rpc.test", account: c(1), networkPassphrase: PASS, startLedger: 1, fetchImpl: failing })).rejects.toThrow(/startLedger must be within range/);
    await expect(fetchTransferEvents({ rpcUrl: "https://rpc.test", account: g(1), networkPassphrase: PASS, startLedger: 1 })).rejects.toThrow(/contract accounts/);
  });
});
