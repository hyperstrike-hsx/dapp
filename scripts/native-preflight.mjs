import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isAbsolute, resolve } from "node:path";
import {
  Contract,
  ZeroAddress,
  JsonRpcProvider,
  getAddress,
  hexlify,
  keccak256,
  id,
  toUtf8Bytes,
} from "ethers";
// TypeScript source: the scripts that load this module run under tsx (see package.json).
import { INDEX_BASE_AT } from "../packages/market-types/src/indicative.ts";
export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const HSX = "0xab5dbc5a6070d066697d8e55471877ea4343ece3";
export const WHYPE = "0x5555555555555555555555555555555555555555";
export const HSX_POOL = "0xa92ab5ed3041025b844233b109216c6c3c0bc63c";
export const NATIVE_USDC = "0xb88339CB7199b77E23DB6E890353E22632Ba630f";
export const HYPE_PERP_INDEX = 159; // HyperCore oracle precompile: raw * 1e4 = USD E8
export const ORACLE_PX_PRECOMPILE = "0x0000000000000000000000000000000000000807";
export const TICKERS = [
  "HS-CS50",
  "HS-KNIFE20",
  "HS-GLOVE10",
  "HS-BLUE20",
  "HS-CASE20",
];
const bytes32 = (v) =>
  typeof v === "string" && /^0x[0-9a-fA-F]{64}$/.test(v) && !/^0x0+$/.test(v);

/** Committee-approved genesis baskets, in the canonical on-chain order. */
export async function loadGenesis(file = process.env.HS_GENESIS_CONFIG) {
  const path = file
    ? isAbsolute(file)
      ? file
      : resolve(process.cwd(), file)
    : resolve(ROOT, "config/index-genesis.json");
  let config;
  try {
    config = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw Error(`Genesis index configuration unreadable (${path}): ${error.message}`);
  }
  if (!bytes32(config.methodologyHash))
    throw Error("Genesis methodologyHash must be a nonzero bytes32");
  if (!Array.isArray(config.baskets) || config.baskets.length !== 5)
    throw Error("Genesis must define exactly the five canonical baskets");
  const ordered = TICKERS.map((ticker) => {
    const matches = config.baskets.filter((b) => b.ticker === ticker);
    if (matches.length !== 1) throw Error(`Genesis basket missing/duplicated: ${ticker}`);
    const b = matches[0];
    if (b.indexId !== undefined && String(b.indexId).toLowerCase() !== id(ticker))
      throw Error(`Genesis indexId mismatch: ${ticker}`);
    if (!bytes32(b.versionId) || !bytes32(b.compositionRoot))
      throw Error(`Genesis version/composition root invalid: ${ticker}`);
    return b;
  });
  return {
    path,
    generatedAt: config.generatedAt,
    methodologyHash: config.methodologyHash,
    versionIds: ordered.map((b) => b.versionId),
    compositionRoots: ordered.map((b) => b.compositionRoot),
  };
}

/** The official base day, YYYY-MM-DD (UTC). */
export const BASE_DAY = new Date(INDEX_BASE_AT * 1000).toISOString().slice(0, 10);
/**
 * Why baskets built at `generatedAt` must not go on chain, or null when they may. Deployment writes
 * their composition roots into IndexRegistry for good, so only the freeze taken on the base day
 * qualifies: an earlier build is a preview and would become the on-chain base.
 */
export function genesisFreezeProblem(generatedAt, now = Date.now() / 1000) {
  if (!Number.isSafeInteger(generatedAt))
    return "Genesis baskets have no generatedAt, so a preview cannot be told from the official freeze";
  const built = new Date(generatedAt * 1000).toISOString();
  if (generatedAt > now) return `Genesis baskets claim to be built in the future (${built})`;
  if (generatedAt < INDEX_BASE_AT)
    return `Genesis baskets are a preview built ${built}. The official ones are frozen on ${BASE_DAY} UTC with pnpm genesis:build; deploying earlier would make the preview the on-chain base for good`;
  if (generatedAt >= INDEX_BASE_AT + 86_400)
    return `Genesis baskets were built ${built}, after the base day (${BASE_DAY} UTC). A missed base day needs a new INDEX_BASE_AT, not a late freeze`;
  return null;
}

