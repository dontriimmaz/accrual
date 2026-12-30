/**
 * Minimal SEP-0023 strkey codec: G (account), C (contract), M (muxed account) and W (muxed contract, CAP-0084).
 * Implemented locally so that address handling does not depend on SDK support for new prefixes.
 */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export type AddressKind = "G" | "C" | "M" | "W";

const VERSION: Record<AddressKind, number> = {
  G: 6 << 3,
  C: 2 << 3,
  M: 12 << 3,
  // CAP-0084 muxed contract address: the base32 prefix 'W' is index 22, so the version byte is 22 << 3.
  W: 22 << 3,
};

function crc16(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text: string): Uint8Array {
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of text) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid strkey character "${ch}"`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
      value &= (1 << bits) - 1;
    }
  }
  if (value !== 0) throw new Error("Invalid strkey: non-canonical trailing bits");
  return Uint8Array.from(bytes);
}

export function encodeStrkey(kind: AddressKind, payload: Uint8Array): string {
  const data = new Uint8Array(1 + payload.length);
  data[0] = VERSION[kind];
  data.set(payload, 1);
  const crc = crc16(data);
  const full = new Uint8Array(data.length + 2);
  full.set(data);
  full[data.length] = crc & 0xff;
  full[data.length + 1] = crc >> 8;
  return base32Encode(full);
}

export function decodeStrkey(text: string): { kind: AddressKind; payload: Uint8Array } {
  const raw = base32Decode(text);
  if (raw.length < 3) throw new Error("Invalid strkey: too short");
  const data = raw.subarray(0, raw.length - 2);
  const crc = raw[raw.length - 2] | (raw[raw.length - 1] << 8);
  if (crc16(data) !== crc) throw new Error("Invalid strkey: checksum mismatch");
  const kind = (Object.keys(VERSION) as AddressKind[]).find((k) => VERSION[k] === data[0]);
  if (!kind) throw new Error(`Invalid strkey: unknown version byte ${data[0]}`);
  const payload = data.subarray(1);
  const expected = kind === "G" || kind === "C" ? 32 : 40;
  if (payload.length !== expected) throw new Error(`Invalid ${kind} strkey: payload must be ${expected} bytes`);
  return { kind, payload };
}

export interface ParsedAddress {
  kind: AddressKind;
  /** The underlying G... or C... address. */
  base: string;
  /** Decimal multiplexing id for M and W addresses. */
  muxId?: string;
}

/** Parse any address and split muxed forms into the base account plus the mux id. */
export function parseAddress(text: string): ParsedAddress {
  const { kind, payload } = decodeStrkey(text);
  if (kind === "G" || kind === "C") return { kind, base: text };
  const key = payload.subarray(0, 32);
  let id = 0n;
  for (const byte of payload.subarray(32)) id = (id << 8n) | BigInt(byte);
  return { kind, base: encodeStrkey(kind === "M" ? "G" : "C", key), muxId: id.toString() };
}

export function isAddress(text: string): boolean {
  try {
    parseAddress(text);
    return true;
  } catch {
    return false;
  }
}

/** Build a muxed address (M or W) from a base address and a decimal id. */
export function muxAddress(base: string, muxId: string): string {
  const { kind, payload } = decodeStrkey(base);
  if (kind !== "G" && kind !== "C") throw new Error("Only G or C addresses can be multiplexed");
  const out = new Uint8Array(40);
  out.set(payload);
  let id = BigInt(muxId);
  for (let i = 39; i >= 32; i--) {
    out[i] = Number(id & 0xffn);
    id >>= 8n;
  }
  return encodeStrkey(kind === "G" ? "M" : "W", out);
}
