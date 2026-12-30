import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { muxAddress } from "../src/strkey.js";

/** Deterministic test accounts: no secrets, just public addresses derived from fixed seeds. */
export const g = (n: number): string => Keypair.fromRawEd25519Seed(Buffer.alloc(32, n)).publicKey();
export const c = (n: number): string => StrKey.encodeContract(Buffer.alloc(32, n));
export const m = (n: number, id: string): string => muxAddress(g(n), id);
export const w = (n: number, id: string): string => muxAddress(c(n), id);

export const AGENT = g(1);
export const WEATHER = g(2);
export const COMPUTE = g(3);
export const ISSUER = g(9);
export const USDC = `USDC:${ISSUER}`;
