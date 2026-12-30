import "./arrival.css";
import { MarketProgress } from "./MarketProgress";
import { getCollection, subscribeFinishes } from "./range/families";
import { DevicePanel } from "./DevicePanel";
import type { Device } from "./range/instruments";
import { FinishReveal, type FinishReward } from "./FinishReveal";
import { useFinishWallet } from "./finishWallet";
import { prepareModels } from "./range/prepare";
import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  INDEXES,
  demoMarkets,
  featuredMarkets,
  marketFrom,
  rangeMarkets,
  shortLabel,
} from "./markets";
import { finishFee, quoteBuy, quoteSell } from "@hyperstrike/sdk";
import type {
  IndexMarket,
  PortfolioDisplayEntry,
  VoteCount,
  VoteSide,
} from "./types";
import { signer } from "./nativeClient";
import { RangeOverlay } from "./RangeOverlay";
import { HsxChartPanel } from "./HsxChartPanel";
import {
  NativeTicket,
  decodeNativeRecord,
  type NativeRecord,
} from "./NativeTicket";
import { NativePortfolio } from "./NativePortfolio";
import { PaperPortfolio } from "./PaperPortfolio";
import { LegacyArchive } from "./LegacyArchive";
import { SportsDemoRecords } from "./SportsDemoRecords";
import { RangeLobby } from "./RangeLobby";
import { touchControls, type RangeControl } from "./range/touch";
import { RangePerformance } from "./RangePerformance";
import { RANGE_MAPS, storedRangeMap, storeRangeMap, type RangeMapId } from "./range/mapList";
import {
  CreatorForm,
  IndexDetail,
  StrikePanel,
  IndexBadge,
  IndexArtwork,
  type Canonical,
} from "./IndexViews";
import {
  TradeTicket,
  type Position,
  type Tape,
  money,
  human,
} from "./TradeTicket";
import "./native.css";
import "./terminal.css";
import "./ui.css";
import "./predictions.css";
import { CHAIN_ENABLED } from "./dataMode";
import { listMarkets, latestPrices } from "./chainRead";
import {
  useIndicativeIndexes,
  PreviewSummary, IndexBoard,
  previewValue,
  Spark,
  changeLabel,
  trendOf,
} from "./IndicativeIndex";
const loadWorld = () => import("./World").then((m) => ({ default: m.World }));
const World = lazy(loadWorld);
const warmRange = () => { void loadWorld().catch(() => {}); };
const SportsDemo = lazy(() => import("./SportsExperience"));
type View =
  | "Markets"
  | "Indexes"
  | "Create"
  | "Portfolio"
  | "Creators"
  | "Sports demo"
  | "HSX / STRIKE";
type Ledger = {
  positions: Position[];
  reserves: Record<string, Tape>;
  balance: string;
  events: { at: number; label: string }[];
};
const KEY = "hyperstrike.indexSandbox.v3";
const empty = (): Ledger => ({
  positions: [],
  reserves: {},
  balance: "10000000000",
  events: [],
});
function loadLedger(): Ledger {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      v &&
      Array.isArray(v.positions) &&
      v.reserves &&
      typeof v.balance === "string" &&
      Array.isArray(v.events)
    )
      return v;
  } catch {
    /* Historical records remain untouched. */
  }
  return empty();
}
const zero: VoteCount = { YES: 0, NO: 0 };
const routes: Record<View, string> = {
  Markets: "/markets",
  Indexes: "/indexes",
  Create: "/create",
  Portfolio: "/portfolio",
  Creators: "/creators",
  "Sports demo": "/sports",
  "HSX / STRIKE": "/tokens",
};
const landing = () => window.location.pathname === "/";
const arrivalMap = (): RangeMapId => landing() && !location.search.includes("map=") ? "foundry" : storedRangeMap();
const welcomeKey = "hyperstrike.intro.v1";
const routeView = () =>
  (Object.entries(routes).find(
    ([, path]) => path !== "/" && window.location.pathname.startsWith(path),
  )?.[0] ?? "Markets") as View;
const PRIMARY: View[] = ["Markets", "Indexes", "Portfolio"];
const SECONDARY: View[] = ["Create", "Creators", "HSX / STRIKE"];
/** "3d 14h" until trading closes; minutes once inside the last day. */
const closesIn = (closeTime: number) => {
  const left = closeTime - Date.now() / 1000;
  if (left <= 0) return "CLOSED";
  const d = Math.floor(left / 86400),
    h = Math.floor((left % 86400) / 3600),
    m = Math.floor((left % 3600) / 60);
  return d ? `${d}D ${h}H` : h ? `${h}H ${m}M` : `${m}M`;
};
const probability = (t?: Tape) =>
  Math.round(
    (Number(t?.no ?? 5e9) / (Number(t?.yes ?? 5e9) + Number(t?.no ?? 5e9))) *
      100,
  );
/**
 * Keeps a range that throws while it is being built from taking the whole page down with it, and
 * hands the reason over so the loading screen can say it. Picking another range tries again.
 */
