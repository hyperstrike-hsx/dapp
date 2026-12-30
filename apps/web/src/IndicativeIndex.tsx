import {
  createContext,
  useContext,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { INDEXES } from "./markets";
import { API_ENABLED, INDEX_FEED_URL } from "./dataMode";
import {
  type IndexPoint,
  ageIndicativeFeed,
  WINDOWS,
  performanceWindow,
  type IndexWindow,
  isPreview,
  priorHistory,
  INDEX_BASE_AT,
} from "@hyperstrike/market-types";
import type {
  IndicativeFeed,
  IndicativeIndex,
} from "@hyperstrike/market-types";

export function useIndicativeIndexes() {
  const [feed, setFeed] = useState<IndicativeFeed | null>(null);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch(INDEX_FEED_URL, {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(20000),
          ]),
        });
        if (!response.ok) throw Error("Feed unavailable");
        const next = (await response.json()) as IndicativeFeed;
        if (!Array.isArray(next.indexes) || typeof next.source !== "string")
          throw Error("Invalid feed");
        if (alive) setFeed(ageIndicativeFeed(next));
      } catch {
        if (alive)
          setFeed((previous) =>
            previous
              ? {
                  ...previous,
                  error: "Connection lost. Last values are not current quotes.",
                  indexes: previous.indexes.map((i) => ({
                    ...i,
                    status: i.value === null ? "UNAVAILABLE" : "STALE",
                  })),
                }
              : {
                  source: "",
                  sourceUrl: "",
                  currency: "USD",
                  methodology: "HS-MVA-2",
                  checkedAt: Math.floor(Date.now() / 1000),
                  error: "Price API unavailable.",
                  indexes: INDEXES.map((i) => ({
                    ticker: i.ticker,
                    indexId: i.indexId,
                    provenance: "INDICATIVE",
                    settlementEligible: false,
                    status: "UNAVAILABLE",
                    value: null,
                    baseAt: null,
                    observedAt: null,
                    coverage: 0,
                    count: i.count,
                    constituents: [],
                    history: [],
                  })),
                },
          );
      }
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      alive = false;
      controller.abort();
      clearInterval(timer);
    };
  }, []);
  return feed ? ageIndicativeFeed(feed) : null;
}
export const previewValue = (index?: IndicativeIndex) =>
  index?.value == null
    ? "—"
    : index.value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
const timestamp = (time: number | null) =>
  time ? new Date(time * 1000).toLocaleString() : "Not available";
export const boardNote = (indexes: IndicativeIndex[]) =>
  [
    indexes.some(isPreview) ? "PREVIEW" : "INDICATIVE",
    indexes.some((i) => i.status !== "OK") ? "STALE" : "24H",
  ].join(" · ");
const change = (index?: IndicativeIndex, period: IndexWindow = "24H") =>
  index?.value == null ? null : performanceWindow(index.history, period).change;
const trend = (v: number | null) =>
  v == null || Math.abs(v) < 0.005 ? "flat" : v > 0 ? "up" : "down";
export const trendOf = (i?: IndicativeIndex) => trend(change(i));
export const percent = (v: number | null) =>
  v == null
    ? "—"
    : (v > 0.004999 ? "+" : "") + (Math.round(v * 100) / 100).toFixed(2) + "%";
export const changeLabel = (i?: IndicativeIndex) =>
  percent(change(i)) + " 24H" + (i?.status === "STALE" ? " · STALE" : "");

