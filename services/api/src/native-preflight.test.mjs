import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Interface, id, keccak256 } from "ethers";
import { INDEX_BASE_AT } from "@hyperstrike/market-types";
import {
  BASE_DAY,
  HSX,
  ROOT,
  TICKERS,
  WHYPE,
  genesisFreezeProblem,
  loadGenesis,
  preflight,
} from "../../../scripts/native-preflight.mjs";

const day = 86_400;

describe("genesis freeze gate", () => {
  it("accepts only baskets built on the base day", () => {
    expect(genesisFreezeProblem(INDEX_BASE_AT, INDEX_BASE_AT + 900)).toBeNull();
    expect(genesisFreezeProblem(INDEX_BASE_AT + 420, INDEX_BASE_AT + 900)).toBeNull();
    expect(genesisFreezeProblem(INDEX_BASE_AT + day - 1, INDEX_BASE_AT + 40 * day)).toBeNull();
  });

  it("refuses a preview, a late freeze, a future date and a missing one", () => {
    const preview = genesisFreezeProblem(INDEX_BASE_AT - 40 * day, INDEX_BASE_AT - 1);
    expect(preview).toMatch(/preview/);
    expect(preview).toContain(BASE_DAY);
    expect(genesisFreezeProblem(INDEX_BASE_AT + day, INDEX_BASE_AT + 2 * day)).toMatch(
      /after the base day/,
    );
    expect(genesisFreezeProblem(INDEX_BASE_AT + 420, INDEX_BASE_AT + 100)).toMatch(/future/);
    expect(genesisFreezeProblem(undefined)).toMatch(/no generatedAt/);
    expect(genesisFreezeProblem(String(INDEX_BASE_AT + 420))).toMatch(/no generatedAt/);
  });

  it("reads generatedAt from the committed baskets", async () => {
    const committed = JSON.parse(
      await readFile(join(ROOT, "config/index-genesis.json"), "utf8"),
    );
    expect((await loadGenesis()).generatedAt).toBe(committed.generatedAt);
  });
});

describe("preflight", () => {
  // A chain on which every launch check other than the genesis freeze passes.
  const address = (byte) => `0x${byte.repeat(20)}`;
  const collateral = address("cc");
  const code = "0x6001";
  const tokens = new Interface([
    "function FAMILIES() view returns(uint256)",
    "function familyCount(address) view returns(uint256)",
    "function decimals() view returns(uint8)",
    "function totalSupply() view returns(uint256)",
    "function token0() view returns(address)",
    "function token1() view returns(address)",
    "function observe(uint32[]) view returns(int56[],uint160[])",
  ]);
  let familyLimit = 22n;
  const provider = {
    getNetwork: async () => ({ chainId: 999n }),
    getCode: async () => code,
    call: async ({ to, data }) => {
      const fn = tokens.getFunction(data.slice(0, 10));
      const result = {
        FAMILIES: [familyLimit],
        familyCount: [0n],
        decimals: [to.toLowerCase() === collateral ? 6 : 18],
        totalSupply: [1000n],
        token0: [WHYPE],
        token1: [HSX],
        observe: [[], []],
      }[fn.name];
      return tokens.encodeFunctionResult(fn, result);
    },
  };
  let dir;
  const genesisBuiltAt = (generatedAt) =>
    writeFile(
      join(dir, "genesis.json"),
      JSON.stringify({
        generatedAt,
        methodologyHash: id("TEST-METHODOLOGY"),
        baskets: TICKERS.map((ticker) => ({
          ticker,
          versionId: id(`TEST-VERSION:${ticker}`),
          compositionRoot: id(`TEST-COMPOSITION:${ticker}`),
        })),
      }),
    );

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "hs-preflight-"));
    const gates = [
      "initialBasketsApproved",
      "twoVenuesPerConstituent",
      "historicalBackfillReviewed",
      "independentReporterHosts",
      "creWorkflowReviewed",
      "externalContractReview",
      "hsxOracleLiquidityReview",
      "monitoringConfigured",
    ];
    await writeFile(
      join(dir, "review.json"),
      JSON.stringify({
        commit: "test",
        reportUri: "https://review.invalid/report",
        hsx: { codeHash: keccak256(code), burnFromReducesTotalSupply: true, expectedSupply: "1000" },
        collateral: {
          address: collateral,
          codeHash: keccak256(code),
          decimals: 6,
          nonRebasing: true,
          noTransferFee: true,
          noTransferHooks: true,
        },
        ...Object.fromEntries(gates.map((g) => [g, true])),
      }),
    );
    for (const [name, value] of Object.entries({
      HS_RPC_URL: "http://stub.invalid",
      HS_ADMIN_MULTISIG: address("a1"),
      HS_TREASURY: address("a2"),
      HS_COLLATERAL_ADDRESS: collateral,
      HS_CRE_WORKFLOW_OWNER: address("c1"),
      HS_REVIEW_REPORT: join(dir, "review.json"),
      HS_GENESIS_CONFIG: join(dir, "genesis.json"),
      HS_CONFIG_TIMELOCK: "",
      RANGE_FINISH_ADDRESS: "",
      VITE_RANGE_FINISH_ADDRESS: "",
    }))
      vi.stubEnv(name, value);
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("refuses preview baskets for a broadcast, after every other check", async () => {
    vi.setSystemTime((INDEX_BASE_AT - 25 * day) * 1000);
    await genesisBuiltAt(INDEX_BASE_AT - 26 * day);
    await expect(preflight({ provider })).rejects.toThrow(
      /preview built .*Every other launch check passed/,
    );
  });

  it("accepts the baskets frozen on the base day", async () => {
    vi.setSystemTime((INDEX_BASE_AT + 3600) * 1000);
    await genesisBuiltAt(INDEX_BASE_AT + 420);
    const result = await preflight({ provider });
    expect(result.genesis.generatedAt).toBe(INDEX_BASE_AT + 420);
  });

  it.each([22n, 24n])("pins the %s-family collection to the reviewed deployment and web build", async (limit) => {
    familyLimit = limit;
    vi.setSystemTime((INDEX_BASE_AT + 3600) * 1000);
    await genesisBuiltAt(INDEX_BASE_AT + 420);
    vi.stubEnv("RANGE_FINISH_ADDRESS", address("f1"));
    await expect(preflight({ provider })).rejects.toThrow(/collection review mismatch/);
    const path = join(dir, "review.json");
    const review = JSON.parse(await readFile(path, "utf8"));
    review.finishes = { address: address("f1"), codeHash: keccak256(code) };
    await writeFile(path, JSON.stringify(review));
    await expect(preflight({ provider })).resolves.toBeDefined();
    vi.stubEnv("VITE_RANGE_FINISH_ADDRESS", address("f2"));
    await expect(preflight({ provider })).rejects.toThrow(/Web finish collection/);
    vi.stubEnv("VITE_RANGE_FINISH_ADDRESS", "");
    vi.stubEnv("RANGE_FINISH_ADDRESS", "");
    await expect(preflight({ provider })).rejects.toThrow(/collection review mismatch/);
  });

  it("still lets a rehearsal run on preview baskets", async () => {
    vi.setSystemTime((INDEX_BASE_AT - 25 * day) * 1000);
    await genesisBuiltAt(INDEX_BASE_AT - 26 * day);
    await expect(preflight({ provider, rehearse: true })).resolves.toBeDefined();
  });
});