class RangeBoundary extends Component<
  { retry: string; onFault: (message: string) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onFault(error instanceof Error ? error.message : String(error));
  }
  componentDidUpdate(before: { retry: string }) {
    if (this.state.failed && before.retry !== this.props.retry)
      this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function App() {
  const [portfolioTab, setPortfolioTab] = useState<
    "Paper" | "Onchain" | "Sports demo" | "Archive"
  >("Paper");
  const [slide, setSlide] = useState(0);
  const [marketFilter, setMarketFilter] = useState("ALL");
  const [managedSide, setManagedSide] = useState<VoteSide | undefined>();
  const [ticketSide, setTicketSide] = useState<VoteSide | undefined>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [reward, setReward] = useState<FinishReward | null>(null);
  const [rangePanel, setRangePanel] = useState<"foundry" | "chart" | Device | null>(
    null,
  );
  const [nearFurnace, setNearFurnace] = useState(false);
  const [roomAction, setRoomAction] = useState<string | null>(null);
  const [nearChart, setNearChart] = useState(false);
  // A touch screen is a phone or a tablet: it plays with on-screen controls and starts on the lighter renderer.
  const [touch] = useState(touchControls);
  const worldControl = useRef<RangeControl | null>(null);
  const [quality, setQuality] = useState<"HIGH" | "PERFORMANCE">(() => {
    try {
      const mode = localStorage.getItem("hyperstrike.range.quality");
      if (mode === "HIGH" || mode === "PERFORMANCE") return mode;
    } catch { /* Storage is optional in private windows. */ }
    return touch ? "PERFORMANCE" : "HIGH";
  });
  useEffect(() => {
    try { localStorage.setItem("hyperstrike.range.quality", quality); } catch { /* Session only */ }
  }, [quality]);
  const [rangeMap, setRangeMap] = useState<RangeMapId>(arrivalMap);
  const rangeMapInfo = RANGE_MAPS.find((entry) => entry.id === rangeMap) ?? RANGE_MAPS[0];
  const [view, setView] = useState<View>(routeView),
    [range, setRange] = useState(landing),
    [arrival,setArrival] = useState(landing),
    [intro,setIntro] = useState(() => { try { return !localStorage.getItem(welcomeKey); } catch { return true; } }),
    [recovery,setRecovery] = useState(0),
    [entered, setEntered] = useState(false),
    [locked, setLocked] = useState(false),
    // A closing ticket or panel has asked for the pointer and the browser has yet to answer.
    [resuming, setResuming] = useState(false),
    [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<IndexMarket | null>(null),
    [nearby, setNearby] = useState<IndexMarket | null>(null),
    [votes, setVotes] = useState<Record<string, VoteCount>>({});
  const [ammo, setAmmo] = useState({ magazine: 30, reloading: false }),
    [ledger, setLedger] = useState<Ledger>(loadLedger),
    [notice, setNotice] = useState(""),
    [wallet, setWallet] = useState("");
  const paperFamilies = useSyncExternalStore(subscribeFinishes, getCollection).owned.length;
  const paperFee = finishFee(paperFamilies);
  const finishWallet = useFinishWallet(wallet, setWallet, setNotice);
  const [indexDetail, setIndexDetail] = useState<string | null>(null),
    [oracle, setOracle] = useState<{ status: string } | null>(null),
    [canonical, setCanonical] = useState<Canonical>({});
  const indicativeFeed = useIndicativeIndexes();
  const indicative = Object.fromEntries(
    (indicativeFeed?.indexes ?? []).map((i) => [i.indexId, i]),
  );
  const [nativeMarkets, setNativeMarkets] = useState<NativeRecord[]>([]);
  const [nativeSelected, setNativeSelected] = useState<NativeRecord | null>(
    null,
  );
  useEffect(() => {
    const sync = () => {
      setView(routeView());
      setRange(landing());
      setArrival(landing());
      if (landing()) { setEntered(false); setRangeMap(arrivalMap()); }
      const ticker = decodeURIComponent(
        window.location.pathname.split("/")[2] ?? "",
      );
      setIndexDetail(INDEXES.some((i) => i.ticker === ticker) ? ticker : null);
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => {
    let alive = true;
    if (!CHAIN_ENABLED) return;
    const refreshMarkets = () => listMarkets()
      .then((rows) => {
        if (alive && Array.isArray(rows))
          setNativeMarkets(rows.map(decodeNativeRecord));
      })
      .catch(() => {});
    void refreshMarkets();
    const poll = setInterval(refreshMarkets, 30000);
    return () => {
      clearInterval(poll);
      alive = false;
    };
  }, [view]);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(ledger));
  }, [ledger]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 7000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    let live = true;
    if (!CHAIN_ENABLED) {
      setOracle({ status: "NOT ENABLED · STATIC DEMO" });
      return;
    }
    const refresh = async () => {
      try {
        const [o, i] = await latestPrices();
        if (live) {
          setOracle(o);
          setCanonical(
            Object.fromEntries(
              i.flatMap(v => v.latest ? [[v.indexId, {...v.latest, status: v.status}]] : []),
            ),
          );
        }
      } catch {
        if (live) { setOracle({ status: "UNAVAILABLE" }); setCanonical({}); }
      }
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  const portfolio = useMemo<PortfolioDisplayEntry[]>(
    () =>
      ledger.positions.map((p) => {
        const market = demoMarkets.find((m) => m.id === p.marketId);
        return {
          marketName: p.name,
          label: market ? shortLabel(market) : "",
          side: p.side,
          contracts: money(p.tokens),
          amount: money(p.spent),
          entryPrice: (100 * money(p.spent)) / money(p.tokens),
          resolves: market?.resolves ?? "",
        };
      }),
    [ledger.positions],
  );
  // The range shows an index's live markets once it has any, and its paper markets until then.
  // Keyed by address so the scene is rebuilt only when the set of live markets changes.
  const liveKey = nativeMarkets
    .filter((m) => m.definition.tradeCloseTime > Date.now() / 1000)
    .map((m) => m.address)
    .join(",");
  const worldMarkets = useMemo(
    () =>
      rangeMarkets(
        nativeMarkets
          .filter((m) => liveKey.split(",").includes(m.address))
          .flatMap(
            (m) =>
              marketFrom(
                m.definition,
                "CANONICAL",
                m.address as `0x${string}`,
              ) ?? [],
          ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveKey],
  );
  /** Stops play: gives the mouse back, or takes the touch controls down. */
  const freePointer = useCallback(() => {
    document.exitPointerLock?.();
    worldControl.current?.pause();
  }, []);
  // Leaving the range ends play, whichever way it was left.
  useEffect(() => {
    if (!range) { setLocked(false); setReward(null); }
  }, [range]);
  const select = useCallback((market: IndexMarket) => {
    freePointer();
    // A live market is traded from the wallet ticket, never from the paper one.
    if (market.provenance === "CANONICAL") {
      const record = nativeMarkets.find((m) => m.address === market.address);
      if (record) setNativeSelected(record);
      return;
    }
    setManagedSide(undefined);
    setTicketSide(undefined);
    setSelected(market);
  }, [freePointer, nativeMarkets]);
  const onVote = useCallback((market: IndexMarket, side: VoteSide) => {
    setVotes((v) => ({
      ...v,
      [market.id]: {
        ...(v[market.id] ?? zero),
        [side]: (v[market.id]?.[side] ?? 0) + 1,
      },
    }));
  }, []);
  const onAmmo = useCallback(
    (magazine: number, _reserve: number, reloading: boolean) =>
      setAmmo({ magazine, reloading }),
    [],
  );
  const lastLoss = useRef(-Infinity);
  const [unavailable,setUnavailable] = useState(false);
  const onContextLost = useCallback(() => {
    setReady(false);
    setLocked(false);
    setArrival(true);
    const now = performance.now();
    if (now - lastLoss.current < 30000) setUnavailable(true);
    else setRecovery(v => v + 1);
    lastLoss.current = now;
  }, []);
  useEffect(() => { if (locked) { setArrival(false); setEntered(true); } }, [locked]);
  useEffect(() => {
    if (!range || !ready || !arrival || locked) return;
    const choose = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat && !event.defaultPrevented) setArrival(false);
    };
    window.addEventListener("keydown", choose);
    return () => window.removeEventListener("keydown", choose);
  }, [range, ready, arrival, locked]);
  // What the loading screen says: how far along, and what went wrong if anything did. A phone has
  // no console to look in, so a range that cannot start says why on the screen.
  const [loading, setLoading] = useState<{ done: number; total: number } | null>(null),
    [slow, setSlow] = useState(false),
    [fault, setFault] = useState("");
  const [crash, setCrash] = useState("");
  const onProgress = useCallback(
    (done: number, total: number) => setLoading({ done, total }),
    [],
  );
  useEffect(() => {
    setLoading(null);
    setSlow(false);
    setFault("");
    if (!ready) setCrash("");
    if (!range || ready) return;
    const overdue = window.setTimeout(() => setSlow(true), 30_000);
    const heard = (event: ErrorEvent | PromiseRejectionEvent) => {
      const reason: unknown =
        "reason" in event ? event.reason : (event.error ?? event.message);
      setFault(
        String(reason instanceof Error ? reason.message : reason).slice(0, 200),
      );
    };
    window.addEventListener("error", heard);
    window.addEventListener("unhandledrejection", heard);
    return () => {
      window.clearTimeout(overdue);
      window.removeEventListener("error", heard);
      window.removeEventListener("unhandledrejection", heard);
    };
  }, [range, ready, rangeMap]);
  const onReady = useCallback(() => setReady(true), []),
    onEntered = useCallback(() => setEntered(true), []);
  const openTokens = useCallback(() => {
    freePointer();
    setRangePanel("foundry");
  }, [freePointer]);
  const openDevice = useCallback((device:Device) => {
    freePointer();
    setRangePanel(device);
  }, [freePointer]);
  const openChart = useCallback(() => {
    freePointer();
    setRangePanel("chart");
  }, [freePointer]);
  const toggleRange = () => {
    if (!range) prepareModels();
    setMenuOpen(false);
    setRangePanel(null);
    freePointer();
    window.history.pushState({}, "", range ? routes[view] : "/?map="+rangeMap);
    setArrival(!range);
    setRange((v) => !v);
    if (!range) { setEntered(false); setReady(false); }
  };
  const openTicket = (market: IndexMarket, side?: VoteSide) => {
    setManagedSide(undefined);
    setTicketSide(side);
    setSelected(market);
  };
  const nav = (v: View) => {
    if (portfolioTab === "Sports demo") setPortfolioTab("Paper");
    setMenuOpen(false);
    setRangePanel(null);
    window.history.pushState({}, "", routes[v]);
    freePointer();
    setRange(false);
    setSelected(null);
    setView(v);
    setIndexDetail(null);
    window.scrollTo(0, 0);
  };
  const openIndex = (ticker: string | null) => {
    window.scrollTo(0, 0);
    setView("Indexes");
    setRange(false);
    setIndexDetail(ticker);
    window.history.pushState(
      {},
      "",
      ticker ? `/indexes/${ticker}` : "/indexes",
    );
  };
  /**
   * Starts or resumes play: the range captures the mouse or, on a touch screen, puts up its
   * controls. It has to be called from a click or a tap, which is what a browser asks for.
   * Quiet retries after closing an in-game panel can fall back to the pause screen.
   */
  const capture = (quiet = false) => {
    void worldControl.current?.engage().catch(() => {
      if (!quiet)
        setNotice(
          "This browser could not capture the mouse. Open the range in a regular browser window to use first-person controls.",
        );
    });
  };
  /**
   * Closing a ticket or a panel goes straight back to play once the player has deployed, instead
   * of stopping at the pause screen, whichever way it was closed. `quiet` is for Escape: a browser
   * hands the pointer back on a click, and on Escape only where the range itself let go of it (a
   * panel opened from the pause screen was reached by the player's own Escape). Where it is
   * refused, the pause screen comes back with RESUME and nothing is reported.
   */
  const backToPlay = (quiet = false) => {
    setResuming(true);
    capture(quiet);
  };
  const resumeRange = (quiet = false) => {
    if (range && entered) backToPlay(quiet);
  };
  // The browser hands the pointer over a moment after it is asked. The pause screen stays down
  // for that moment rather than flashing up between the panel and play; an answer that has not
  // come by then is a refusal, and the pause screen is where that leaves the player.
  useEffect(() => {
    if (!resuming) return;
    if (locked || !range) {
      setResuming(false);
      return;
    }
    const timer = window.setTimeout(() => setResuming(false), 400);
    return () => window.clearTimeout(timer);
  }, [resuming, locked, range]);
  const connect = async () => {
    try {
      setWallet(await (await signer()).getAddress());
      finishWallet.refresh();
      return true;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Connection failed");
      return false;
    }
  };
  const transact = (
    market: IndexMarket,
    side: VoteSide,
    action: "BUY" | "SELL",
    amount: bigint,
  ) => {
    const tape = ledger.reserves[market.id] ?? {
      yes: "5000000000",
      no: "5000000000",
    };
    const id = `${market.id}:${side}`,
      position = ledger.positions.find((p) => p.id === id);
    let next: Ledger;
    if (Date.now() / 1000 >= market.definition.tradeCloseTime)
      throw new Error(
        "This market has closed. Reload to see the next canonical expiry.",
      );
    if (action === "BUY") {
      if (amount > BigInt(ledger.balance))
        throw new Error("Insufficient paper balance");
      const q = quoteBuy(BigInt(tape.yes), BigInt(tape.no), side, amount, paperFee.bps);
      const updated: Position = {
        id,
        marketId: market.id,
        name: market.name,
        side,
        tokens: (
          (position ? BigInt(position.tokens) : 0n) + q.tokens
        ).toString(),
        spent: ((position ? BigInt(position.spent) : 0n) + amount).toString(),
        createdAt: Date.now(),
      };
      next = {
        ...ledger,
        balance: (BigInt(ledger.balance) - amount).toString(),
        reserves: {
          ...ledger.reserves,
          [market.id]: { yes: q.yes.toString(), no: q.no.toString() },
        },
        positions: [updated, ...ledger.positions.filter((p) => p.id !== id)],
      };
    } else {
      if (!position || amount > BigInt(position.tokens))
        throw new Error("Insufficient outcome tokens");
      const q = quoteSell(BigInt(tape.yes), BigInt(tape.no), side, amount, paperFee.bps);
      const remaining = BigInt(position.tokens) - amount;
      next = {
        ...ledger,
        balance: (BigInt(ledger.balance) + q.collateral).toString(),
        reserves: {
          ...ledger.reserves,
          [market.id]: { yes: q.yes.toString(), no: q.no.toString() },
        },
        positions: ledger.positions.flatMap((p) =>
          p.id !== id
            ? [p]
            : remaining
              ? [
                  {
                    ...p,
                    tokens: remaining.toString(),
                    spent: (
                      (BigInt(p.spent) * remaining) /
                      BigInt(p.tokens)
                    ).toString(),
                  },
                ]
              : [],
        ),
      };
    }
    setLedger({
      ...next,
      events: [
        {
          at: Date.now(),
          label: `${action} ${side} · ${market.name} · ${human(money(amount))} ${action === "BUY" ? "paper USD" : "tokens"}`,
        },
        ...ledger.events,
      ].slice(0, 100),
    });
    setVotes((v) => ({
      ...v,
      [market.id]: { ...(v[market.id] ?? zero), [side]: 0 },
    }));
    if (!range) setSelected(null);
    setNotice("Paper trade saved to your portfolio.");
  };
  const step = (delta: number) =>
    setSlide(
      (i) => (i + delta + featuredMarkets.length) % featuredMarkets.length,
    );
  const spotlightMarkets = featuredMarkets.map(
    (first) =>
      demoMarkets.find(
        (m) =>
          m.name === first.name &&
          m.definition.tradeCloseTime > Date.now() / 1000,
      ) ?? first,
  );
  const focusMarket = spotlightMarkets[slide];
  const [lead, condition] = focusMarket.question.split(focusMarket.name);
  const indexPrediction = spotlightMarkets.find(
    (m) =>
      m.name === indexDetail && m.definition.tradeCloseTime > Date.now() / 1000,
  );
  const showPaper = () => {
    setPortfolioTab("Paper");
    setNotice("");
    nav("Portfolio");
  };
  const outcomes = (market: IndexMarket) => {
    if (Date.now() / 1000 >= market.definition.tradeCloseTime)
      return (
        <button className="desk-link" onClick={() => openIndex(market.name)}>
          Closed · See index ↗
        </button>
      );
    const yes = probability(ledger.reserves[market.id]);
    return (
      <div className="market-sides">
        {(["YES", "NO"] as const).map((side) => {
          const cents = side === "YES" ? yes : 100 - yes;
          return (
            <button
              key={side}
              className={side.toLowerCase()}
              aria-label={`Buy ${side} at ${cents} cents · ${market.question}`}
              onClick={() => openTicket(market, side)}
            >
              <span>BUY {side}</span>
              <b>{cents}¢</b>
            </button>
          );
        })}
      </div>
    );
  };
  const rangePerformance = (
    <RangePerformance
      quality={quality}
      onQuality={(q) => {
        setReady(false);
        setQuality(q);
      }}
    />
  );
  return (
    <main
      className={`native-app ${range ? "in-range" : ""} ${range && touch ? "touch-range" : ""} ${range && ready && locked ? "is-playing" : ""}`}
    >
      <header className="native-header">
        <button
          className="native-brand"
          onClick={() => nav("Markets")}
          aria-label="HyperStrike home"
        >
          <img src="/brand/hyperstrike-mark.png" alt="" />
          <span>
            HYPER<span>STRIKE</span>
          </span>
        </button>
        <nav aria-label="Primary">
          {[...PRIMARY, ...SECONDARY].map((v, i) => (
            <button
              key={v}
              className={`${!range && view === v ? "active" : ""} ${i >= PRIMARY.length ? "minor" : ""} ${i === PRIMARY.length ? "minor-first" : ""}`}
              aria-current={!range && view === v ? "page" : undefined}
              onClick={() =>
                range && v === "HSX / STRIKE" ? openTokens() : nav(v)
              }
            >
              {i < PRIMARY.length && <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d={["M3 18L9 10L14 14L21 5M14 5H21V12","M4 20V12H8V20ZM10 20V4H14V20ZM16 20V8H20V20Z","M3 7H21V20H3ZM8 7V4H16V7M3 12H21M10 12V14H14V12"][i]}/>
              </svg>}
              {v}
              {v === "Portfolio" && ledger.positions.length > 0 && (
                <span className="nav-count">{ledger.positions.length}</span>
              )}
            </button>
          ))}
        </nav>
        <button
          className={`range-toggle ${range ? "active" : ""}`}
          onPointerEnter={warmRange}
          onFocus={warmRange}
          onClick={toggleRange}
        >
          <span className="reticle" aria-hidden="true" />
          {range ? "EXIT RANGE" : "ENTER RANGE"}
        </button>
        <button
          className={`native-wallet ${wallet ? "connected" : ""}`}
          onClick={() => void connect()}
        >
          {wallet ? wallet.slice(0, 6) + "…" + wallet.slice(-4) : "CONNECT"}
        </button>
      </header>
      {!range && view !== "Sports demo" && (
        <div className="market-bar">
          <span className="market-bar-mode">
            <i /> INDEX ALPHA <b>/</b> PAPER SANDBOX
          </span>
          <div className="ticker-strip">
            {INDEXES.map((i) => (
              <button
                key={i.ticker}
                className={indexDetail === i.ticker ? "active" : ""}
                onClick={() => openIndex(i.ticker)}
                title={`Indicative · ${indicative[i.indexId]?.status ?? "connecting"} · not for settlement`}
              >
                <strong>{i.ticker.replace("HS-", "")}</strong>
                <span>{previewValue(indicative[i.indexId])}</span>
                <em data-trend={trendOf(indicative[i.indexId])}>
                  {changeLabel(indicative[i.indexId])}
                </em>
                <Spark index={indicative[i.indexId]} />
              </button>
            ))}
          </div>
          <button className="market-bar-oracle" onClick={() => nav("Indexes")}>
            ORACLE {oracle?.status ?? "CONNECTING"} ↗
          </button>
        </div>
      )}
      {range ? (
        <>
          <Suspense
            fallback={<div className="range-loading">Preparing the range…</div>}
          >
            <RangeBoundary retry={`${rangeMap}/${quality}`} onFault={setCrash}>
            <World key={recovery}
              quality={quality}
              map={rangeMap}
              markets={worldMarkets}
              quotes={indicativeFeed?.indexes}
              onSelect={select}
              onReward={setReward}
              onProximity={setNearby}
              onRoomAction={setRoomAction}
              onDevice={openDevice}
              presenting={arrival && !locked}
              entered={entered}
              onEntered={onEntered}
              onLockChange={setLocked}
              onAmmoChange={onAmmo}
              onVote={onVote}
              votes={votes}
              portfolio={portfolio}
              onFurnace={openTokens}
              onFurnaceProximity={setNearFurnace}
              onChart={openChart}
              onChartProximity={setNearChart}
              onReady={onReady}
              onProgress={onProgress}
              control={worldControl}
              onContextLost={onContextLost}
              onStartError={setCrash}
            />
            </RangeBoundary>
          </Suspense>
          {!ready && (
            <div className="range-loading" role="status">
              {unavailable || crash ? (
                <>
                  <strong>THE RANGE COULD NOT START</strong>
                  <span>{crash || "Graphics interrupted twice. Reload to reconnect."}</span>
                  <button onClick={()=>location.reload()}>Reload range</button><button onClick={()=>nav("Markets")}>View markets</button>
                </>
              ) : (
                <>
                  <strong>LOADING {rangeMapInfo.name}</strong>
                  <span>
                    {loading && loading.done === loading.total
                      ? "PREPARING LIGHTING AND SHADERS"
                      : loading ? `${loading.done} / ${loading.total} ASSETS`
                      : "MATERIALS / LIGHTING / VIEWMODEL"}
                  </span>
                  {slow && (
                    <small>
                      {fault
                        ? `Still loading. Last error: ${fault}`
                        : "Still loading. A slow connection can take a minute."}
                    </small>
                  )}
                </>
              )}
            </div>
          )}
          <div className="range-tag" hidden={arrival}>
            RANGE {rangeMapInfo.code} <span>{rangeMapInfo.name} · INDEX MARKET SANDBOX</span>
          </div>
          {reward && (
            <FinishReveal
              key={reward.at}
              event={reward}
              account={finishWallet}
              connect={connect}
              resume={() => { setReward(null); backToPlay(); }}
              brief={() => setReward(null)}
            />
          )}
          {ready && !reward && !locked && !selected && !nativeSelected && !rangePanel && !resuming ? (
            arrival ? <section className={"arrival"+(intro?" first":"")} aria-label="Enter range">
              <small>HYPERSTRIKE　 /　 RANGE {rangeMapInfo.code}</small>
              <h1>{rangeMapInfo.name}</h1>
              {intro && <p>Predict CS2 skin prices by shooting <b>YES</b> or <b>NO</b>. Hit all eight challenge targets to unlock a finish.</p>}
              <div><button className="range-enter" onClick={()=>{
                try { localStorage.setItem(welcomeKey,"1"); } catch { /* private browsing */ }
                setIntro(false); capture();
              }}>{touch ? "Tap to play" : "Click to play"}</button>
              <button onClick={()=>setArrival(false)}>Choose range</button>
              <button onClick={()=>nav("Markets")}>Markets</button></div>
              <aside>{touch ? "Drag to aim · Left stick to move · Ranges to switch" : <><kbd>ESC</kbd> Switch ranges　 ·　 WASD Move　 ·　 E Interact</>}</aside>
            </section> :
            <RangeLobby
              account={finishWallet}
              connect={connect}
              current={rangeMap}
              entered={entered}
              touch={touch}
              onDeploy={() => entered ? capture() : setArrival(true)}
              onLoad={(id) => {
                setEntered(false);
                setArrival(true);
                history.replaceState({}, "", "/?map="+id);
                storeRangeMap(id);
                setReady(false);
                setRangeMap(id);
              }}
              onFoundry={openTokens}
              onChart={openChart}
              tools={rangePerformance}
            />
          ) : (
            rangePerformance
          )}
          {rangePanel && (
            <RangeOverlay
              title={
                rangePanel === "sound" ? "AUDIO MONITOR" : rangePanel === "optics" ? "SPOTTING SCOPE" : rangePanel === "finishes" ? "FINISH LAB" : rangePanel === "foundry" ? "STRIKE FOUNDRY" : "HSX MARKET TAPE"
              }
              onClose={() => {
                setRangePanel(null);
                resumeRange();
              }}
              onEscape={() => {
                setRangePanel(null);
                resumeRange(true);
              }}
              onResume={() => {
                setRangePanel(null);
                backToPlay();
              }}
            >
              {rangePanel !== "foundry" && rangePanel !== "chart" ? <DevicePanel device={rangePanel} id={rangeMap} account={finishWallet}
                connect={connect} ready={ready} quality={quality}
                change={(mode) => { setReady(false); setQuality(mode); }} /> : rangePanel === "foundry" ? <StrikePanel /> : <HsxChartPanel />}
            </RangeOverlay>
          )}
          {ready && locked && !selected && (
            <>
              {!touch && !reward && <div className="range-switch-hint"><kbd>ESC</kbd> Ranges</div>}
              <div className="native-crosshair">
                <i />
                <i />
              </div>
              {touch && (roomAction || nearFurnace || nearChart || nearby) ? (
                // On a touch screen the prompt is the button.
                <button
                  className="range-interact is-touch"
                  onPointerDown={() => worldControl.current?.use()}
                >
                  <kbd>TAP</kbd>{" "}
                  {roomAction ?? (nearFurnace
                    ? "OPEN STRIKE FOUNDRY"
                    : nearChart
                      ? "EXPAND HSX CHART"
                      : `REVIEW ${nearby?.name} ${nearby ? shortLabel(nearby) : ""}`)}
                </button>
              ) : (
                <div className="range-interact desktop-review">
                  {roomAction ? (
                    <><kbd>E</kbd> {roomAction}</>
                  ) : nearFurnace ? (
                    <>
                      <kbd>E</kbd> OPEN STRIKE FOUNDRY
                    </>
                  ) : nearChart ? (
                    <>
                      <kbd>E</kbd> EXPAND HSX CHART
                    </>
                  ) : nearby ? (
                    <>
                      <kbd>E</kbd> REVIEW {nearby.name} {shortLabel(nearby)}
                    </>
                  ) : (
                    "Aim at YES or NO. One hit stages one contract."
                  )}
                </div>
              )}
            </>
          )}
          {!arrival && <div className="range-bottom">
            <span>NO ORDER IS SENT UNTIL YOU REVIEW AND CONFIRM</span>
            <strong>
              {ammo.reloading ? "RELOADING" : `${ammo.magazine} / ∞`}
            </strong>
          </div>}
        </>
      ) : view === "Sports demo" ? (
        <Suspense
          fallback={<div className="native-content">Opening sports demo…</div>}
        >
          <SportsDemo
            onBack={() => nav("Markets")}
            onPortfolio={() => {
              nav("Portfolio");
              setPortfolioTab("Sports demo");
            }}
          />
        </Suspense>
      ) : (
        <div className="native-content">
          {view === "Markets" && (
            <>
              {nativeMarkets.length > 0 && (
                <section className="native-live-markets">
                  <div className="section-heading">
                    <h2>Native markets</h2>
                    <span className="sandbox-label">
                      HYPEREVM · REAL COLLATERAL
                    </span>
                  </div>
                  <div className="native-market-grid">
                    {nativeMarkets.map((m) => (
                      <button
                        key={m.address}
                        className="native-market"
                        onClick={() => setNativeSelected(m)}
                      >
                        <span className="overline">
                          CANONICAL INDEX / NATIVE
                        </span>
                        <h3>{m.question}</h3>
                        <MarketProgress definition={m.definition} index={indicative[m.definition.indexId]}/>
                        <p>
                          {new Date(
                            m.definition.resolutionTime * 1000,
                          ).toLocaleString()}{" "}
                          · Review market ↗
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <section className="spotlight" aria-label="Featured prediction">
                <IndexArtwork ticker={focusMarket.name} />
                <div className="spot-copy">
                  <div className="desk-label">
                    Featured prediction <span>Paper USD</span>
                  </div>
                  <h1 aria-live="polite">
                    {lead}
                    <em>{focusMarket.name}</em>
                    {condition}
                  </h1>
                  <button
                    className="desk-link"
                    onClick={() => openIndex(focusMarket.name)}
                  >
                    {focusMarket.condition} ↗
                  </button>
                  <MarketProgress
                    definition={focusMarket.definition}
                    index={indicative[focusMarket.definition.indexId]}
                  />
                  {outcomes(focusMarket)}
                </div>
                <div className="spot-controls">
                  <button
                    aria-label="Previous prediction"
                    onClick={() => step(-1)}
                  >
                    ←
                  </button>
                  <span>
                    0{slide + 1} / 0{featuredMarkets.length}
                  </span>
                  <button aria-label="Next prediction" onClick={() => step(1)}>
                    →
                  </button>
                </div>
              </section>
              <div className="prediction-layout">
                <section className="prediction-book">
                  <header>
                    <h2>Prediction markets</h2>
                    <span>Simulated prices</span>
                  </header>
                  <div
                    className="desk-filters"
                    role="group"
                    aria-label="Filter by index"
                  >
                    {["ALL", ...INDEXES.map((i) => i.ticker)].map((t) => (
                      <button
                        key={t}
                        aria-pressed={marketFilter === t}
                        onClick={() => setMarketFilter(t)}
                      >
                        {t === "ALL" ? "All markets" : t.replace("HS-", "")}
                      </button>
                    ))}
                  </div>
                  {demoMarkets
                    .filter(
                      (m) => marketFilter === "ALL" || marketFilter === m.name,
                    )
                    .map((m) => (
                      <article key={m.id} className="prediction-row">
                        <button
                          className="row-question"
                          onClick={() =>
                            Date.now() / 1000 >= m.definition.tradeCloseTime
                              ? openIndex(m.name)
                              : openTicket(m)
                          }
                        >
                          <IndexArtwork ticker={m.name} />
                          <span>
                            <strong>{m.question}</strong>
                            <small>
                              {m.resolves} ·{" "}
                              {closesIn(m.definition.tradeCloseTime) ===
                              "CLOSED"
                                ? "Closed"
                                : "Closes in " +
                                  closesIn(m.definition.tradeCloseTime)}
                            </small>
                          </span>
                        </button>
                        {outcomes(m)}
                      </article>
                    ))}
                </section>
                <aside className="desk-rail">
                  <section>
                    <div className="desk-label">Paper portfolio</div>
                    <h2>${human(money(ledger.balance))}</h2>
                    <p>
                      Available USD · {ledger.positions.length} open positions
                    </p>
                    <button className="desk-link" onClick={showPaper}>
                      View portfolio →
                    </button>
                  </section>
                  <section className="desk-range">
                    <div className="desk-label">Range mode</div>
                    <h2>Take aim</h2>
                    <p>
                      Shoot YES or NO to stage a prediction. Review your order
                      before confirming.
                    </p>
                    <button className="desk-link" onClick={toggleRange}>
                      Enter range →
                    </button>
                  </section>
                  <section>
                    <div className="desk-label">How it works</div>
                    <p>
                      Each contract pays $1 if your side wins and $0 otherwise.
                      These paper trades use simulated funds and do not settle
                      onchain.
                    </p>
                    <button
                      className="desk-link"
                      onClick={() => nav("Indexes")}
                    >
                      Explore the indexes ↗
                    </button>
                  </section>
                </aside>
              </div>
            </>
          )}
          {view === "Indexes" && (
            <>
              <div
                className="page-intro"
                style={
                  indexDetail
                    ? {
                        backgroundImage: `linear-gradient(90deg, #0b1619 20%, #0b1619e8 43%, #0b161926), url(/indexes/${indexDetail.replace("HS-", "").toLowerCase()}.png)`,
                      }
                    : undefined
                }
              >
                <span className="overline">CS2 MARKET DATA</span>
                <h1>{indexDetail ?? "Skin indexes"}</h1>
                <p>
                  Each index tracks a group of skins or cases. Compare how their
                  asking prices moved over the same period.
                </p>
                <button
                  className="desk-link"
                  onClick={() =>
                    indexPrediction
                      ? openTicket(indexPrediction)
                      : nav("Markets")
                  }
                >
                  {indexPrediction
                    ? "Review paper prediction · " + indexPrediction.name
                    : "Browse predictions"}{" "}
                  →
                </button>
              </div>
              <section className="index-sources">
                <strong>Price sources {indicativeFeed?.venues?.length ? `· ${indicativeFeed.venues.filter(v=>v.ok).length}/${indicativeFeed.venues.length} responded at last update` : ""}</strong>
                <div>{indicativeFeed?.venues?.map(v => (
                  <span key={v.id} data-ok={v.ok}>{v.label}{v.ok ? "" : " · unavailable"}</span>
                )) ?? "Waiting for venue data"}</div>
                <details>
                  <summary>How prices, basket dates and returns work</summary>
                  <p>The basket date records which items count, how much each one counts and each marketplace’s starting ask. Prices keep updating. A new basket picks up at the old index level.</p>
                  <p>Each marketplace is measured against its own starting ask. After removing outliers we need at least three direct sources per item. We take a median weighted by listing depth, with a 40% limit per source. These are asking prices, not completed sales.</p>
                  <p>At a 2% starting weight, a 10% rise in one skin adds 0.2% to the starting index if everything else stays still. The 24H return compares the latest reading with one day earlier, regardless of the basket date.</p>
                  <a href="/data/launch-baskets.csv" download>Download the December 28, 2026 launch weights and opening asks (CSV)</a>
                </details>
              </section>
              <IndexBoard indexes={indicativeFeed?.indexes??[]} detail={!!indexDetail}>
              {indexDetail ? (
                <IndexDetail
                  ticker={indexDetail}
                  onBack={() => openIndex(null)}
                  canonical={canonical}
                  indicative={
                    indicative[
                      INDEXES.find((i) => i.ticker === indexDetail)!.indexId
                    ]
                  }
                />
              ) : (
                <div className="index-grid">
                  {INDEXES.map((i) => (
                    <button
                      className="index-detail-card"
                      data-index={i.ticker}
                      key={i.ticker}
                      onClick={() => openIndex(i.ticker)}
                    >
                      <div>
                        <IndexBadge ticker={i.ticker} />
                        <span>{i.count} CONSTITUENTS</span>
                      </div>
                      <h2>{i.name}</h2>
                      <IndexArtwork ticker={i.ticker} />
                      <p>
                        {i.ticker === "HS-BLUE20"
                          ? "Twenty premium weapon skins, one wear per skin. Equal weight, multi-venue pricing."
                          : i.ticker === "HS-CASE20"
                            ? "Twenty seasoned cases priced above $1. Equal weight, multi-venue pricing."
                            : i.ticker === "HS-KNIFE20"
                              ? "Twenty knives ranked by traded volume, at most two per family. Equal weight."
                              : i.ticker === "HS-GLOVE10"
                                ? "Ten gloves ranked by traded volume, at most two per family. Equal weight."
                                : "Fifty constituents across knives, gloves, weapon skins, cases and premium weapons."}
                      </p>
                      <PreviewSummary index={indicative[i.indexId]} />
                      <small>
                        EXPLORE BASKET & METHODOLOGY <b>↗</b>
                      </small>
                    </button>
                  ))}
                </div>
              )}
              </IndexBoard>
            </>
          )}
          {view === "Create" && (
            <CreatorForm canonical={canonical} onNotice={setNotice} />
          )}
          {view === "Portfolio" && (
            <>
              <div className="page-intro portfolio-intro">
                <span className="overline">POSITIONS &amp; HISTORY</span>
                <h1>Portfolio</h1>
                <button className="desk-link" onClick={()=>nav("Markets")}>Browse predictions →</button>
              </div>
              <div className="portfolio-tabs" aria-label="Portfolio ledgers">
                {(["Paper", "Onchain", "Sports demo", "Archive"] as const)
                  .filter(t => t !== "Sports demo" || t === portfolioTab).map(
                  (t) => (
                    <button
                      key={t}
                      aria-pressed={portfolioTab === t}
                      onClick={() => setPortfolioTab(t)}
                    >
                      {t}
                      {t === "Paper" && <span>{ledger.positions.length}</span>}
                    </button>
                  ),
                )}
                <span className="ledger-status">
                  {portfolioTab === "Onchain"
                    ? "WALLET-VERIFIED HOLDINGS"
                    : "LOCAL RECORDS · NO REAL FUNDS"}
                </span>
              </div>
              {portfolioTab === "Onchain" && (
                <NativePortfolio
                  records={nativeMarkets}
                  onSelect={setNativeSelected}
                  onNotice={setNotice}
                />
              )}
              {portfolioTab === "Paper" && (
                <PaperPortfolio
                  feeBps={paperFee.bps}
                  {...ledger}
                  onSelect={(m, side) => {
                    setManagedSide(side);
                    setSelected(m);
                  }}
                  onExplore={() => nav("Markets")}
                />
              )}
              {portfolioTab === "Sports demo" && (
                <SportsDemoRecords onPlay={() => nav("Sports demo")} />
              )}
              {portfolioTab === "Archive" && <LegacyArchive />}
            </>
          )}
          {view === "Creators" && (
            <>
              <div className="page-intro">
                <span className="overline">
                  BUILD THE MARKET. EARN YOUR SHARE.
                </span>
                <h1>
                  Conviction
                  <br />
                  creates liquidity.
                </h1>
                <p>
                  Creators choose a canonical index slot, burn one STRIKE and
                  seed liquidity. The oracle controls settlement. You earn 30%
                  of trading fees.
                </p>
              </div>
              <div className="creator-steps">
                {[
                  [
                    "01",
                    "Find the opening",
                    "Choose an index, direction, fixed index level and expiry.",
                  ],
                  [
                    "02",
                    "Commit capacity",
                    "Mint STRIKE with HSX and HYPE. Claim a slot for one STRIKE.",
                  ],
                  [
                    "03",
                    "Let the market work",
                    "Earn 30% of trading fees after skin discounts. Claim accrued fees independently of trading pauses.",
                  ],
                ].map(([n, t, p]) => (
                  <section key={n}>
                    <b>{n}</b>
                    <h2>{t}</h2>
                    <p>{p}</p>
                  </section>
                ))}
              </div>
              <button className="primary" onClick={() => nav("Create")}>
                EXPLORE YOUR FIRST MARKET ↗
              </button>
              <div className="empty-state">
                <NativePortfolio
                  creatorOnly
                  records={nativeMarkets}
                  onSelect={setNativeSelected}
                  onNotice={setNotice}
                />
              </div>
            </>
          )}
          {view === "HSX / STRIKE" && <StrikePanel />}
          <footer className="native-footer">
            <span>
              HYPERSTRIKE <b>© {new Date().getFullYear()}</b>
            </span>
            <nav aria-label="Footer">
              {[...PRIMARY, ...SECONDARY].map((v) => (
                <button key={v} onClick={() => nav(v)}>
                  {v}
                </button>
              ))}
            </nav>
            <span>HYPEREVM / NATIVE MARKETS / INDEX ALPHA</span>
            <span>BUILT FOR THE CS2 ECONOMY.</span>
          </footer>
        </div>
      )}
      {!range && (
        <>
          {menuOpen && (
            <div className="more-sheet" onClick={() => setMenuOpen(false)}>
              <div
                role="dialog"
                aria-label="More"
                onClick={(e) => e.stopPropagation()}
              >
                {SECONDARY.map((v) => (
                  <button
                    key={v}
                    className={view === v ? "active" : ""}
                    onClick={() => nav(v)}
                  >
                    {v} <span>→</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <nav className="tab-bar" aria-label="Sections">
            {PRIMARY.slice(0, 2).map((v) => (
              <button
                key={v}
                className={!menuOpen && view === v ? "active" : ""}
                onClick={() => nav(v)}
              >
                <i className={`tab-icon tab-${v.toLowerCase()}`} />
                {v}
              </button>
            ))}
            <button className="tab-range" onPointerEnter={warmRange} onFocus={warmRange} onClick={toggleRange}>
              <span className="reticle" aria-hidden="true" />
              Range
            </button>
            <button
              className={!menuOpen && view === "Portfolio" ? "active" : ""}
              onClick={() => nav("Portfolio")}
            >
              <i className="tab-icon tab-portfolio" />
              Portfolio
            </button>
            <button
              className={
                menuOpen || SECONDARY.includes(view) ? "active" : ""
              }
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <i className="tab-icon tab-more" />
              More
            </button>
          </nav>
        </>
      )}
      {selected && (
        <TradeTicket
          key={selected.id}
          familyCount={paperFamilies}
          market={selected}
          index={indicative[selected.definition.indexId]}
          initialSide={managedSide ?? ticketSide}
          initialAction={managedSide ? "SELL" : "BUY"}
          votes={votes[selected.id] ?? zero}
          tape={
            ledger.reserves[selected.id] ?? {
              yes: "5000000000",
              no: "5000000000",
            }
          }
          positions={ledger.positions}
          onClose={() => {
            setSelected(null);
            setManagedSide(undefined);
            resumeRange(true);
          }}
          onDismiss={() => {
            setSelected(null);
            setManagedSide(undefined);
            resumeRange();
          }}
          onTrade={transact}
        />
      )}
      {nativeSelected && (
        <NativeTicket
          record={nativeSelected}
          index={indicative[nativeSelected.definition.indexId]}
          onClose={() => {
            setNativeSelected(null);
            resumeRange();
          }}
          onNotice={setNotice}
        />
      )}
      {notice && (
        <div className="native-toast" role="status">
          {notice}
          {notice === "Paper trade saved to your portfolio." && !range && (
            <button className="desk-link" onClick={showPaper}>View portfolio →</button>
          )}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            ×
          </button>
        </div>
      )}
    </main>
  );
}
