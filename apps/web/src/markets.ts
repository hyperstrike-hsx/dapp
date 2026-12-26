import {
  INDEXES,
  moveThresholds,
  TRADE_CLOSE_LEAD,
  marketKey,
  question,
  SETTLEMENT_POLICY_ID,
  type Expiry,
  type MarketDefinition,
} from "@hyperstrike/market-types";
import type { IndexMarket } from "./types";
import openings from "./paperOpenings.json";
export { INDEXES };

/** Where each index stands on the range. Every market on an index shares its station. */
export const STATIONS: [number, number, number][] = [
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
    currentPrice: "—",
    change: null,
    yes: 50,
    volume: provenance === "DEMO" ? "DEMO" : "LIVE",
    accent: at % 2 ? 0xe89a42 : 0x8ef5e3,
    position: STATIONS[at],
  };
}

/** Compact condition and UTC expiry date. */
export function shortLabel(market: IndexMarket) {
  const d = market.definition;
  const strike = Number(d.thresholdE8) / 1e8;
  const day = new Date(d.resolutionTime * 1000)
    .toLocaleString("en-GB", {
      timeZone: "UTC",
      day: "2-digit",
      month: "short",
    })
    .toUpperCase();
  return d.template === "LEVEL"
    ? `${d.direction === "UP" ? "≥" : "≤"} ${strike.toLocaleString("en-US", { maximumFractionDigits: 2 })} · ${day}`
    : `${d.direction === "UP" ? "+" : "−"}${strike.toFixed(1)}% · ${day}`;
}

// A new paper contract is listed once a real opening mark is published.
export const demoMarkets: IndexMarket[] = openings.flatMap((row) =>
  (row.expiry === "WEEKLY" ? (["UP", "DOWN"] as const) : (["UP"] as const)).map(
    (direction) =>
      marketFrom(
        {
          indexId: row.indexId as MarketDefinition["indexId"],
          template: "MOVE",
          direction,
          thresholdE8: moveThresholds(row.expiry as Expiry)[0],
          creationReferenceTime: row.observedAt,
          creationReferenceValueE8: BigInt(Math.round(row.value * 1e8)),
          tradeCloseTime: row.resolutionTime - TRADE_CLOSE_LEAD,
          resolutionTime: row.resolutionTime,
          settlementPolicyId: SETTLEMENT_POLICY_ID,
        },
        "DEMO",
      )!,
  ),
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
