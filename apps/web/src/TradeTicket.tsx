import { QuestionTitle } from "./QuestionTitle";
import { targetE8 } from "@hyperstrike/market-types";
import { MarketProgress } from "./MarketProgress";
import { useEffect, useRef, useState } from "react";
import { formatUnits, parseUnits } from "ethers";
import { SkinFees } from "./SkinFees";
import { finishFee, quoteBuy, quoteSell, tradingFee } from "@hyperstrike/sdk";
import type { IndexMarket, VoteCount, VoteSide } from "./types";

import type { IndicativeIndex } from "@hyperstrike/market-types";
import { BasketBreakdown } from "./IndicativeIndex";
export type Position = {
  id: string;
  marketId: string;
  name: string;
  side: VoteSide;
  tokens: string;
  spent: string;
  createdAt: number;
};
export type Tape = { yes: string; no: string };
export const money = (v: bigint | string) => Number(v) / 1e6;
export const human = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 2 });
export function TradeTicket({
  familyCount,
  balance,
  market,
  index,
  votes,
  tape,
  positions,
  onClose,
  onDismiss = onClose,
  onTrade,
  initialSide,
  initialAction = "BUY",
}: {
  market: IndexMarket;
  familyCount: number;
  balance: string;
  /** The published basket behind this market's index, when the feed has it. */
  index?: IndicativeIndex;
  votes: VoteCount;
  tape: Tape;
  positions: Position[];
  onClose: () => void;
  /** Closed by a click (outside the ticket, or ×) rather than Escape. Defaults to `onClose`. */
  onDismiss?: () => void;
  onTrade: (m: IndexMarket, s: VoteSide, a: "BUY" | "SELL", v: bigint) => void;
  initialSide?: VoteSide;
  initialAction?: "BUY" | "SELL";
}) {
  const [side, setSide] = useState<VoteSide>(
      initialSide ?? (votes.NO > votes.YES ? "NO" : "YES"),
    ),
    [action, setAction] = useState<"BUY" | "SELL">(initialAction),
    [amount, setAmount] = useState(() =>
      initialAction === "SELL"
        ? String(
            money(
              positions.find(
                (p) => p.marketId === market.id && p.side === initialSide,
              )?.tokens ?? "0",
            ),
          )
        : "25",
    ),
    [reviewAt, setReviewAt] = useState(0),
    [error, setError] = useState("");
  const dialog = useRef<HTMLElement>(null);
  // Only a press that began on the surround dismisses: a drag that starts in the ticket (selecting
  // the amount) and ends outside it must not.
  const pressedOutside = useRef(false);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const controls = dialog.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input, select",
        );
        if (!controls?.length) return;
        const first = controls[0],
          last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [onClose]);
  const input = Number(amount);
  const { bps } = finishFee(familyCount);
  useEffect(() => setReviewAt(0), [bps]);
  let units = 0n;
  let quote: { tokens?: bigint; collateral?: bigint; fee: bigint } | null =
    null;
  try {
    if (Number.isFinite(input) && input > 0 && input <= 1e6) {
      units = parseUnits(amount, 6);
      quote = (action === "BUY" ? quoteBuy : quoteSell)(
        BigInt(tape.yes),
        BigInt(tape.no),
        side,
        units,
        bps,
      );
    }
  } catch {
    /* Invalid amounts cannot be submitted. */
  }
  const output = quote
    ? "tokens" in quote
      ? quote.tokens!
      : quote.collateral!
    : 0n;
  const saved = quote
    ? tradingFee(action === "BUY" ? units : output + quote.fee) - quote.fee
    : 0n;
  const spot =
    Number(side === "YES" ? tape.no : tape.yes) /
    (Number(tape.yes) + Number(tape.no));
  const avg = quote
    ? action === "BUY"
      ? input / money(output)
      : money(output) / input
    : 0;
  const held = positions.find(
    (p) => p.marketId === market.id && p.side === side,
  );
  const limit = action === "BUY" ? BigInt(balance) : BigInt(held?.tokens ?? 0);
  const issue =
    units > limit
      ? action === "BUY"
        ? "Insufficient paper balance"
        : "Not enough " + side + " contracts"
      : "";
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [reviewAt]);
  useEffect(() => setError(""), [amount, side, action]);
  const submit = () => {
    try {
      if (!quote || issue) return;
      if (!reviewAt) {
        setError("");
        setReviewAt(Date.now());
        return;
      }
      if (Date.now() - reviewAt > 120000) {
        setReviewAt(0);
        throw new Error("Quote expired. Review again.");
      }
      onTrade(market, side, action, units);
      setReviewAt(0);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Trade failed");
      setReviewAt(0);
    }
  };
  const staged = votes[side];
  const useHits = () => {
    let lo = 2n,
      hi = BigInt(staged) * 2_000_000n;
    while (lo < hi) {
      const mid = (lo + hi) / 2n;
      const q = quoteBuy(BigInt(tape.yes), BigInt(tape.no), side, mid, bps);
      if (q.tokens < BigInt(staged) * 1_000_000n) lo = mid + 1n;
      else hi = mid;
    }
    setAmount(formatUnits(lo, 6));
    setAction("BUY");
    setReviewAt(0);
  };
  return (
    <div
      className="ticket-backdrop"
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedOutside.current) onDismiss();
      }}
    >
      <aside
        ref={dialog}
        tabIndex={-1}
        className="native-ticket"
        role="dialog"
        aria-modal="true"
        aria-label="Review index prediction"
        onClick={(e) => e.stopPropagation()}
      >
        <header
          className="ticket-head"
          style={{
            backgroundImage: `linear-gradient(90deg,#101b1e 24%,#101b1ed9 55%,#101b1e4d),url(/indexes/${market.name.slice(3).toLowerCase()}.png)`,
          }}
        >
          <button
            className="ticket-close"
            onClick={onDismiss}
            aria-label="Close trade ticket"
          >
            ×
          </button>
          <span className="overline">
            PAPER USD　 /　 {reviewAt ? "02　Confirm order" : "01　Build order"}
          </span>

          <QuestionTitle text={market.question} />
          <p className="ticket-expiry">{market.resolves} · Simulated order</p>
        </header>
        <div className="ticket-body" ref={body}>
          {reviewAt ? (
            <section className="order-review" aria-live="polite">
              <div className="desk-label">
                {action} {side} · Paper order
              </div>
              <strong>
                {action === "BUY"
                  ? input.toLocaleString("en-US", {
                      style: "currency",
                      currency: "USD",
                      maximumFractionDigits: 6,
                    })
                  : formatUnits(units, 6) + " contracts"}
              </strong>
              <p>
                {action === "BUY"
                  ? "If " + side + " loses, you lose the full amount."
                  : "Estimated proceeds after fees · $" + human(money(output))}
              </p>
              <button
                className="desk-link"
                onClick={() => {
                  setReviewAt(0);
                  setError("");
                }}
              >
                ← Edit order
              </button>
            </section>
          ) : (
            <>
              <MarketProgress definition={market.definition} index={index} />

              <div className="trade-tabs">
                {(["BUY", "SELL"] as const).map((v) => (
                  <button
                    key={v}
                    className={v === action ? "active" : ""}
                    onClick={() => {
                      setAction(v);
                      setReviewAt(0);
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="outcome-buttons">
                {(["YES", "NO"] as VoteSide[]).map((v) => (
                  <button
                    key={v}
                    className={v === side ? `active ${v.toLowerCase()}` : ""}
                    onClick={() => {
                      setSide(v);
                      setReviewAt(0);
                    }}
                  >
                    <span>{v}</span>
                    <b>
                      {Math.round(
                        (Number(v === "YES" ? tape.no : tape.yes) /
                          (Number(tape.yes) + Number(tape.no))) *
                          100,
                      )}
                      ¢
                    </b>
                  </button>
                ))}
              </div>
              <label className="native-input">
                <span>
                  {action === "BUY"
                    ? "COLLATERAL / PAPER USD"
                    : "OUTCOME TOKENS TO SELL"}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.000001"
                  max="1000000"
                  step="0.000001"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setReviewAt(0);
                  }}
                />
                <small>
                  {action === "SELL"
                    ? `${human(held ? money(held.tokens) : 0)} ${side} available`
                    : "$" + human(money(balance)) + " paper USD available"}
                </small>
              </label>
              <div className="amount-chips" aria-label="Quick amounts">
                {(action === "BUY"
                  ? [10, 25, 100, 500].map((v) => [`$${v}`, String(v)])
                  : [0.25, 0.5, 1].map((v) => [
                      v === 1 ? "MAX" : `${v * 100}%`,
                      formatUnits(
                        (BigInt(held?.tokens ?? 0) * BigInt(v * 100)) / 100n,
                        6,
                      ),
                    ])
                ).map(([label, value]) => (
                  <button
                    key={label}
                    aria-pressed={amount === value}
                    disabled={action === "SELL" && !held}
                    onClick={() => {
                      setAmount(value);
                      setReviewAt(0);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}

          {action === "BUY" && quote && (
            <div className={`ticket-payout ${side.toLowerCase()}`}>
              <span>IF {side} WINS</span>
              <strong>${human(money(output))}</strong>
              <small>
                Illustrative gross payout ·{" "}
                {human((money(output) / input - 1) * 100)}% on ${human(input)} ·
                $0 if it loses
              </small>
            </div>
          )}
          {!reviewAt && staged > 0 && (
            <button className="staged-contracts" onClick={useHits}>
              {staged} {side} hits staged · Price these contracts →
            </button>
          )}
          <dl className="ticket-metrics">
            <dt>
              {action === "BUY" ? "Expected contracts" : "Expected paper USD"}
            </dt>
            <dd>{human(money(output))}</dd>
            <dt>Average execution price</dt>
            <dd>{human(avg * 100)}¢</dd>
            <dt>Price impact</dt>
            <dd>{human(Math.abs(avg - spot) * 100)} pp</dd>
            <dt>Minimum received / 1% tolerance</dt>
            <dd>{human(money((output * 99n) / 100n))}</dd>
            <dt>Quote validity</dt>
            <dd>2 minutes</dd>
          </dl>
          <SkinFees families={familyCount} paper />
          <BasketBreakdown index={index} compact />
          <div className="settlement-note">
            <b>THE SETTLEMENT RULE</b>
            <p>
              {market.definition.direction === "UP"
                ? "At or above"
                : "At or below"}{" "}
              {formatUnits(targetE8(market.definition), 8)} at expiry. Median of
              the canonical index over ±5 minutes; ±15-minute and ±1-hour
              fallbacks. Unresolvable after 24h: each side pays 0.5.
            </p>
            <small>
              Trading closes 5 minutes before resolution. Sandbox markets have
              no canonical oracle settlement.
            </small>
          </div>
        </div>
        <footer className="ticket-foot">
          {quote && (
            <div className="review-fee">
              <span>
                Fee · {String(bps)} bps · ${formatUnits(quote.fee, 6)}
              </span>
              {familyCount > 0 && (
                <strong>Saved ${formatUnits(saved, 6)}</strong>
              )}
            </div>
          )}
          {(issue || error) && (
            <p className="form-error" role="alert">
              {issue || error}
            </p>
          )}
          <button
            className={`primary full ${reviewAt ? "confirming" : ""}`}
            disabled={!quote || !!issue}
            onClick={submit}
          >
            {reviewAt
              ? `CONFIRM PAPER ${action} · ${side}`
              : `REVIEW ${action} →`}
          </button>
          <p className="ticket-disclosure">
            Simulated funds only. No wallet transaction or HSX burn.
          </p>
        </footer>
      </aside>
    </div>
  );
}
