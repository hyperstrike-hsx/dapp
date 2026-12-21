// Read-only release check. Run against the exact static artifact to be published.
import { root as dist } from "./check-static-build.mjs";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import {
  Contract,
  JsonRpcProvider,
  getAddress,
  keccak256,
  parseEther,
  ZeroAddress,
} from "ethers";

const env = process.env;
function required(key) {
  assert(env[key]?.trim(), `Missing ${key}`);
  return env[key].trim();
}
assert.equal(
  env.VITE_DATA_MODE,
  "static",
  "Set VITE_DATA_MODE=static for paper markets",
);
for (const key of [
  "VITE_NATIVE_FACTORY_ADDRESS",
  "VITE_COLLATERAL_ADDRESS",
  "VITE_FEE_VAULT_ADDRESS",
  "VITE_STRIKE_ADDRESS",
  "VITE_STRIKE_MINTER_ADDRESS",
  "VITE_HSX_BURN_GATE_ADDRESS",
])
  assert(!env[key], `Remove ${key} for this release`);
assert(
  env.VITE_RANGE_FINISH_READ_ONLY !== "true",
  "Minting is in recovery mode",
);
const collection = getAddress(required("VITE_RANGE_FINISH_ADDRESS"));
assert.equal(
  collection,
  getAddress(required("RANGE_FINISH_ADDRESS")),
  "Web/API collection mismatch",
);
const treasury = getAddress(required("RANGE_FINISH_TREASURY"));
assert.equal(
  new Set([collection, treasury, ZeroAddress]).size,
  3,
  "Expected distinct nonzero addresses",
);
assert.equal(
  treasury,
  "0xaFD8F66359E9Ed128405D4D4BB55C3Aedad10D28",
  "Unexpected HyperStrike treasury",
);
const hash = required("RANGE_FINISH_CODE_HASH");
const root = new URL("assets/", dist);
let found = false;
for (const file of await readdir(root)) {
  if (!file.endsWith(".js")) continue;
  const js = await readFile(new URL(file, root), "utf8");
  assert(!js.includes("/v1/finishes/"), "Unexpected qualification service");
  if (
    js.toLowerCase().includes(collection.toLowerCase()) &&
    js.includes("mint(uint256) payable")
  )
    found = true;
}
assert(found, "Rebuild with the approved skin address and direct minting");
const rpc = new JsonRpcProvider(required("HYPEREVM_RPC"), 999, {
  staticNetwork: true,
  batchMaxCount: 1,
});
try {
  assert.equal(
    BigInt(await rpc.send("eth_chainId", [])),
    999n,
    "Expected chain 999",
  );
  const code = await rpc.getCode(collection);
  assert(
    code !== "0x" && keccak256(code) === hash,
    "Unreviewed or missing collection bytecode",
  );
  const c = new Contract(
    collection,
    [
      "function PRICE() view returns(uint256)",
      "function FAMILIES() view returns(uint256)",
      "function treasury() view returns(address)",
      "function familyCount(address) view returns(uint256)",
    ],
    rpc,
  );
  assert.equal(await c.PRICE(), parseEther("1"));
  assert.equal(await c.FAMILIES(), 18n);
  assert.equal(await c.familyCount(ZeroAddress), 0n);
  assert.equal(await c.treasury(), treasury);
  console.log(
    `Paper markets and collection ${collection} verified. Run the wallet smoke test before opening issuance.`,
  );
} finally {
  rpc.destroy();
}
