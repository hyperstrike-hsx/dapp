import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  paperOpenings,
  type IndicativeFeed,
} from "../packages/market-types/src/index";
import { refreshComposite } from "../services/api/src/composite-feed";
import {
  publishedBaskets,
  CURRENT_PATH,
} from "../services/api/src/oracle-engine";
import {
  monthChanged,
  BASE_DAY,
  freezeStage,
} from "../services/api/src/genesis";
import { buildGenesis, writeGenesis } from "../services/api/src/genesis-build";
import { createHsxFeed } from "../services/api/src/hsx-chart";

const directory = fileURLToPath(
  new URL("../apps/web/public/data/", import.meta.url),
);
async function readJson(name: string) {
  try {
    return JSON.parse(await readFile(`${directory}/${name}`, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}
async function publish(name: string, value: unknown) {
  const path = `${directory}/${name}`;
  await writeFile(`${path}.tmp`, JSON.stringify(value, null, 2) + "\n");
  await rename(`${path}.tmp`, path);
}
const previous: IndicativeFeed | undefined = await readJson(
  "indicative-indexes.json",
);
const current = publishedBaskets();
const now = Date.now() / 1000;
const stage = freezeStage(current.generatedAt, now);
const rotate = stage === "FROZEN" && monthChanged(current.generatedAt, now);
if ((stage === "OFFICIAL" || rotate) && process.argv.includes("--freeze")) {
  try {
    const built = await buildGenesis(fetch, Date.now, current);
    await writeGenesis(built, rotate ? CURRENT_PATH : undefined);
  } catch (error) {
    console.warn(
      `::warning::Basket selection failed, retrying next run. ${(error as Error).message}`,
    );
  }
}
if (stage === "MISSED")
  console.warn(
    `::warning::The official base day (${BASE_DAY} UTC) passed without a freeze; still publishing the preview. Choose a new day in INDEX_BASE_AT.`,
  );
const indexes = await refreshComposite(previous, publishedBaskets());
const chart = await createHsxFeed()();
const oldChart = await readJson("hsx-ohlcv.json");
await mkdir(directory, { recursive: true });
await publish("indicative-indexes.json", indexes);
// Publish only the small immutable opening records with the client. A late
// data refresh cannot move an existing contract to a new reference.
const path = new URL("../apps/web/src/paperOpenings.json", import.meta.url);
const existing = JSON.parse(await readFile(path, "utf8")) as ReturnType<
  typeof paperOpenings
>;
const openings = paperOpenings(indexes);
for (const row of openings) {
  const at = existing.findIndex(
    (i) => i.indexId === row.indexId && i.expiry === row.expiry,
  );
  if (at < 0) existing.push(row);
  else if (existing[at].resolutionTime < row.resolutionTime) existing[at] = row;
}
await writeFile(path, JSON.stringify(existing, null, 2) + "\n");
// A failed chart fetch must not erase existing valid candles or their timestamp.
if (chart.status === "OK" || !oldChart) await publish("hsx-ohlcv.json", chart);
if (chart.status !== "OK")
  console.warn(
    "HSX chart provider unavailable; preserved last snapshot where available.",
  );
console.log(
  JSON.stringify(
    {
      publishedAt: indexes.checkedAt,
      indexes: indexes.indexes.map((i) => ({
        ticker: i.ticker,
        status: i.status,
        baseAt: i.baseAt,
        value: i.value,
      })),
      chart: chart.status,
    },
    null,
    2,
  ),
);
