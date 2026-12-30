// Testnet demo. Generates two throwaway keypairs in memory, funds them with Friendbot, makes two real testnet
// payments (one with a memo that Accrual turns into a task tag), then syncs them back through Horizon.
// The keys are never written to disk and never printed. Testnet only.
// Usage: npm run build && npm run testnet
import { Asset, Horizon, Keypair, Memo, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../dist/cli.js";

const HORIZON = process.env.ACCRUAL_HORIZON_URL || "https://horizon-testnet.stellar.org";
const FRIENDBOT = "https://friendbot.stellar.org";

const agent = Keypair.random();
const vendor = Keypair.random();
for (const kp of [agent, vendor]) {
  const res = await fetch(`${FRIENDBOT}?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`Friendbot failed for ${kp.publicKey()}: ${res.status}`);
}

const server = new Horizon.Server(HORIZON);
for (const [amount, memo] of [["5", "task:demo-1"], ["2.5", "task:demo-2"]]) {
  const account = await server.loadAccount(agent.publicKey());
  const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: vendor.publicKey(), asset: Asset.native(), amount }))
    .addMemo(Memo.text(memo))
    .setTimeout(60)
    .build();
  tx.sign(agent);
  const result = await server.submitTransaction(tx);
  console.log(`paid ${amount} XLM (${memo}) in tx ${result.hash}`);
}

const dir = await mkdtemp(join(tmpdir(), "accrual-testnet-"));
const rules = join(dir, "rules.yaml");
await writeFile(
  rules,
  `accounts:\n  ${agent.publicKey()}: { name: "Assets:Agents:Demo", agent: demo }\nrules:\n  - match: { counterparty: "${vendor.publicKey()}" }\n    post: "Expenses:API:Demo"\n    vendor: "Demo Vendor"\n  - match: { memoPrefix: "task:" }\n    tag: { task: "$memoSuffix" }\n`,
);
const data = join(dir, "data");
try {
  await run(["sync", "--account", agent.publicKey(), "--network", "testnet", "--data", data]);
  await run(["classify", "--rules", rules, "--data", data]);
  await run(["report", "--by", "task", "--rules", rules, "--data", data]);
  await run(["export", "--format", "beancount", "--rules", rules, "--out", join(dir, "books"), "--data", data]);
} finally {
  await rm(dir, { recursive: true, force: true });
}
