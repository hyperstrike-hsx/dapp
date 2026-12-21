export * from "./performance";
import { AbiCoder, id, keccak256 } from "ethers";
export type {
  IndicativeIndex,
  IndicativeFeed,
  IndexPoint,
  PriorSegment,
} from "./indicative";
export {
  ageIndicativeFeed,
  isPreview,
  priorHistory,
  INDEX_BASE_AT,
  INDEX_HISTORY_FLOOR_AT,
} from "./indicative";
import type { Hex } from "@hyperstrike/oracle-types";
export const INDEXES = [
  {
    ticker: "HS-CS50",
    name: "The CS2 economy",
    count: 50,
    description:
      "A diversified benchmark of knives, gloves, weapon skins, cases and collectibles.",
  },
  {
    ticker: "HS-KNIFE20",
    name: "The knife economy",
    count: 20,
    description:
      "Twenty liquid knife configurations, diversified across families and finishes.",
  },
  {
    ticker: "HS-GLOVE10",
    name: "The glove economy",
    count: 10,
    description:
      "Ten liquid glove configurations. Equal weight. No single-item bets.",
  },
  {
    ticker: "HS-BLUE20",
    name: "Premium collectibles",
    count: 20,
    description:
      "Iconic, liquid collectibles with stricter source and history requirements.",
  },
  {
    ticker: "HS-CASE20",
    name: "Cases & containers",
    count: 20,
    description:
      "Twenty seasoned cases and containers, with a 90-day eligibility floor.",
  },
].map((i) => ({ ...i, indexId: id(i.ticker) as Hex }));
export type Expiry = "DAILY" | "WEEKLY" | "MONTHLY";
export type MarketDefinition = {
  template: "LEVEL" | "MOVE";
  indexId: Hex;
  direction: "UP" | "DOWN";
  thresholdE8: bigint;
  creationReferenceTime: number;
  creationReferenceValueE8: bigint;
  tradeCloseTime: number;
  resolutionTime: number;
  settlementPolicyId: Hex;
};
export const SETTLEMENT_POLICY_ID = id("HS-CRE-MEDIAN-5M-15M-60M-V1") as Hex;
/** Trading stops before the first sample of the 15-minute settlement window. Mirrors ProtocolConfig. */
export const TRADE_CLOSE_LEAD = 900;
export function expiryTime(expiry: Expiry, now: number): number {
  const d = new Date(now * 1000);
  d.setUTCHours(16, 0, 0, 0);
  if (expiry === "DAILY") {
    if (d.getTime() / 1000 - TRADE_CLOSE_LEAD <= now)
      d.setUTCDate(d.getUTCDate() + 1);
  } else if (expiry === "WEEKLY") {
    d.setUTCDate(d.getUTCDate() + ((5 - d.getUTCDay() + 7) % 7));
    if (d.getTime() / 1000 - TRADE_CLOSE_LEAD <= now)
      d.setUTCDate(d.getUTCDate() + 7);
  } else {
    d.setUTCMonth(d.getUTCMonth() + 1, 0);
    if (d.getTime() / 1000 - TRADE_CLOSE_LEAD <= now)
      d.setUTCMonth(d.getUTCMonth() + 2, 0);
  }
  return d.getTime() / 1000;
}
export const moveThresholds = (expiry: Expiry): bigint[] =>
  (expiry === "DAILY"
    ? [250, 500]
    : expiry === "WEEKLY"
      ? [500, 750, 1000]
      : [1000, 1500, 2000]
  ).map((v) => BigInt(v) * 1_000_000n);
