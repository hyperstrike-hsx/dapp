import {
  INDEXES,
  expiryTime,
  levelThresholds,
  marketKey,
  question,
  SETTLEMENT_POLICY_ID,
  type Expiry,
  type MarketDefinition,
} from "@hyperstrike/market-types";
import type { IndexMarket } from "./types";
export { INDEXES };

const now = Math.floor(Date.now() / 1000);
/** Where each index stands on the range. Every market on an index shares its station. */
const STATIONS: [number, number, number][] = [
  [-5.5, 0, -6],
  [0, 0, -8],
  [5.5, 0, -6],
  [-4, 0, -18],
  [4, 0, -18],
];
const when = (time: number) =>
  new Date(time * 1000).toLocaleString("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }) + " UTC";

/** A market as the range and the tickets show it, built from its definition alone. */
export function marketFrom(
  definition: MarketDefinition,
  provenance: IndexMarket["provenance"],
  address?: `0x${string}`,
): IndexMarket | null {
  const at = INDEXES.findIndex((i) => i.indexId === definition.indexId);
  if (at < 0) return null;
  const index = INDEXES[at];
  return {
    id: marketKey(definition),
    definition,
    provenance,
    address,
    name: index.ticker,
    condition: index.name.toUpperCase(),
    question: question(definition),
    resolves: when(definition.resolutionTime),
    currentPrice: "1,000.00",
    change: 0,
    yes: 50,
    volume: provenance === "DEMO" ? "DEMO" : "LIVE",
    accent: at % 2 ? 0xe89a42 : 0x8ef5e3,
    position: STATIONS[at],
  };
}

/** The condition in a few characters: "≥ 1,025 · 27 NOV". */
export function shortLabel(market: IndexMarket) {
  const d = market.definition;
  const strike = Number(d.thresholdE8) / 1e8;
  const day = new Date(d.resolutionTime * 1000)
    .toLocaleString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short" })
    .toUpperCase();
  return d.template === "LEVEL"
    ? `${d.direction === "UP" ? "≥" : "≤"} ${strike.toLocaleString("en-US", { maximumFractionDigits: 2 })} · ${day}`
    : `${d.direction === "UP" ? "+" : "−"}${strike.toFixed(1)}% · ${day}`;
}

// Illustrative sandbox. Never published to the oracle or presented as live prices.
/** Three paper markets on every index: a week up, a week down, and a month up. */
const SLOTS: {
  expiry: Expiry;
  direction: MarketDefinition["direction"];
  step: number;
}[] = [
  { expiry: "WEEKLY", direction: "UP", step: 3 },
  { expiry: "WEEKLY", direction: "DOWN", step: 1 },
  { expiry: "MONTHLY", direction: "UP", step: 3 },
];
export const demoMarkets: IndexMarket[] = INDEXES.flatMap((index) =>
  SLOTS.map(({ expiry, direction, step }) => {
    const resolutionTime = expiryTime(expiry, now);
    return marketFrom(
      {
        indexId: index.indexId,
        template: "LEVEL",
        direction,
        thresholdE8: levelThresholds(1000_00000000n, expiry)[step],
        creationReferenceTime: 0,
        creationReferenceValueE8: 0n,
        tradeCloseTime: resolutionTime - 300,
        resolutionTime,
        settlementPolicyId: SETTLEMENT_POLICY_ID,
      },
      "DEMO",
    )!;
  }),
);
/** One paper market per index: what the Markets page lists. */
export const featuredMarkets = demoMarkets.filter(
  (market, i) =>
    demoMarkets.findIndex(
      (m) => m.definition.indexId === market.definition.indexId,
    ) === i,
);

/**
 * What stands on the range. An index shows its live markets when it has any,
 * and its paper markets until then.
 */
export function rangeMarkets(live: IndexMarket[]): IndexMarket[] {
  return INDEXES.flatMap((index) => {
    const mine = live.filter((m) => m.definition.indexId === index.indexId);
    return mine.length
      ? mine
      : demoMarkets.filter((m) => m.definition.indexId === index.indexId);
  });
}
