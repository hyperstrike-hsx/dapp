import { Contract, JsonRpcProvider, type Result } from "ethers";
import {
  INDEXES,
  question,
  type MarketDefinition,
} from "@hyperstrike/market-types";
import { nativeConfig, signer, readNativeMarket } from "./nativeClient";
import type { NativeRecord } from "./NativeTicket";

const definition =
  "(uint8 template,bytes32 indexId,uint8 direction,int192 thresholdE8,uint64 creationReferenceTime,uint192 creationReferenceValueE8,uint64 tradeCloseTime,uint64 resolutionTime,bytes32 settlementPolicyId)";
const observation =
  "(bytes32 indexId,bytes32 versionId,uint64 observedAt,uint192 valueE8,uint32 confidenceBps,bytes32 constituentRoot,bytes32 sourceDataRoot,uint64 sequence)";
const actions = [
  "function count() view returns(uint256)",
  "function page(uint256,uint256) view returns((address market,address creator," +
    definition +
    " definition)[])",
  "function recent(bytes32) view returns(" + observation + "[24])",
  "function oracle() view returns(address)",
  "function strike() view returns(address)",
  "function fees() view returns(address)",
  "function settle(address)",
];
let provider: JsonRpcProvider | undefined;
let loaded: Promise<Contract> | undefined;
function hub() {
  return (loaded ??= connect().catch((e) => {
    loaded = undefined;
    throw e;
  }));
}
async function connect() {
  if (!nativeConfig.factory) throw Error("Missing market address");
  provider ??= new JsonRpcProvider(
    import.meta.env.VITE_HYPEREVM_RPC || "https://rpc.hyperliquid.xyz/evm",
    999,
    { batchMaxCount: 1 },
  );
  if ((await provider.getNetwork()).chainId !== 999n)
    throw Error("Wrong chain");
  const contract = new Contract(nativeConfig.factory, actions, provider);
  const [strike, feeVault] = await Promise.all([
    contract.strike(),
    contract.fees(),
  ]);
  const [minter, collateral] = await Promise.all([
    new Contract(
      strike,
      ["function minter() view returns(address)"],
      provider,
    ).minter(),
    new Contract(
      feeVault,
      ["function collateral() view returns(address)"],
      provider,
    ).collateral(),
  ]);
  if (collateral.toLowerCase() !== "0xb88339cb7199b77e23db6e890353e22632ba630f")
    throw Error("Expected HyperEVM USDC");
  Object.assign(nativeConfig, { strike, feeVault, minter, collateral });
  return contract;
}
function decode(row: Result): NativeRecord {
  const d = row.definition;
  const item: MarketDefinition = {
    template: d.template === 0n ? "LEVEL" : "MOVE",
    direction: d.direction === 0n ? "UP" : "DOWN",
    indexId: d.indexId,
    thresholdE8: d.thresholdE8,
    creationReferenceTime: Number(d.creationReferenceTime),
    creationReferenceValueE8: d.creationReferenceValueE8,
    tradeCloseTime: Number(d.tradeCloseTime),
    resolutionTime: Number(d.resolutionTime),
    settlementPolicyId: d.settlementPolicyId,
  };
  return {
    definition: item,
    creator: row.creator,
    address: row.market,
    question: question(item),
  };
}
let cached: NativeRecord[] = [];
export async function listMarkets() {
  const markets = await hub();
  const total = Number(await markets.count());
  // Only fully loaded pages enter the cache. Read back the tail to recover from short reorgs.
  const next = cached.slice(0, Math.max(0, Math.min(total, cached.length) - 8));
  while (next.length < total) {
    const rows: Result[] = await markets.page(
      next.length,
      Math.min(32, total - next.length),
    );
    if (!rows.length) throw Error("Market registry changed");
    next.push(...rows.map(decode));
  }
  cached = next;
  return [...next].reverse();
}
export async function latestPrices() {
  const markets = await hub();
  const feed = new Contract(
    await markets.oracle(),
    ["function latest(bytes32) view returns(" + observation + ")"],
    provider,
  );
  const rows = await Promise.all(
    INDEXES.map(async (i) => {
      const v = await feed.latest(i.indexId);
      const age = Date.now() / 1000 - Number(v.observedAt);
      const status =
        age < 0 || !v.observedAt
          ? "STALE"
          : v.confidenceBps >= 9000n
            ? "HEALTHY"
            : "DEGRADED";
      return {
        indexId: i.indexId,
        status,
        latest:
          v.valueE8 > 0n
            ? {
                valueE8: String(v.valueE8),
                confidenceBps: Number(v.confidenceBps),
                observedAt: Number(v.observedAt),
              }
            : null,
      };
    }),
  );
  return [
    {
      status: "SETTLEMENT ONLY",
    },
    rows,
  ] as const;
}
export async function recentPrices(id: string) {
  const markets = await hub();
  const history: Result[] = await markets.recent(id);
  const { default: config } = await import(
    "../../../config/index-genesis.json"
  );
  const basket =
    config.baskets.find(
      (b) =>
        b.indexId === id &&
        b.versionId === history[0]?.versionId &&
        b.compositionRoot === history[0]?.constituentRoot,
    ) ?? null;
  const rows = history
    .filter((r) => r.valueE8 > 0n)
    .map((r) => ({
      valueE8: String(r.valueE8),
      observedAt: Number(r.observedAt),
      confidenceBps: Number(r.confidenceBps),
      provenance: "CANONICAL" as const,
    }));
  return { basket, rows };
}
async function capacity() {
  const markets = await hub();
  const strike = new Contract(
    await markets.strike(),
    [
      "function totalSupply() view returns(uint256)",
      "function minter() view returns(address)",
    ],
    provider,
  );
  if (
    String(strike.target).toLowerCase() !== nativeConfig.strike?.toLowerCase()
  )
    throw Error("Wrong STRIKE token");
  return strike;
}
export async function strikeSupply() {
  return { totalSupply: String(await (await capacity()).totalSupply()) };
}
export async function strikeQuote(amount: bigint) {
  const minter = await (await capacity()).minter();
  if (minter.toLowerCase() !== nativeConfig.minter?.toLowerCase())
    throw Error("Unexpected minter");
  const q = await new Contract(
    minter,
    ["function quote(uint256) view returns(uint256,uint256,uint64)"],
    provider,
  ).quote(amount);
  return {
    hsxIn: String(q[0]),
    hypeIn: String(q[1]),
    observedAt: Number(q[2]),
    deadline: Math.floor(Date.now() / 1000) + 120,
  };
}
export async function settleMarket(address: string, d: MarketDefinition) {
  const s = await signer();
  const { state } = await readNativeMarket(address, d);
  if (state >= 4) return;
  const markets = new Contract(nativeConfig.factory!, actions, s);
  try {
    await markets.settle.staticCall(address);
  } catch {
    throw Error(
      "Settlement unavailable. Waiting for the Chainlink price window or the 24-hour invalidation deadline.",
    );
  }
  await (await markets.settle(address)).wait();
}