export function levelThresholds(levelE8: bigint, expiry: Expiry): bigint[] {
  // V1 improved precision: step derived from a power-of-ten reference bucket.
  // The exact grid is shared with ProtocolConfig, never chosen by a creator.
  let magnitude = 100_000_000n;
  while (magnitude * 10n <= levelE8) magnitude *= 10n;
  const step =
    (magnitude *
      BigInt(expiry === "DAILY" ? 100 : expiry === "WEEKLY" ? 250 : 500)) /
    10_000n;
  const center = ((levelE8 + step / 2n) / step) * step;
  return [-2n, -1n, 0n, 1n, 2n]
    .map((n) => center + n * step)
    .filter((v) => v > 0n);
}
export function marketKey(d: MarketDefinition): Hex {
  return keccak256(
    AbiCoder.defaultAbiCoder().encode(
      ["uint8", "bytes32", "uint8", "int192", "uint192", "uint64", "bytes32"],
      [
        d.template === "LEVEL" ? 0 : 1,
        d.indexId,
        d.direction === "UP" ? 0 : 1,
        d.thresholdE8,
        d.creationReferenceValueE8,
        d.resolutionTime,
        d.settlementPolicyId,
      ],
    ),
  ) as Hex;
}
export function validateDefinition(
  d: MarketDefinition,
  now: number,
  reference: { valueE8: bigint; observedAt: number; confidenceBps: number },
) {
  if (!INDEXES.some((i) => i.indexId === d.indexId))
    throw new Error("Only canonical indexes are accepted");
  if (
    !["LEVEL", "MOVE"].includes(d.template) ||
    !["UP", "DOWN"].includes(d.direction)
  )
    throw new Error("Invalid template/direction");
  if (d.settlementPolicyId !== SETTLEMENT_POLICY_ID)
    throw new Error("Unknown settlement policy");
  if (
    reference.confidenceBps < 9000 ||
    reference.observedAt > now ||
    now - reference.observedAt > 540
  )
    throw new Error("Fresh healthy index required");
  const expiry = (["DAILY", "WEEKLY", "MONTHLY"] as Expiry[]).find(
    (e) =>
      expiryTime(e, now) === d.resolutionTime &&
      (d.template === "LEVEL"
        ? levelThresholds(reference.valueE8, e)
        : moveThresholds(e)
      ).includes(d.thresholdE8),
  );
  if (!expiry || d.tradeCloseTime !== d.resolutionTime - TRADE_CLOSE_LEAD)
    throw new Error("Noncanonical expiry or strike");
  if (
    d.template === "MOVE" &&
    (d.creationReferenceValueE8 !== reference.valueE8 ||
      d.creationReferenceTime !== reference.observedAt)
  )
    throw new Error("MOVE reference mismatch");
  if (
    d.template === "LEVEL" &&
    (d.creationReferenceTime !== 0 || d.creationReferenceValueE8 !== 0n)
  )
    throw new Error("LEVEL has no creation reference");
  return true;
}
/** First qualifying observed price fixes the paper market across sessions. */
export function paperOpenings(feed: import("./indicative").IndicativeFeed) {
  return feed.indexes.flatMap((i) =>
    (["WEEKLY", "MONTHLY"] as const).flatMap((expiry) => {
      const resolutionTime = expiryTime(expiry, feed.checkedAt);
      const previous = new Date(resolutionTime * 1000);
      if (expiry === "WEEKLY") previous.setUTCDate(previous.getUTCDate() - 7);
      else previous.setUTCDate(0);
      const start = previous.getTime() / 1000 - TRADE_CLOSE_LEAD;
      const opening = i.history.find(
        (p) =>
          p.observedAt >= start &&
          p.observedAt <= feed.checkedAt &&
          p.value > 0,
      );
      return opening
        ? [{ indexId: i.indexId, expiry, resolutionTime, ...opening }]
        : [];
    }),
  );
}
export function targetE8(d: MarketDefinition) {
  if (d.template === "LEVEL") return d.thresholdE8;
  const scale = 100_00000000n;
  const amount =
    (d.creationReferenceValueE8 * d.thresholdE8 + scale - 1n) / scale;
  return d.creationReferenceValueE8 + (d.direction === "UP" ? amount : -amount);
}
export function question(d: MarketDefinition): string {
  const ticker =
    INDEXES.find((i) => i.indexId === d.indexId)?.ticker ?? "Unknown index";
  const day = new Date(d.resolutionTime * 1000).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
  const amount = Number(d.thresholdE8) / 1e8;
  const condition =
    d.template === "LEVEL"
      ? `close ${d.direction === "UP" ? "at or above" : "at or below"} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
      : `${d.direction === "UP" ? "rise" : "fall"} at least ${amount}%`;
  return `Will ${ticker} ${condition} by ${day}?`;
}
export function resolvesYes(d: MarketDefinition, valueE8: bigint): boolean {
  const compared =
    d.template === "LEVEL"
      ? valueE8
      : ((valueE8 - d.creationReferenceValueE8) * 100n * 100_000_000n) /
        d.creationReferenceValueE8;
  return d.direction === "UP"
    ? compared >= d.thresholdE8
    : compared <= (d.template === "LEVEL" ? d.thresholdE8 : -d.thresholdE8);
}
