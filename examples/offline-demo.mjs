// Offline demo: no network, no keys. Runs the whole pipeline on examples/payments.json.
// Usage: npm run build && npm run demo
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../dist/cli.js";

const here = dirname(fileURLToPath(import.meta.url));
const rules = join(here, "accrual.rules.yaml");
const dir = await mkdtemp(join(tmpdir(), "accrual-demo-"));
const data = join(dir, "data");
const out = join(dir, "books");
try {
  await run(["sync", "--from-file", join(here, "payments.json"), "--data", data, "--network", "testnet"]);
  await run(["classify", "--rules", rules, "--data", data]);
  await run(["export", "--format", "beancount", "--rules", rules, "--out", out, "--data", data]);
  await run(["export", "--format", "csv", "--out", out, "--data", data]);
  console.log("\n--- first lines of accrual.beancount ---");
  console.log((await readFile(join(out, "accrual.beancount"), "utf8")).split("\n").slice(0, 40).join("\n"));
  console.log("\n--- report by vendor ---");
  await run(["report", "--by", "vendor", "--rules", rules, "--data", data]);
  console.log("\n--- report by task ---");
  await run(["report", "--by", "task", "--rules", rules, "--data", data]);
} finally {
  await rm(dir, { recursive: true, force: true });
}
