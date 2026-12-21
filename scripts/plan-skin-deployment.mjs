// A read-only HyperEVM deployment quote. Needs public addresses only.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ContractFactory,
  JsonRpcProvider,
  ZeroAddress,
  formatEther,
  getAddress,
  getCreateAddress,
  keccak256,
} from "ethers";

const address = (name) => {
  assert(process.env[name], "Missing public address " + name);
  return getAddress(process.env[name]);
};
const from = address("RANGE_FINISH_DEPLOYER");

const treasury = address("RANGE_FINISH_TREASURY");
assert.equal(
  treasury,
  "0xaFD8F66359E9Ed128405D4D4BB55C3Aedad10D28",
  "Unexpected HyperStrike treasury",
);
const rpc = new JsonRpcProvider(
  process.env.HYPEREVM_RPC || "https://rpc.hyperliquid.xyz/evm",
  999,
  { staticNetwork: true, batchMaxCount: 1 },
);
try {
  assert.equal(
    BigInt(await rpc.send("eth_chainId", [])),
    999n,
    "Expected HyperEVM mainnet",
  );
  const artifact = JSON.parse(
    await readFile(
      new URL(
        "../contracts/out/RangeFinishes.sol/RangeFinishes.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  if (process.argv.includes("--remix")) await import("./build-remix.mjs");
  const remix = process.argv.includes("--remix")
    ? JSON.parse(
        await readFile(
          new URL("../output/skin-launch/build.json", import.meta.url),
          "utf8",
        ),
      ).contracts["RangeFinishes.sol:RangeFinishes"]
    : null;
  const factory = new ContractFactory(
    artifact.abi,
    remix ? "0x" + remix.bin : artifact.bytecode.object,
  );
  const { data } = await factory.getDeployTransaction(treasury);
  const [nonce, gas, price, balance, block] = await Promise.all([
    rpc.getTransactionCount(from, "pending"),
    rpc.estimateGas({ from, data }),
    rpc.send("eth_gasPrice", []),
    rpc.getBalance(from),
    rpc.getBlock("latest"),
  ]);

  const collection = getCreateAddress({ from, nonce });
  assert.equal(
    new Set([treasury, collection, ZeroAddress]).size,
    3,
    "Use distinct, nonzero collection and treasury addresses",
  );
  assert.equal(await rpc.getCode(collection), "0x", "Address already in use");
  const cost = gas * BigInt(price);
  console.log(
    JSON.stringify(
      {
        chain: 999,
        block: block.number,
        from,
        nonce,
        treasury,
        predictedCollection: collection,
        initCodeHash: keccak256(data),
        gasEstimate: Number(gas),
        observedBlockLimit: Number(block.gasLimit),
        estimatedGasCostHype: formatEther(cost),
        balanceHype: formatEther(balance),
        deploymentValueHype: "0",
        mintPriceHype: "1",
      },
      null,
      2,
    ),
  );
  assert(
    gas <= block.gasLimit,
    "Deployment exceeds the observed block gas limit",
  );
  assert(balance >= cost, "Deployer has insufficient HYPE for estimated gas");
  console.log("Read-only quote. Recheck the nonce and gas before signing.");
} finally {
  rpc.destroy();
}
