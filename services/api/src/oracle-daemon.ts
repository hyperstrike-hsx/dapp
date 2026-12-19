import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Contract, JsonRpcProvider, NonceManager, Wallet } from "ethers";
import type { VenueObservation } from "@hyperstrike/index-core";
import { openStore, audit, stringify } from "./store";
import { commitCalculation, type ReplayInput } from "./pipeline";
import { commitSnapshot, readVenues } from "./venues";
import {
  buildInput,
  candidateOf,
  genesisNames,
  loadGenesis,
  observationsOf,
  type Candidate,
} from "./oracle-engine";

/**
 * One long-running process per host.
 *
 * Every host is a reporter: it reads the venues itself, computes the five
 * indexes on every five-minute boundary, commits the inputs and serves the
 * result at GET /observations/<slot>. The Chainlink CRE workflow reads every
 * reporter, takes the median and writes it on chain; no host here signs or
 * publishes an index value. The HSX reference price is read by the CRE
 * workflow's own nodes: no host here touches it.
 *
 * With HS_KEEPER_KEY set, a host also runs the settlement keeper, which only
 * pays gas to propose and finalize results anyone could compute.
 *
 * --dry-run needs no chain and no keys: it runs real venue data through the
 * whole path and prints what would be reported.
 * --once runs a single cycle and exits.
 */
const flags = new Set(process.argv.slice(2));
const DRY = flags.has("--dry-run");
const ONCE = flags.has("--once") || DRY;
const LEAD_MS = 45_000; // venue reads start this long before the boundary
const log = (event: string, data: object = {}) =>
  console.log(stringify({ at: new Date().toISOString(), event, ...data }));
const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw Error(`Missing ${name}`);
  return value;
};
const sleepUntil = (ms: number) =>
  new Promise((r) => setTimeout(r, Math.max(0, ms - Date.now())));

const config = loadGenesis();
const names = genesisNames(config);
const db = openStore(DRY ? ":memory:" : undefined);
const provider = DRY ? null : new JsonRpcProvider(env("HS_RPC_URL"));
const chainId = provider ? (await provider.getNetwork()).chainId : 999n;
const oracleAddress = DRY
  ? "0x0000000000000000000000000000000000000001"
  : env("HS_INDEX_ORACLE_ADDRESS");
const oracle = provider
  ? new Contract(
      oracleAddress,
      [
        "function registry() view returns(address)",
        "function latest(bytes32) view returns((bytes32 indexId,bytes32 versionId,uint64 observedAt,uint192 valueE8,uint32 confidenceBps,bytes32 constituentRoot,bytes32 sourceDataRoot,uint64 sequence))",
      ],
      provider,
    )
  : null;
const indexRegistry = oracle
  ? new Contract(
      await oracle.registry(),
      [
        "function versionAt(bytes32,uint64) view returns(bytes32)",
        "function compositionAt(bytes32,uint64) view returns(bytes32)",
        "function incident(bytes32) view returns(bool)",
      ],
      provider,
    )
  : null;
/** Venue reads for the boundary T, committed before anything is calculated. */
async function observe(T: number) {
  const { snapshots, failures } = await readVenues(names);
  const hashes = new Map<string, `0x${string}`>();
  const quotes: VenueObservation[] = [];
  for (const s of snapshots) {
    const committed = commitSnapshot(db, s, names);
    if (committed[0]) hashes.set(s.providerId, committed[0].rawPayloadHash);
    quotes.push(...committed);
  }
  for (const f of failures) audit(db, "PROVIDER_FAILURE", { T, ...f });
  log("venues", {
    T,
    ok: snapshots.map((s) => s.providerId),
    failed: failures,
    quotes: quotes.length,
  });
  return quotes.length ? quotes : observationsOf(snapshots, names, hashes);
}

async function chainAllows(candidate: Candidate) {
  if (!indexRegistry || !oracle) return;
  const [version, root, incident] = await Promise.all([
    indexRegistry.versionAt(candidate.indexId, candidate.observedAt),
    indexRegistry.compositionAt(candidate.indexId, candidate.observedAt),
    indexRegistry.incident(candidate.indexId),
  ]);
  if (version !== candidate.versionId || root !== candidate.constituentRoot)
    throw Error("On-chain composition differs from the local genesis config");
  if (incident) throw Error("Index incident active");
}

// ───────────────────────── reporter (every host) ─────────────────────────
/** What this host computed per boundary, kept for the hour a settlement fallback may reach back. */
const reports = new Map<number, Candidate[]>();
const REPORTER_ID = process.env.HS_REPORTER_ID ?? "reporter";
async function report(T: number, quotes: VenueObservation[]) {
  const observations: Candidate[] = [];
  for (const basket of config.baskets) {
    try {
      const input = buildInput(basket, T, quotes);
      const candidate = candidateOf(basket, input);
      const { output } = commitCalculation(db, input);
      audit(db, "INDEX_CALCULATED", {
        ticker: basket.ticker,
        observedAt: T,
        status: output.index.status,
        confidenceBps: output.index.confidenceBps,
      });
      if (!candidate) {
        log("not-reportable", {
          ticker: basket.ticker,
          status: output.index.status,
        });
        continue;
      }
      await chainAllows(candidate);
      observations.push(candidate);
      log(DRY ? "dry-run-observation" : "reported", {
        ticker: basket.ticker,
        observedAt: T,
        value: Number(candidate.valueE8) / 1e8,
        confidenceBps: candidate.confidenceBps,
        sourceDataRoot: candidate.sourceDataRoot,
      });
    } catch (error) {
      log("index-failed", {
        ticker: basket.ticker,
        reason: String((error as Error).message).slice(0, 300),
      });
    }
  }
  reports.set(T, observations);
  for (const key of reports.keys()) if (key < T - 7200) reports.delete(key);
}
/**
 * Public and read-only: the CRE workflow's nodes fetch it without credentials.
 * The values are the ones any reader of the venues can recompute.
 */
