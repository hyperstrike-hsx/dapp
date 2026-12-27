// Local only. No configured key, chain endpoint or deployment is ever used.
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import {
  Contract,
  ContractFactory,
  JsonRpcProvider,
  Wallet,
  keccak256,
  parseEther,
  toQuantity,
} from "ethers";
import { finishIds } from "../packages/range-drill/index";
import { families } from "../apps/web/src/range/families";

if (process.argv.includes("--remix")) await import("./build-remix.mjs");
const work = await mkdtemp(join(tmpdir(), "hs-mint-"));
const children: ChildProcess[] = [];
const env = { PATH: process.env.PATH, HOME: process.env.HOME };
async function service(
  command: string,
  args: string[],
  pattern: RegExp,
  settings: Record<string, string> = {},
) {
  const child = spawn(command, args, {
    env: { ...env, ...settings },
    stdio: ["ignore", "pipe", "inherit"],
  });
  children.push(child);
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error(command + " startup timeout")),
      15000,
    );
    let output = "";
    child.on("error", reject);
    child.once("exit", () => {
      clearTimeout(timer);
      reject(Error(command + " exited before startup"));
    });
    child.stdout.on("data", (chunk) => {
      output = (output + chunk).slice(-4096);
      const port = pattern.exec(output)?.[1];
      if (port) {
        clearTimeout(timer);
        resolve("http://127.0.0.1:" + port);
      }
    });
  });
}
const price = parseEther("1");
let rpc: JsonRpcProvider | undefined;
try {
  const local = await service(
    "anvil",
    [
      "--host",
      "127.0.0.1",
      "--port",
      "0",
      "--accounts",
      "0",
      "--chain-id",
      "999",
      "--hardfork",
      "cancun",
      "--gas-limit",
      "3000000",
    ],
    /Listening on 127\.0\.0\.1:(\d+)/,
  );
  rpc = new JsonRpcProvider(local, 999, {
    staticNetwork: true,
    cacheTimeout: -1,
  });
  rpc.pollingInterval = 100;
  assert.match(await rpc.send("web3_clientVersion", []), /anvil/i);
  assert.equal(BigInt(await rpc.send("eth_chainId", [])), 999n);
  const deployer = Wallet.createRandom(rpc),
    player = Wallet.createRandom(rpc);
  const treasury = "0xaFD8F66359E9Ed128405D4D4BB55C3Aedad10D28";
  for (const w of [deployer, player])
    await rpc.send("anvil_setBalance", [w.address, toQuantity(10n * price)]);
  const artifact = JSON.parse(
    await readFile(
      "contracts/out/RangeFinishes.sol/RangeFinishes.json",
      "utf8",
    ),
  );
  const remix = process.argv.includes("--remix")
    ? JSON.parse(await readFile("output/skin-launch/build.json", "utf8"))
        .contracts["RangeFinishes.sol:RangeFinishes"]
    : null;
  const deployed = await new ContractFactory(
    artifact.abi,
    remix ? "0x" + remix.bin : artifact.bytecode.object,
    deployer,
  ).deploy(treasury);
  const creation = await deployed.deploymentTransaction()!.wait();
  assert.equal(creation?.status, 1);
  const address = await deployed.getAddress();
  const collection = new Contract(address, artifact.abi, player);
  const settings = {
    RANGE_FINISH_ADDRESS: address,
    RANGE_FINISH_TREASURY: treasury,
    RANGE_FINISH_CODE_HASH: keccak256(await rpc.getCode(address)),
    RANGE_FINISH_DEPLOYER: deployer.address,
    HYPEREVM_RPC: local,
  };
  const dist = join(work, "dist");
  const web = {
    VITE_DATA_MODE: "static",
    VITE_RANGE_FINISH_ADDRESS: address,
    VITE_RANGE_FINISH_READ_ONLY: "false",
  };
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@hyperstrike/web",
      "exec",
      "vite",
      "build",
      "--outDir",
      dist,
      "--logLevel",
      "error",
    ],
    { env: { ...env, ...web }, stdio: "inherit" },
  );
  execFileSync(process.execPath, ["scripts/check-skin-release.mjs"], {
    env: {
      ...env,
      ...web,
      ...settings,
      HS_SKIN_REHEARSAL_DIST: pathToFileURL(dist + "/").href,
    },
    stdio: "inherit",
  });
  for (const [i, id] of finishIds.entries()) {
    const raw = await collection.uri(i + 1);
    const meta = JSON.parse(
      Buffer.from(raw.split(",")[1], "base64").toString(),
    );
    assert.equal(
      meta.name.toLowerCase(),
      ("HyperStrike / " + families[id][0]).toLowerCase(),
    );
    assert.match(meta.image, /^data:image\/svg\+xml;base64,/);
  }
  const family = finishIds.length;
  const args = [family, { value: price }];
  await collection.mint.staticCall(...args);
  const before = await rpc.getBalance(treasury);
  const receipt = await (await collection.mint(...args)).wait();
  assert.equal(receipt.status, 1);
  const topics = collection.interface.encodeFilterTopics("FamilyMinted", [
    player.address,
    family,
  ]);
  assert.equal(
    receipt.logs.filter(
      (log: any) =>
        log.address === address && topics.every((t, i) => log.topics[i] === t),
    ).length,
    1,
  );
  assert.equal((await rpc.getBalance(treasury)) - before, price);

  await assert.rejects(collection.mint.staticCall(...args));

  const restored = new Contract(address, artifact.abi, rpc);
  const balances = await restored.balanceOfBatch(
    finishIds.map(() => player.address),
    finishIds.map((_, i) => i + 1),
  );
  assert.deepEqual(
    [...balances],
    finishIds.map((_, i) => (i + 1 === family ? 1n : 0n)),
  );
  assert.equal(await restored.familyCount(player.address), 1n);
  console.log(
    `Local rehearsal passed. All ${finishIds.length} IDs checked, direct mint, simulated 1 HYPE payment, event, duplicate rejection and wallet restore. Gas used`,
    { deployment: String(creation!.gasUsed), mint: String(receipt.gasUsed) },
  );
} finally {
  rpc?.destroy();
  for (const child of children)
    if (child.exitCode === null && !child.killed) child.kill();
  await rm(work, { recursive: true, force: true });
}
