import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { UsageError, run } from "../src/cli.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "accrual-test-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function cli(...args: string[]): Promise<string> {
  const lines: string[] = [];
  await run(args, (s) => lines.push(s));
  return lines.join("\n");
}

describe("cli end to end (offline, from examples/)", () => {
  it("sync --from-file, classify, export and report produce consistent books", async () => {
    const data = join(dir, "data");
    expect(await cli("sync", "--from-file", "examples/payments.json", "--data", data, "--network", "testnet")).toContain("Imported 8 payments and 4 fees");
    expect(await cli("classify", "--rules", "examples/accrual.rules.yaml", "--data", data)).toContain("Posted 12 balanced transactions (0 uncategorized)");
    const out = join(dir, "books");
    await cli("export", "--format", "beancount", "--rules", "examples/accrual.rules.yaml", "--out", out, "--data", data);
    await cli("export", "--format", "csv", "--out", out, "--data", data);
    expect(await readFile(join(out, "accrual.beancount"), "utf8")).toBe(await readFile("test/golden/example.beancount", "utf8"));
    expect(await readFile(join(out, "accrual.csv"), "utf8")).toBe(await readFile("test/golden/example.csv", "utf8"));
    const report = await cli("report", "--by", "vendor", "--rules", "examples/accrual.rules.yaml", "--data", data);
    expect(report).toContain("Weather API");
    expect(JSON.parse(await cli("report", "--by", "agent", "--json", "--rules", "examples/accrual.rules.yaml", "--data", data))).toHaveLength(2);
  });

  it("running sync twice does not duplicate records", async () => {
    const data = join(dir, "data");
    await cli("sync", "--from-file", "examples/payments.json", "--data", data);
    expect(await cli("sync", "--from-file", "examples/payments.json", "--data", data)).toContain("holds 8 payments and 4 fees");
  });

  it("refuses to mix networks in one data directory", async () => {
    const data = join(dir, "data");
    await cli("sync", "--from-file", "examples/payments.json", "--data", data, "--network", "testnet");
    await expect(cli("sync", "--from-file", "examples/payments.json", "--data", data, "--network", "mainnet")).rejects.toThrow(/already holds testnet/);
  });

  it("rejects bad input with usage errors", async () => {
    await expect(cli("bogus")).rejects.toThrow(UsageError);
    await expect(cli("sync")).rejects.toThrow(/at least one --account/);
    await expect(cli("sync", "--account", "GNOTREAL")).rejects.toThrow(/Invalid --account/);
    await expect(cli("sync", "--account", "GNOTREAL", "--from", "2026-13-45")).rejects.toThrow(UsageError);
    await expect(cli("classify", "--data", join(dir, "none"))).rejects.toThrow(/Run "accrual sync"/);
    await expect(cli("export", "--format", "xml", "--data", dir)).rejects.toThrow(/--format/);
    await expect(cli("export", "--format", "ledger", "--data", dir)).rejects.toThrow(/not implemented/);
    await expect(cli("report", "--by", "color", "--data", dir)).rejects.toThrow(/--by/);
    await expect(cli("sync", "--nope")).rejects.toThrow(UsageError);
  });

  it("rejects a malformed import file before it reaches the store", async () => {
    const bad = join(dir, "bad.json");
    await writeFile(bad, JSON.stringify({ payments: [{ id: "x", source: "horizon", time: "yesterday", txHash: "h", from: "x", to: "y", asset: "native", amount: "1" }] }));
    await expect(cli("sync", "--from-file", bad, "--data", join(dir, "d"))).rejects.toThrow(/Cannot import/);
  });

  it("prints help and the version", async () => {
    expect(await cli("--help")).toContain("accrual sync");
    expect(await cli("--version")).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
