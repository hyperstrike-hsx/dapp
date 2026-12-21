import {
  priorHistory,
  type IndexPoint,
  type IndicativeFeed,
  type IndicativeIndex,
} from "@hyperstrike/market-types";
import type { ReferencePrice } from "@hyperstrike/index-core";
import { replay } from "./pipeline";
import { METHODOLOGY, type GenesisConfig } from "./genesis";
import { activeSources, readVenues } from "./venues";
import { buildInput, genesisNames, observationsOf } from "./oracle-engine";

const DAY = 86400;
// Retain one observed close per hour beyond the full-resolution window.
export function thin(history: readonly IndexPoint[]) {
  const cutoff = (history.at(-1)?.observedAt ?? 0) - 90 * DAY;
  return history.filter(
    (p, i) =>
      !i ||
      p.observedAt >= cutoff ||
      Math.floor(p.observedAt / 3600) !==
        Math.floor(history[i + 1].observedAt / 3600),
  );
}
export function dailyBars(
  history: readonly IndexPoint[],
  previous: IndicativeIndex["daily"] = [],
) {
  const bars = new Map(previous.map((b) => [b.day, { ...b }]));
  for (const { observedAt, value } of history) {
    const day = Math.floor(observedAt / DAY) * DAY;
    const bar = bars.get(day);
    if (!bar)
      bars.set(day, {
        day,
        open: value,
        high: value,
        low: value,
        close: value,
      });
    else {
      bar.high = Math.max(value, bar.high);
      bar.low = Math.min(value, bar.low);
      bar.close = value;
    }
  }
  return [...bars.values()];
}
/**
 * Public display feed for methodology HS-MVA-2: the same baskets, venue
 * adapters and integer arithmetic as the on-chain oracle, minus signatures.
 * It stays provenance INDICATIVE — only observations reported on chain through
 * the Chainlink CRE workflow settle.
 */
export async function refreshComposite(
  previous: IndicativeFeed | undefined,
  config: GenesisConfig,
  request: typeof fetch = fetch,
  clock = Date.now,
): Promise<IndicativeFeed> {
  const names = genesisNames(config);
  const { snapshots, failures } = await readVenues(
    names,
    request,
    undefined,
    clock,
  );
  if (snapshots.length < 3)
    throw Error(
      `Only ${snapshots.length} venues answered; preserving the published snapshot`,
    );
  const quotes = observationsOf(snapshots, names);
  const observedAt = Math.ceil(
    Math.max(clock(), ...snapshots.map((s) => s.receivedAtMs)) / 1000,
  );
  const continued =
    previous?.methodology === METHODOLOGY ? previous : undefined;
  const indexes = config.baskets.map((basket) => {
    const { constituents, index } = replay(
      buildInput(basket, observedAt, quotes),
    );
    const published = continued?.indexes.find(
      (i) => i.indexId === basket.indexId,
    );
    const prior = priorHistory({ prior: published?.prior });
    const history = [...(published?.history ?? [])];
    const rebalances = [...(published?.rebalances ?? [])];
    if (rebalances.at(-1)?.versionId !== basket.versionId) {
      rebalances.push({
        at: config.generatedAt,
        versionId: basket.versionId,
        divisorE8: basket.divisorE8,
      });
      // Every new basket is normalized at approval. Its linked divisor is the
      // value of the outgoing basket at the very same snapshot.
      if ((history.at(-1)?.observedAt ?? 0) < config.generatedAt)
        history.push({
          value: Number(basket.divisorE8) / 1e8,
          observedAt: config.generatedAt,
        });
    }
    const fresh = index.valueE8 !== null && index.status !== "UNSAFE";
    const value = fresh
      ? Number(index.valueE8) / 1e8
      : (history.at(-1)?.value ?? null);
    if (fresh && observedAt > history.at(-1)!.observedAt)
      history.push({ value: value!, observedAt });
    const available = (h: ReferencePrice) =>
      h.status === "AVAILABLE" ? h : null;
    return {
      ticker: basket.ticker,
      indexId: basket.indexId,
      provenance: "INDICATIVE",
      settlementEligible: false,
      status: fresh ? "OK" : "STALE",
      value,
      daily: dailyBars(history, published?.daily),
      rebalances,
      baseAt: config.generatedAt,
      observedAt: fresh ? observedAt : (history.at(-1)?.observedAt ?? null),
      coverage: constituents.filter((c) => c.hrp.status === "AVAILABLE").length,
      count: basket.constituents.length,
      confidenceBps: index.confidenceBps,
      versionId: basket.versionId,
      constituents: constituents.map((c) => {
        const h = available(c.hrp);
        return {
          name: c.constituentId,
          baseUsd: Number(c.basePriceE8) / 1e8,
          priceUsd: h ? Number(h.valueE8) / 1e8 : null,
          weight: Number(c.weightE18) / 1e18,
          updatedAt: h ? Math.floor(h.observedAtMs / 1000) : null,
          sources: h ? h.sources.length : 0,
        };
      }),
      history: thin(history),
      ...(prior.length ? { prior } : {}),
    } satisfies IndicativeIndex;
  });
  if (!indexes.some((i) => i.status === "OK"))
    throw Error(
      "No fresh index observations; preserving the published snapshot",
    );
  return {
    source: activeSources()
      .map((v) => v.label)
      .join(" · "),
    sourceUrl: "/#Indexes",
    venues: activeSources().map((v) => ({
      id: v.id,
      label: v.label,
      site: v.site,
      ok: !failures.some((f) => f.providerId === v.id),
    })),
    currency: "USD",
    methodology: METHODOLOGY,
    checkedAt: Math.floor(clock() / 1000),
    error: failures.length
      ? `Unavailable this cycle: ${failures.map((f) => f.providerId).join(", ")}.`
      : undefined,
    indexes,
  };
}