function serveReporter() {
  createServer((req, res) => {
    const reply = (status: number, body: object) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(stringify(body));
    };
    const slot = /^\/observations\/(\d{1,12})$/.exec(req.url ?? "");
    if (req.method !== "GET" || !slot) return reply(404, {});
    const observations = reports.get(Number(slot[1]));
    if (!observations) return reply(404, { error: "No report for this slot" });
    reply(200, { slot: Number(slot[1]), reporter: REPORTER_ID, observations });
  }).listen(
    Number(process.env.HS_REPORTER_PORT ?? 8791),
    process.env.HS_REPORTER_HOST ?? process.env.HOST ?? "127.0.0.1",
  );
  log("reporter-listening", { id: REPORTER_ID });
}

// ───────────────────────── settlement keeper ─────────────────────────
const keeper =
  provider && process.env.HS_KEEPER_KEY
    ? new NonceManager(new Wallet(process.env.HS_KEEPER_KEY, provider))
    : null;
// Settlement keeper: anyone may propose/finalize; this just makes sure someone does.
const KEEPER_FILE =
  process.env.HS_KEEPER_STATE ??
  fileURLToPath(new URL("../../../var/keeper.json", import.meta.url));
type KeeperState = { cursor: number; open: string[] };
function keeperState(): KeeperState {
  try {
    return JSON.parse(readFileSync(KEEPER_FILE, "utf8"));
  } catch {
    return { cursor: Number(process.env.HS_DEPLOYMENT_BLOCK ?? 0), open: [] };
  }
}
async function settle() {
  const factoryAddress = process.env.HS_FACTORY_ADDRESS,
    settlementAddress = process.env.HS_SETTLEMENT_ADDRESS;
  if (!factoryAddress || !settlementAddress || !provider || !keeper) return;
  const state = keeperState();
  try {
    const factory = new Contract(
      factoryAddress,
      [
        "event MarketCreated(bytes32 indexed key,address indexed market,address indexed creator,bytes32 indexId,uint64 resolutionTime,uint256 seedLiquidity)",
      ],
      provider,
    );
    const head =
      (await provider.getBlockNumber()) -
      Number(process.env.HS_CONFIRMATIONS ?? 2);
    if (!state.cursor) state.cursor = head;
    // Bounded catch-up per cycle keeps every RPC request small.
    for (let i = 0; i < 20 && state.cursor < head; i++) {
      const to = Math.min(state.cursor + 1000, head);
      for (const e of await factory.queryFilter(
        "MarketCreated",
        state.cursor + 1,
        to,
      ))
        if ("args" in e && !state.open.includes(e.args.market))
          state.open.push(e.args.market);
      state.cursor = to;
    }
    const settlement = new Contract(
      settlementAddress,
      [
        "function propose(address)",
        "function finalize(address)",
        "function refresh(address)",
        "function proposals(address) view returns(uint192 valueE8,uint64 proposedAt,uint8 result,bool challenged,address challenger,bytes32 evidenceHash)",
      ],
      keeper,
    );
    for (const address of [...state.open]) {
      const market = new Contract(
        address,
        ["function state() view returns(uint8)"],
        provider,
      );
      const s = Number(await market.state());
      if (s >= 4) {
        state.open = state.open.filter((a) => a !== address);
        continue;
      }
      // 2 = AWAITING_ORACLE, 3 = PROPOSED. A failed simulation means "not yet".
      for (const action of s === 2
        ? ["propose"]
        : s === 3
          ? ["finalize", "refresh"]
          : []) {
        try {
          await settlement[action].staticCall(address);
          const tx = await settlement[action](address);
          log("settlement", { action, market: address, transaction: tx.hash });
          await tx.wait();
          break;
        } catch {
          keeper.reset();
        }
      }
    }
  } catch (error) {
    log("keeper-failed", {
      reason: String((error as Error).message).slice(0, 300),
    });
  }
  mkdirSync(dirname(KEEPER_FILE), { recursive: true });
  writeFileSync(KEEPER_FILE, JSON.stringify(state));
}

log("started", {
  keeper: !!keeper,
  dryRun: DRY,
  chainId: String(chainId),
  oracle: oracleAddress,
  constituents: names.length,
});
if (!DRY) serveReporter();
for (;;) {
  // Dry runs price as if the boundary were one lead time away, without waiting.
  const T = DRY
    ? Math.ceil((Date.now() + LEAD_MS) / 1000)
    : Math.ceil((Date.now() + LEAD_MS + 5_000) / 300_000) * 300;
  if (!DRY) await sleepUntil(T * 1000 - LEAD_MS);
  try {
    const quotes = await observe(T);
    // Quotes are received before T; the report is stamped with the boundary itself.
    if (!DRY) await sleepUntil(T * 1000);
    await report(T, quotes);
    await settle();
  } catch (error) {
    log("cycle-failed", {
      T,
      reason: String((error as Error).message).slice(0, 300),
    });
  }
  if (ONCE) break;
}
db.close();
provider?.destroy();