type View = { period: IndexWindow; relative: boolean };
const defaultView: View = { period: "24H", relative: false };
const ChartSettings = createContext(defaultView);
export function IndexBoard({
  indexes,
  detail,
  onIndex,
  children,
}: {
  indexes: IndicativeIndex[];
  detail: string | null;
  onIndex: (ticker: string) => void;
  children: ReactNode;
}) {
  const [period, setPeriod] = useState<IndexWindow>("ALL");
  const [relative, setRelative] = useState(false);
  const rows = indexes
    .map((i) => ({ i, rate: change(i, period) }))
    .sort((a, b) => (b.rate ?? -Infinity) - (a.rate ?? -Infinity));
  const showLast = rows.length > 0 && rows.every((r) => r.rate === null);
  const peak = Math.max(0.01, ...rows.map(({ rate }) => Math.abs(rate ?? 0)));
  const columns: IndexWindow[] = ["24H", "7D", "30D", "1Y"];
  return (
    <ChartSettings.Provider value={{ period, relative }}>
      <section className="analytics">
        <div className="basket-picker">
          {INDEXES.map((i) => (
            <button
              key={i.ticker}
              aria-pressed={(detail ?? INDEXES[0].ticker) === i.ticker}
              onClick={() => onIndex(i.ticker)}
            >
              <img
                alt=""
                src={`/indexes/${i.ticker.slice(3).toLowerCase()}.png`}
              />
              {i.ticker.slice(3)}
            </button>
          ))}
        </div>
        <div className="index-controls">
          <div role="group" aria-label="Time window">
            {WINDOWS.map((p) => (
              <button
                type="button"
                key={p}
                aria-pressed={p === period}
                onClick={() => setPeriod(p)}
              >
                {p}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Chart units">
            {["Price", "Performance %"].map((unit, k) => (
              <button
                type="button"
                key={unit}
                aria-pressed={relative === !!k}
                onClick={() => setRelative(!!k)}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>
        <PreviewSummary
          interactive
          index={indexes.find(
            (i) => i.ticker === (detail ?? INDEXES[0].ticker),
          )}
        />
      </section>
      <small>
        Returns roll from the latest quote. A dash means there’s no reliable
        comparison for that period. Prices move between basket updates.
      </small>
      {!detail && (
        <div className="index-ranks">
          <table>
            <thead>
              <tr>
                <th>Index</th>
                <th>Price · pts</th>
                {columns.map((p) => (
                  <th key={p} data-active={period === p}>
                    {p}
                  </th>
                ))}
                <th>{showLast ? "Last move" : period + " ranking"}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ i, rate }) => (
                <tr key={i.indexId}>
                  <th>
                    <button
                      className="desk-link"
                      onClick={() => onIndex(i.ticker)}
                    >
                      {i.ticker} ↗
                    </button>
                    {i.status !== "OK" && <small> · {i.status}</small>}
                  </th>
                  <td>{previewValue(i)}</td>
                  {columns.map((p) => {
                    const v = change(i, p);
                    return (
                      <td
                        key={p}
                        data-active={period === p}
                        data-trend={trend(v)}
                      >
                        {percent(v)}
                      </td>
                    );
                  })}
                  {showLast ? (
                    <LastMove index={i} />
                  ) : (
                    <td data-trend={trend(rate)}>
                      <span className="rank-track">
                        <i
                          style={{
                            width: (Math.abs(rate ?? 0) / peak) * 50 + "%",
                            [rate && rate < 0 ? "right" : "left"]: "50%",
                          }}
                        />
                      </span>
                      {percent(rate)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <small>
            Indicative · Returns end at the last observation.{" "}
            {showLast &&
              "Last move compares the two most recent observations. "}{" "}
            A dash means insufficient history. YTD starts January 1 UTC.
          </small>
        </div>
      )}
      {children}
    </ChartSettings.Provider>
  );
}

function LastMove({ index }: { index: IndicativeIndex }) {
  const last = index.history.at(-1),
    prev = index.history.at(-2);
  if (!last || !prev || !prev.value) return <td>—</td>;
  const rate = (last.value / prev.value - 1) * 100;
  const minutes = Math.floor((last.observedAt - prev.observedAt) / 60);
  return (
    <td data-trend={trend(rate)}>
      {percent(rate)}{" "}
      <small>
        in {minutes >= 60 ? Math.floor(minutes / 60) + "h " : ""}
        {minutes % 60}m
      </small>
    </td>
  );
}
export function SignedChart({ history }: { history: IndexPoint[] }) {
  const view = useContext(ChartSettings);
  if (history.length < 2)
    return (
      <div className="chart-pending large" role="status">
        Awaiting signed history
      </div>
    );
  return <Chart interactive key={view.period} history={history} {...view} />;
}
function Chart({
  index,
  period,
  relative,
  small = false,
  interactive = false,
  history = index?.history ?? [],
}: View & {
  index?: IndicativeIndex;
  small?: boolean;
  interactive?: boolean;
  history?: IndexPoint[];
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const { start, first, change: rate } = performanceWindow(history, period);
  const points = history.slice(first);
  if (points.length < 2 || (relative && rate === null))
    return small ? (
      <span className="spark" />
    ) : (
      <div className="preview-chart-empty">
        No reliable {period} {relative ? "return" : "price history"} yet
      </div>
    );
  const last = points.at(-1)!;
  const value = (p: typeof last) =>
    relative ? (p.value / points[0].value - 1) * 100 : p.value;
  let min = Infinity,
    max = -Infinity;
  for (const p of points) {
    const v = value(p);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const y = (v: number) =>
    min === max ? 60 : 108 - ((v - min) / (max - min)) * 96;
  const x = (t: number) =>
    Math.max(
      0,
      Math.round(((t - start) / Math.max(1, last.observedAt - start)) * 600),
    );
  // Bound SVG complexity by display width. Keep both extremes in time order.
  const path: string[] = [];
  const markers: string[] = [];
  const bridges: string[] = [];
  for (let a = 0; a < points.length; ) {
    const px = x(points[a].observedAt);
    let b = a,
      hi = a,
      lo = a;
    while (b < points.length && x(points[b].observedAt) === px) {
      if (points[b].value > points[hi].value) hi = b;
      if (points[b].value < points[lo].value) lo = b;
      b++;
    }
    const time = points[a].observedAt;
    const gap =
      !a ||
      time - points[a - 1].observedAt >
        (last.observedAt - time >= 90 * 86400 ? 7200 : 1800);
    if (gap && a && !small) {
      const prev = points[a - 1];
      bridges.push(
        `M${x(prev.observedAt)} ${y(value(prev))}L${px} ${y(value(points[a]))}`,
      );
    }
    for (const k of new Set([a, Math.min(hi, lo), Math.max(hi, lo), b - 1])) {
      const py = y(value(points[k])).toFixed(2);
      if (gap) markers.push("M" + px + " " + py + "h0.1");
      path.push(
        (gap && k === a ? "M" : "L") +
          px +
          " " +
          py +
          (gap && a === k ? "h0.1" : ""),
      );
    }
    a = b;
  }
  const chart = (
    <svg
      className={small ? "spark" : "preview-chart"}
      role="img"
      aria-label={
        period + (relative ? " percentage return" : " price in points")
      }
      data-trend={trend(rate)}
      viewBox="0 0 600 120"
      preserveAspectRatio="none"
    >
      {!small &&
        [12, 60, 108].map((v) => (
          <path key={v} d={"M0 " + v + "H600"} stroke="#ffffff16" />
        ))}
      {bridges.length > 0 && (
        <path
          d={bridges.join(" ")}
          fill="none"
          stroke="#90cabe"
          strokeWidth="1.5"
          strokeDasharray="4 5"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {!small && relative && (
        <path
          d={"M0 " + y(0) + "H600"}
          stroke="#99b8b2"
          strokeDasharray="4 4"
        />
      )}
      {!small && (
        <path
          d={markers.join(" ")}
          stroke="#bcefe4"
          strokeLinecap="round"
          strokeWidth="5"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path
        d={path.join(" ")}
        stroke={rate != null && rate < 0 ? "#ff887d" : "#8ef5e3"}
        fill="none"
        strokeLinecap="round"
        strokeWidth="2.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
  if (small) return chart;
  const label = (v: number) => (relative ? percent(v) : v.toFixed(2));
  if (!interactive)
    return (
      <>
        {chart}
        <small>
          {bridges.length ? "Dashed lines span missing readings" : period}
        </small>
      </>
    );
  const current =
    points[Math.min(cursor ?? points.length - 1, points.length - 1)];
  const inspect = (clientX: number, bounds: DOMRect) => {
    const t =
      start +
      ((clientX - bounds.left) / bounds.width) * (last.observedAt - start);
    let a = 0,
      b = points.length - 1;
    while (a < b) {
      const mid = (a + b) >> 1;
      if (points[mid].observedAt < t) a = mid + 1;
      else b = mid;
    }
    setCursor(
      a && t - points[a - 1].observedAt < points[a].observedAt - t ? a - 1 : a,
    );
  };
  return (
    <div className="inspect-chart">
      <div className="readout">
        <b>
          {label(value(current))}
          {relative ? "" : " pts"}
        </b>
        <time>{timestamp(current.observedAt)}</time>
      </div>
      <div className="plot-wrap">
        <div
          className="plot"
          onPointerMove={(e) =>
            inspect(e.clientX, e.currentTarget.getBoundingClientRect())
          }
          onPointerDown={(e) =>
            inspect(e.clientX, e.currentTarget.getBoundingClientRect())
          }
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setCursor(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setCursor(null);
          }}
        >
          {chart}
          <input
            aria-label="Inspect observed index values"
            type="range"
            min={0}
            max={points.length - 1}
            value={cursor ?? points.length - 1}
            aria-valuetext={
              timestamp(current.observedAt) + " " + label(value(current))
            }
            onKeyDown={(e) => {
              const i = cursor ?? points.length - 1;
              const keyPositions: Record<string, number> = {
                ArrowLeft: i - 1,
                ArrowRight: i + 1,
                ArrowUp: i + 1,
                ArrowDown: i - 1,
                Home: 0,
                End: points.length - 1,
              };
              if (Object.hasOwn(keyPositions, e.key)) {
                e.preventDefault();
                setCursor(
                  Math.max(0, Math.min(points.length - 1, keyPositions[e.key])),
                );
              }
            }}
            onChange={(e) => setCursor(Number(e.target.value))}
          />
          <i
            style={{
              left: x(current.observedAt) / 6 + "%",
              top: y(value(current)) / 1.2 + "%",
            }}
          />
        </div>
        <div className="scale">
          {(min === max ? [min] : [max, (min + max) / 2, min]).map((v) => (
            <span key={v}>{label(v)}</span>
          ))}
        </div>
      </div>
      <div className="chart-caption">
        <span>{timestamp(start)}</span>
        <span>{timestamp(last.observedAt)}</span>
      </div>
      <small>
        {points.length} readings{" "}
        {bridges.length > 0 && " · Dashed lines span missing readings"}
      </small>
    </div>
  );
}
export function Spark({ index }: { index?: IndicativeIndex }) {
  return <Chart index={index} {...defaultView} small />;
}
export function PreviewSummary({
  index,
  interactive = false,
}: {
  index?: IndicativeIndex;
  interactive?: boolean;
}) {
  const view = useContext(ChartSettings);
  const rate = change(index, view.period);
  return (
    <div className="preview-summary">
      <span className="preview-label">
        INDICATIVE · {index && isPreview(index) && "PREVIEW · "}
        {index?.status ?? "CONNECTING"}
      </span>
      <strong>{previewValue(index)}</strong>
      <div className="preview-metrics">
        <span data-trend={trend(rate)}>
          {percent(rate)} <small>{view.period}</small>
        </span>
        <span>
          {index?.coverage ?? 0}/{index?.count ?? "—"} <small>COVERAGE</small>
        </span>
        {index?.confidenceBps != null && (
          <span>
            {(index.confidenceBps / 100).toFixed(1)}% <small>CONFIDENCE</small>
          </span>
        )}
      </div>
      <Chart
        key={index?.ticker + view.period + view.relative}
        interactive={interactive}
        index={index}
        {...view}
      />
      <small>AS OF {timestamp(index?.observedAt ?? null)}</small>
    </div>
  );
}
export function PreviewDetail({ index }: { index?: IndicativeIndex }) {
  return (
    <section className="preview-detail">
      <div>
        <span className="overline">
          {API_ENABLED ? "MULTI-VENUE FEED" : "PUBLISHED SNAPSHOT"} / HS-MVA-2
        </span>
        <h2>How the index moves</h2>
        <p>
          Prices use the lowest executable USD asks. At least three direct
          venues must agree. Each venue has at most 40% of the vote in the
          weighted median, with a combined 40% cap for relayed quotes.
        </p>
        <p>
          We rank eligible items by 30-day trading volume. At each monthly
          review we price both baskets together so membership changes preserve
          the level. Returns compare the latest observation with the start of
          the selected period.
        </p>
        <p>
          Updates target five minutes. Gaps indicate missing observations. Only
          signed on-chain observations settle markets.
        </p>
        {index?.history[0]?.observedAt != null &&
          index.history[0].observedAt < INDEX_BASE_AT && (
            <p>
              Observations before the first official basket are preview data.
            </p>
          )}
        {index &&
          priorHistory(index).map((s, k) => (
            <small key={k}>
              {s.provenance === "BACKFILLED"
                ? "Reconstructed"
                : "Earlier preview"}{" "}
              history excluded from returns · {s.points.length} observations
            </small>
          ))}
      </div>

      <BasketBreakdown index={index} />
    </section>
  );
}
export function BasketBreakdown({
  index,
  compact = false,
}: {
  index?: IndicativeIndex;
  compact?: boolean;
}) {
  if (!index?.constituents.length) return null;
  // Heaviest first; equal weights keep the published order.
  const items = index.constituents
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c.weight - a.c.weight || a.i - b.i)
    .map(({ c }) => c);
  // A ticket keeps the list folded away; an index page shows it outright.
  const Wrap = compact ? "details" : "section";
  const Head = compact ? "summary" : "h3";
  return (
    <Wrap className={`preview-composition${compact ? " ticket-basket" : ""}`}>
      <Head>
        {compact
          ? `What ${index.ticker.replace("HS-", "")} tracks · ${index.constituents.length} items`
          : `What ${index.ticker.replace("HS-", "")} tracks · ${index.constituents.length} items · exact weights`}
      </Head>
      <p>
        {compact
          ? "The indicative basket is reviewed monthly. Signed observations use the composition active in the registry."
          : "Ranked by 30-day traded volume with family and finish caps. Baskets are reviewed monthly."}
      </p>
      <div className="preview-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Item / wear</th>
              <th>Weight</th>
              <th>{compact ? "Price" : "Reference USD"}</th>
              {!compact && <th>Venues</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((c) => {
              return (
                <tr key={c.name}>
                  <td>{c.name}</td>
                  <td>{(c.weight * 100).toFixed(2)}%</td>

                  <td>
                    {c.priceUsd == null
                      ? "Unavailable"
                      : `$${c.priceUsd.toFixed(2)}`}
                  </td>
                  {!compact && <td>{c.sources ?? "—"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Wrap>
  );
}
