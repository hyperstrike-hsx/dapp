import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { readVenues, activeSources } from "./venues";
import { replay } from "./pipeline";
import {
  GENESIS_PATH,
  basketRoot,
  buildInput,
  genesisNames,
  observationsOf,
} from "./oracle-engine";
import {
  buildCandidates,
  parseSalesTape,
  selectGenesis,
  METHODOLOGY,
  METHODOLOGY_HASH,
  RULES,
  type GenesisConfig,
} from "./genesis";

/** When the committed composition was built, or null if there is none. */
export async function committedAt(target = GENESIS_PATH) {
  try {
    await access(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  return (JSON.parse(await readFile(target, "utf8")) as GenesisConfig)
    .generatedAt;
}
/** Reads every configured venue and Skinport's sales tape once and selects the baskets as of now. */
export async function buildGenesis(
  request: typeof fetch = fetch,
  clock: () => number = Date.now,
  previous?: GenesisConfig,
  requiredDirect: readonly string[] = [],
) {
  const [{ snapshots, failures }, tape] = await Promise.all([
    readVenues(null, request, undefined, clock),
    request(
      "https://api.skinport.com/v1/sales/history?app_id=730&currency=USD",
      {
        headers: { Accept: "application/json", "Accept-Encoding": "br" },
        signal: AbortSignal.timeout(25_000),
      },
    ).then(async (r) => {
      if (!r.ok) throw Error(`Skinport sales history HTTP ${r.status}`);
      return parseSalesTape(await r.json());
    }),
  ]);
  if (failures.length)
    throw Error(
      `Genesis needs every venue; failed: ${failures.map((f) => `${f.providerId} (${f.reason})`).join(", ")}`,
    );
  const now = clock();
  const { candidates, excluded } = buildCandidates(snapshots, tape, now);
  const eligible = candidates.filter(c=>requiredDirect.every(id=>c.venues.includes(id)));
  for(const candidate of candidates)if(!requiredDirect.every(id=>candidate.venues.includes(id)))
    excluded.push({name:candidate.name,reasons:["SETTLEMENT_COVERAGE"]});
  const approvedAt = Math.ceil(now / 1000);
  const config: GenesisConfig = {
    methodology: METHODOLOGY,
    methodologyHash: METHODOLOGY_HASH,
    generatedAt: approvedAt,
    venues: activeSources().map((v) => v.id),
    rules: RULES,
    baskets: selectGenesis(eligible, approvedAt),
  };
  if (previous) linkBaskets(previous, config, snapshots);
  return { config, excluded, eligible: eligible.length, previous };
}

export function linkBaskets(
  previous: GenesisConfig,
  next: GenesisConfig,
  snapshots: Awaited<ReturnType<typeof readVenues>>["snapshots"],
) {
  if (previous.generatedAt >= next.generatedAt)
    throw Error("Invalid rebalance time");
  const quotes = observationsOf(snapshots, [
    ...new Set([...genesisNames(previous), ...genesisNames(next)]),
  ]);
  const level = (basket: GenesisConfig["baskets"][number]) => {
    const { index } = replay(buildInput(basket, next.generatedAt, quotes));
    if (
      index.valueE8 === null ||
      index.status === "UNSAFE" ||
      index.missingWeightE18 !== 0n
    )
      throw Error("Incomplete rebalance snapshot for " + basket.ticker);
    return index.valueE8;
  };
  for (const basket of next.baskets) {
    const outgoing = previous.baskets.find(
      (b) => b.indexId === basket.indexId,
    )!;
    // The incoming relative prices equal one at selection. Use the actual
    // outgoing mark as multiplier, then verify within per-item E8 truncation.
    const mark = level(outgoing);
    basket.divisorE8 = mark.toString();
    const diff = mark - level(basket);
    const tolerance = BigInt(basket.constituents.length);
    if (diff > tolerance || diff < -tolerance)
      throw Error("Basket discontinuity for " + basket.ticker);
    basket.compositionRoot = basketRoot(basket);
  }
}
export async function writeGenesis(
  { config, excluded, previous }: Awaited<ReturnType<typeof buildGenesis>>,
  target = GENESIS_PATH,
) {
  await mkdir(dirname(target), { recursive: true });
  if (previous) {
    const archive = dirname(target) + "/index-history";
    await mkdir(archive, { recursive: true });
    await writeFile(
      archive + "/" + previous.generatedAt + ".json",
      JSON.stringify(previous, null, 2) + "\n",
    );
  }
  await writeFile(target, JSON.stringify(config, null, 2) + "\n");
  // Near-miss candidates and the gate each one failed, published beside the baskets.
  await writeFile(
    target.replace(/\.json$/, ".exclusions.json"),
    JSON.stringify({ generatedAt: config.generatedAt, excluded }) + "\n",
  );
}