/** Chainlink KeystoneForwarder on HyperEVM mainnet (CRE forwarder directory, read 2026-12-11). */
export const CRE_FORWARDER = "0x9eF6468C5f37b976E57d52054c693269479A784d";
/** A workflow name as the forwarder reports it: the first ten hex characters of its sha256, as ASCII. */
export const workflowName = (name) =>
  hexlify(
    toUtf8Bytes(createHash("sha256").update(name).digest("hex").slice(0, 10)),
  );

/**
 * Fail-closed launch checks. `rehearse` (local fork only) skips nothing except the human review-report
 * attestations, which a rehearsal cannot and must not satisfy.
 */
export async function preflight({ rehearse = false, provider: supplied } = {}) {
  const required = [
    "HS_RPC_URL",
    "HS_ADMIN_MULTISIG",
    "HS_TREASURY",
    "HS_COLLATERAL_ADDRESS",
    ...(rehearse ? [] : ["HS_REVIEW_REPORT", "HS_CRE_WORKFLOW_OWNER"]),
  ];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length)
    throw Error(`Missing launch configuration: ${missing.join(", ")}`);
  const provider = supplied ?? new JsonRpcProvider(process.env.HS_RPC_URL);
  try {
    if ((await provider.getNetwork()).chainId !== 999n)
      throw Error("Expected HyperEVM chain 999");
    const genesis = await loadGenesis();
    const addresses = Object.fromEntries(
      [
        "HS_ADMIN_MULTISIG",
        "HS_TREASURY",
        "HS_COLLATERAL_ADDRESS",
        ...(process.env.RANGE_FINISH_ADDRESS ? ["RANGE_FINISH_ADDRESS"] : []),
        ...(process.env.HS_CONFIG_TIMELOCK ? ["HS_CONFIG_TIMELOCK"] : []),
      ].map((k) => [k, getAddress(process.env[k])]),
    );
    for (const [name, address] of Object.entries({
      ...addresses,
      HSX,
      HSX_POOL,
      WHYPE,
    })) {
      if ((await provider.getCode(address)) === "0x")
        throw Error(`${name}: no deployed code`);
    }
    const collection = addresses.RANGE_FINISH_ADDRESS;
    if (process.env.VITE_RANGE_FINISH_ADDRESS &&
        getAddress(process.env.VITE_RANGE_FINISH_ADDRESS) !== collection)
      throw Error("Web finish collection differs from native fee configuration");
    if (collection) {
      const finishes = new Contract(collection, [
        "function FAMILIES() view returns(uint256)",
        "function familyCount(address) view returns(uint256)",
      ], provider);
      if (![22n, 24n].includes(await finishes.FAMILIES()) || (await finishes.familyCount(ZeroAddress)) !== 0n)
        throw Error("Invalid range finish collection");
    }
    // Unset timelock: the deployment creates ConfigTimelock (48h, multisig proposer/executor, no admin).
    if (addresses.HS_CONFIG_TIMELOCK) {
      const timelock = new Contract(
        addresses.HS_CONFIG_TIMELOCK,
        ["function getMinDelay() view returns(uint256)"],
        provider,
      );
      if ((await timelock.getMinDelay()) < 172800n)
        throw Error("Configuration timelock must be at least 48 hours");
    }
    const tokenAbi = [
      "function decimals() view returns(uint8)",
      "function totalSupply() view returns(uint256)",
    ];
    const hsx = new Contract(HSX, tokenAbi, provider),
      collateral = new Contract(
        addresses.HS_COLLATERAL_ADDRESS,
        tokenAbi,
        provider,
      );
    const hsxDecimals = Number(await hsx.decimals()),
      collateralDecimals = Number(await collateral.decimals());
    if (hsxDecimals !== 18 || collateralDecimals > 18)
      throw Error("Unsupported decimals");
    const hsxSupply = String(await hsx.totalSupply());
    const pool = new Contract(
      HSX_POOL,
      [
        "function token0() view returns(address)",
        "function token1() view returns(address)",
        "function observe(uint32[]) view returns(int56[],uint160[])",
      ],
      provider,
    );
    if (
      (await pool.token0()).toLowerCase() !== WHYPE ||
      (await pool.token1()).toLowerCase() !== HSX
    )
      throw Error("HSX pool token order changed"); // the CRE workflow's HSX price assumes this order
    await pool.observe([1800, 0]); // 30-minute TWAP must be readable now
    // Index observations and the HSX reference arrive through Chainlink CRE: the Keystone forwarder
    // verifies the DON's signatures, and IndexOracle and HsxCreReference accept only the workflow
    // owned by this address under this name. No operator key signs a protocol value.
    const cre = {
      forwarder: getAddress(process.env.HS_CRE_FORWARDER ?? CRE_FORWARDER),
      owner: process.env.HS_CRE_WORKFLOW_OWNER
        ? getAddress(process.env.HS_CRE_WORKFLOW_OWNER)
        : null,
      name: workflowName(process.env.HS_CRE_WORKFLOW_NAME ?? "hs-index-oracle"),
    };
    if (!rehearse) {
      if ((await provider.getCode(cre.forwarder)) === "0x")
        throw Error("HS_CRE_FORWARDER is not a deployed contract");
      if (
        [addresses.HS_TREASURY, addresses.HS_ADMIN_MULTISIG].includes(cre.owner)
      )
        throw Error("CRE workflow owner overlaps another protocol identity");
    }
    let review = null;
    if (!rehearse) {
      review = JSON.parse(await readFile(process.env.HS_REVIEW_REPORT, "utf8"));
      if (
        review.hsx?.codeHash !== keccak256(await provider.getCode(HSX)) ||
        review.hsx?.burnFromReducesTotalSupply !== true ||
        review.hsx?.expectedSupply !== hsxSupply
      )
        throw Error("HSX fork-review/code hash/current-supply evidence mismatch");
      if (
        review.collateral?.address?.toLowerCase() !==
          addresses.HS_COLLATERAL_ADDRESS.toLowerCase() ||
        review.collateral?.codeHash !==
          keccak256(await provider.getCode(addresses.HS_COLLATERAL_ADDRESS)) ||
        review.collateral?.decimals !== collateralDecimals ||
        !review.collateral?.nonRebasing ||
        !review.collateral?.noTransferFee ||
        !review.collateral?.noTransferHooks
      )
        throw Error("Collateral transfer-semantics review required");
      if (collection || review.finishes) {
        if (!collection || review.finishes?.address?.toLowerCase() !== collection.toLowerCase() ||
            review.finishes?.codeHash !== keccak256(await provider.getCode(collection)))
          throw Error("Range finish collection review mismatch");
      }
      for (const gate of [
        "initialBasketsApproved",
        "twoVenuesPerConstituent",
        "historicalBackfillReviewed",
        "independentReporterHosts",
        "creWorkflowReviewed",
        "externalContractReview",
        "hsxOracleLiquidityReview",
        "monitoringConfigured",
      ])
        if (review[gate] !== true)
          throw Error(`Release gate incomplete: ${gate}`);
      if (!review.commit || !review.reportUri)
        throw Error("External review must identify commit and report");
    }
    // Last, so that before the base day every other launch input can still be checked.
    if (!rehearse) {
      const problem = genesisFreezeProblem(genesis.generatedAt);
      if (problem) throw Error(`${problem}. Every other launch check passed`);
    }
    return {
      provider,
      addresses,
      cre,
      hsxSupply,
      collateralDecimals,
      review,
      genesis,
    };
  } catch (error) {
    if (!supplied) provider.destroy();
    throw error;
  }
}
