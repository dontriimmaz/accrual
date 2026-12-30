import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { decodeStrkey, isAddress, muxAddress, parseAddress } from "../src/strkey.js";
import { c, g, m, w } from "./helpers.js";

describe("strkey", () => {
  it("parses G and C addresses unchanged", () => {
    expect(parseAddress(g(1))).toEqual({ kind: "G", base: g(1) });
    expect(parseAddress(c(1))).toEqual({ kind: "C", base: c(1) });
  });

  it("splits an M address into base account and mux id, agreeing with the SDK", () => {
    const address = m(1, "18446744073709551615");
    expect(address.startsWith("M")).toBe(true);
    expect(parseAddress(address)).toEqual({ kind: "M", base: g(1), muxId: "18446744073709551615" });
    expect(StrKey.isValidMed25519PublicKey(address)).toBe(true);
  });

  it("splits a W address (CAP-0084) into base contract and mux id, agreeing with the SDK", () => {
    const address = w(2, "42");
    expect(address.startsWith("W")).toBe(true);
    expect(parseAddress(address)).toEqual({ kind: "W", base: c(2), muxId: "42" });
    expect(StrKey.isValidMuxedContract(address)).toBe(true);
    const raw = StrKey.decodeMuxedContract(address);
    expect(Buffer.from(raw.subarray(0, 32))).toEqual(Buffer.alloc(32, 2));
    expect(Buffer.from(decodeStrkey(address).payload)).toEqual(Buffer.from(raw));
  });

  it("rejects a bad checksum, a wrong prefix and junk", () => {
    const bad = g(1).slice(0, -1) + (g(1).endsWith("A") ? "B" : "A");
    expect(() => parseAddress(bad)).toThrow(/checksum/);
    expect(isAddress("not-an-address")).toBe(false);
    expect(isAddress(StrKey.encodeSha256Hash(Buffer.alloc(32)))).toBe(false);
  });

  it("only multiplexes G and C addresses", () => {
    expect(() => muxAddress(m(1, "1"), "2")).toThrow(/G or C/);
  });
});
