import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { INDEXES } from "@hyperstrike/market-types";
import type { VenueObservation } from "@hyperstrike/index-core";
import {
  canonicalInput,
  compositionRoot,
  inputHash,
  replay,
  type ReplayInput,
} from "./pipeline";
import { stringify } from "./store";
import { validateBasket, type Basket } from "./indexer-engine";
import { METHODOLOGY, type GenesisConfig } from "./genesis";
import { VENUE_IDS, toObservation, type VenueSnapshot } from "./venues";

export const GENESIS_PATH = fileURLToPath(
  new URL("../../../config/index-genesis.json", import.meta.url),
);
// Published rotations are independent of signed registry activation.
export const CURRENT_PATH=GENESIS_PATH.replace("index-genesis","index-current");
export function publishedBaskets() {
  return !process.env.HS_GENESIS_CONFIG && existsSync(CURRENT_PATH)?loadGenesis(CURRENT_PATH):loadGenesis();
}
type GenesisBasket = GenesisConfig["baskets"][number];
/** Loads the committed composition and refuses anything that no longer hashes to its root. */
export function loadGenesis(
  path = process.env.HS_GENESIS_CONFIG ?? GENESIS_PATH,
): GenesisConfig {
  const config = JSON.parse(readFileSync(path, "utf8")) as GenesisConfig;
  if (
    config.methodology !== METHODOLOGY ||
    config.baskets.length !== INDEXES.length ||
    INDEXES.some((index, i) => config.baskets[i].indexId !== index.indexId)
  )
    throw Error("Genesis config must hold the five canonical baskets in order");
  for (const b of config.baskets) {
    validateBasket(
      b as Basket,
      VENUE_IDS.map((id) => ({ id })),
      { genesis: true, minProviders: 3 },
    );
    if (basketRoot(b) !== b.compositionRoot)
      throw Error(`${b.ticker}: composition does not match its committed root`);
  }
  return config;
}
export const basketRoot = (b: GenesisBasket) =>
  compositionRoot({
    indexId: b.indexId,
    divisorE8: b.divisorE8,
    basket: b.constituents.map((c) => ({ ...c, observations: [] })),
  });
export const genesisNames = (config: GenesisConfig) => [
  ...new Set(
    config.baskets.flatMap((b) => b.constituents.map((c) => c.constituentId)),
  ),
];
export const observationsOf = (
  snapshots: readonly VenueSnapshot[],
  names: readonly string[],
  hashes: ReadonlyMap<string, `0x${string}`> = new Map(),
) =>
  snapshots.flatMap((s) =>
    names.flatMap((n) => {
      const q = toObservation(s, n, hashes.get(s.providerId) ?? s.bodySha256);
      return q ? [q] : [];
    }),
  );

export function buildInput(
  basket: GenesisBasket,
  observedAt: number,
  observations: readonly VenueObservation[],
): ReplayInput {
  return canonicalInput({
    indexId: basket.indexId,
    observedAt,
    divisorE8: basket.divisorE8,
    methodology: METHODOLOGY,
    basket: basket.constituents.map((c) => ({
      constituentId: c.constituentId,
      weightE18: c.weightE18,
      basePriceE8: c.basePriceE8,
      venueBaseE8: c.venueBaseE8,
      observations: observations
        .filter(
          (q) =>
            q.constituentId === c.constituentId &&
            c.mappings.some((m) => m.providerId === q.providerId),
        )
        .map((q) => JSON.parse(stringify(q))),
    })),
  });
}
export type Candidate = {
  indexId: string;
  versionId: string;
  observedAt: number;
  valueE8: string;
  confidenceBps: number;
  constituentRoot: string;
  sourceDataRoot: string;
  sequence: string;
};
/** Null when the index is not publishable (unavailable or unsafe): nothing is ever reported for it. */
export function candidateOf(
  basket: GenesisBasket,
  input: ReplayInput,
): Candidate | null {
  const { index } = replay(input);
  if (index.valueE8 === null || index.status === "UNSAFE") return null;
  return {
    indexId: basket.indexId,
    versionId: basket.versionId,
    observedAt: input.observedAt,
    valueE8: String(index.valueE8),
    confidenceBps: index.confidenceBps,
    constituentRoot: basket.compositionRoot,
    sourceDataRoot: inputHash(input),
    // One slot per five-minute boundary: monotonic without any shared counter.
    sequence: String(Math.floor(input.observedAt / 300)),
  };
}
