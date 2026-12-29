import { execFileSync } from "node:child_process";
import { mkdir, writeFile, unlink } from "node:fs/promises";

import {
  ROOT,
  loadGenesis,
  genesisFreezeProblem,
  workflowName,
  CRE_FORWARDER,
  HSX_POOL,
  HSX,
  WHYPE,
  HYPE_PERP_INDEX,
  NATIVE_USDC,
} from "./native-preflight.mjs";

const keyless = process.argv.includes("--keyless");
const genesis = await loadGenesis(
  ROOT +
    (keyless ? "/config/index-keyless.json" : "/config/index-genesis.json"),
);
const frozen = keyless
  ? await loadGenesis(ROOT + "/config/index-genesis.json")
  : genesis;
const issue = genesisFreezeProblem(frozen.generatedAt);
if (issue) throw Error(issue);
if (keyless) {
  const { basketRoot, loadGenesis: readBaskets } = await import(
    "../services/api/src/oracle-engine.ts"
  );
  const candidate = await readBaskets(genesis.path);
  if (
    candidate.generatedAt <= frozen.generatedAt ||
    candidate.generatedAt > Date.now() / 1000 ||
    candidate.methodologyHash !== frozen.methodologyHash ||
    candidate.baskets.some(
      (b) =>
        basketRoot(b) !== b.compositionRoot ||
        b.constituents.some((c) =>
          ["csfloat", "marketcsgo", "dmarket", "waxpeer"].some(
            (id) => !c.venueBaseE8[id],
          ),
        ),
    )
  )
    throw Error("Invalid linked staging baskets");
}
const out = ROOT + (keyless ? "/output/remix-keyless/" : "/output/remix/");
await mkdir(out, { recursive: true });
const contracts = ["Autonomous"];
const entry = "RemixEntry" + process.pid + ".sol";
const cwd = ROOT + "/contracts";
await writeFile(
  cwd + "/" + entry,
  "// SPDX-License-Identifier: MIT\npragma solidity 0.8.26;\n" +
    contracts
      .map((c) => "native/" + c)
      .map((c) => 'import "./src/' + c + '.sol";')
      .join("\n") +
    "\ninterface PoolSetup { function slot0() external view returns(uint160,int24,uint16,uint16,uint16,uint8,bool); function increaseObservationCardinalityNext(uint16) external; }\n",
  { flag: "wx" },
);
try {
  const flattened = execFileSync(
    "forge",
    [
      "flatten",
      entry,
      "--remappings",
      "@openzeppelin/contracts/=" +
        ROOT +
        "/node_modules/@openzeppelin/contracts/",
    ],
    { cwd, encoding: "utf8", maxBuffer: 4000000 },
  );
  await writeFile(
    out + "HyperStrike.sol",
    flattened
      .replaceAll(entry, "HyperStrike.sol")
      .replaceAll(ROOT, "")
      .replaceAll("// //node_modules", "// node_modules"),
  );
} finally {
  await unlink(cwd + "/" + entry);
}
await writeFile(
  out + "inputs.txt",
  [
    ...(keyless
      ? [
          "STAGING ONLY - linked keyless baskets. Do not mix with production config.",
        ]
      : []),
    "Basket time UTC " + new Date(genesis.generatedAt * 1000).toISOString(),
    "HyperStrikeOracle final three inputs (one field per line)",
    JSON.stringify(genesis.versionIds),
    JSON.stringify(genesis.compositionRoots),
    genesis.methodologyHash,
    "CRE forwarder",
    CRE_FORWARDER,
    "CRE name bytes10 for hs-index-oracle",
    workflowName("hs-index-oracle"),
    "Native USDC",
    NATIVE_USDC,
    "Embedded constants for verification only: pool, HSX, WHYPE, perp, scale",
    HSX_POOL,
    HSX,
    WHYPE,
    HYPE_PERP_INDEX,
    10000,
    "Use only HyperStrikeOracle, HyperStrikeToken and HyperStrikeMarkets for the autonomous release.",
  ].join("\n") + "\n",
);
