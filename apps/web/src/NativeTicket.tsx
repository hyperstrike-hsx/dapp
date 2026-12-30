import { QuestionTitle } from "./QuestionTitle";
import { INDEXES } from "./markets";
import { MarketProgress } from "./MarketProgress";
import { readWalletQuote } from "@hyperstrike/sdk";
import { SkinFees } from "./SkinFees";
import { useState } from "react";
import { parseUnits, formatUnits } from "ethers";
import { question, type MarketDefinition } from "@hyperstrike/market-types";
import {
  readNativeMarket,
  tradeNative,
  redeemNative,
  signer,
} from "./nativeClient";
import type { IndicativeIndex } from "@hyperstrike/market-types";
import { BasketBreakdown } from "./IndicativeIndex";
import { CHAIN_ENABLED } from "./dataMode";
import { settleMarket } from "./chainRead";
export type NativeRecord = {
  address: string;
  creator: string;
  question: string;
  definition: MarketDefinition;
};
export function decodeNativeRecord(raw: NativeRecord): NativeRecord {
  return {
    ...raw,
    definition: {
      ...raw.definition,
      thresholdE8: BigInt(raw.definition.thresholdE8),
      creationReferenceValueE8: BigInt(raw.definition.creationReferenceValueE8),
    },
  };
}
export function NativeTicket({
  record,
  index,
  onClose,
  onNotice,
}: {
  record: NativeRecord;
  /** The published basket behind this market's index, when the feed has it. */
  index?: IndicativeIndex;
  onClose: () => void;
  onNotice: (s: string) => void;
}) {
  const basket = INDEXES.find(i=>i.indexId === record.definition.indexId);
  const [side, setSide] = useState<0 | 1>(0),
    [action, setAction] = useState<"BUY" | "SELL">("BUY"),
    [amount, setAmount] = useState("25"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [quote, setQuote] = useState<{
    tokens: bigint;
    trader: string;
    pricing: Awaited<ReturnType<typeof readWalletQuote>> | null;
    minOut: bigint;
    deadline: number;
    decimals: number;
    symbol: string;
    state: number;
    owned: bigint;
  } | null>(null);
  const refresh = async () => {
    setBusy(true);
    setError("");
    setQuote(null);
    try {
      const trader = await (await signer()).getAddress();
      const state = await readNativeMarket(record.address, record.definition);
      const owned = await state.market.balanceOf(trader, side);
      if (state.state >= 4) {
        setQuote({
          tokens: 0n,
          pricing: null,
          trader,
          minOut: 0n,
          deadline: 0,
          ...state,
          owned,
        });
        return;
      }
      if (state.state !== 0)
        throw Error("Trading is closed; this market is awaiting settlement");
      const input = parseUnits(amount, state.decimals);
      const buy = action === "BUY";
      const pricing = await readWalletQuote(
        buy, input,
        () => state.market.quoteFor(trader, buy, side, input),
        () => state.market[buy ? "quoteBuy" : "quoteSell"](side, input, { from: trader }),
      );
      setQuote({
        tokens: pricing.output,
        pricing,
        trader,
        minOut: (pricing.output * 99n) / 100n,
        deadline: Math.floor(Date.now() / 1000) + 120,
        ...state,
        owned,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Quote unavailable");
    } finally {
      setBusy(false);
    }
  };
  const execute = async () => {
    if (!quote) return;
    setBusy(true);
    setError("");
    try {
      if (Date.now() / 1000 > quote.deadline && quote.state < 4)
        throw Error("Quote expired; refresh before confirming");
      await readNativeMarket(record.address, record.definition);
      const tx =
        quote.state >= 4
          ? await redeemNative(record.address, quote.trader)
          : await tradeNative(
              record.address,
              side === 0 ? "YES" : "NO",
              action,
              amount,
              quote.minOut,
              quote.deadline,
              quote.trader,
            );
      onNotice(`HyperEVM transaction confirmed: ${tx}`);
      setQuote(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transaction failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ticket-backdrop" onClick={onClose}>
      <aside
        className="native-ticket live-order"
        role="dialog"
        aria-modal="true"
        aria-label="Native market order"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="ticket-close"
          onClick={onClose}
          aria-label="Close native order"
        >
          ×
        </button>
        <header className="ticket-head" style={basket ? {backgroundImage:`linear-gradient(90deg,#101b1e 24%,#101b1ed9 55%,#101b1e69),url(/indexes/${basket.ticker.slice(3).toLowerCase()}.png)`}:undefined}>
          <span className="overline">HYPEREVM / {quote ? "Review quote" : "Build order"}</span>
          <QuestionTitle text={question(record.definition)} />
        </header>
        <p className="ticket-disclosure">
          {CHAIN_ENABLED && record.definition.template==="LEVEL" && <>Exact level {formatUnits(record.definition.thresholdE8,8)} points<br /></>}
          Creator {record.creator}
          <br />
          Closes{" "}
          {new Date(record.definition.tradeCloseTime * 1000).toISOString()}
        </p>
        {CHAIN_ENABLED && Date.now()/1000>=record.definition.resolutionTime && (!quote||quote.state<4) &&
          <button className="secondary full" disabled={busy} onClick={async()=>{
            setBusy(true);setError("");
            try {await settleMarket(record.address,record.definition);await refresh();}
            catch(e){setError(e instanceof Error?e.message:"Awaiting Chainlink observations");}
            finally{setBusy(false);}
          }}>Settle with Chainlink · Check claims</button>}
        <MarketProgress definition={record.definition} index={index}/>
        <BasketBreakdown index={index} compact />
        <div className="trade-tabs">
          {(["BUY", "SELL"] as const).map((a) => (
            <button
              key={a}
              disabled={busy}
              className={a === action ? "active" : ""}
              onClick={() => {
                setAction(a);
                setQuote(null);
              }}
            >
              {a}
            </button>
          ))}
        </div>
        <div className="outcome-buttons">
          {([0, 1] as const).map((s) => (
            <button
              key={s}
              disabled={busy}
              className={side === s ? `active ${s === 0 ? "yes" : "no"}` : ""}
              onClick={() => {
                setSide(s);
                setQuote(null);
              }}
            >
              {s === 0 ? "YES" : "NO"}
            </button>
          ))}
        </div>
        <label className="native-input">
          <span>
            {action === "BUY" ? "COLLATERAL AMOUNT" : "OUTCOME TOKENS"}
          </span>
          <input
            type="number"
            disabled={busy}
            value={amount}
            min="0"
            onChange={(e) => {
              setAmount(e.target.value);
              setQuote(null);
            }}
          />
        </label>
        <button
          className="secondary full"
          disabled={busy}
          onClick={() => void refresh()}
        >
          GET VERIFIED ONCHAIN QUOTE
        </button>
        {quote && (
          <>
            {quote.pricing && (quote.pricing.enabled
              ? <SkinFees families={quote.pricing.families} />
              : <p className="ticket-disclosure">This market charges a flat fee. Skin discounts are unavailable.</p>
            )}
            <dl className="ticket-metrics">
              <dt>Quoted wallet</dt>
              <dd title={quote.trader}>{quote.trader.slice(0, 6)}…{quote.trader.slice(-4)}</dd>
              {quote.pricing && (
                <>
                  <dt>Expected output</dt>
                  <dd>{formatUnits(quote.tokens, quote.decimals)}</dd>
                  <dt>Fee · {String(quote.pricing.feeBps)} bps</dt>
                  <dd>{formatUnits(quote.pricing.fee, quote.decimals)} {quote.symbol}</dd>
                  {quote.pricing.families > 0 && (
                    <>
                      <dt>Saved on fees</dt>
                      <dd className="fee-saved">{formatUnits(quote.pricing.feeSaved, quote.decimals)} {quote.symbol}</dd>
                    </>
                  )}
                  <dt>Minimum received</dt>
                  <dd>{formatUnits(quote.minOut, quote.decimals)}</dd>
                </>
              )}
              <dt>Owned on selected side</dt>
              <dd>{formatUnits(quote.owned, quote.decimals)}</dd>
              <dt>Status</dt>
              <dd>
                {
                  [
                    "OPEN",
                    "LOCKED",
                    "AWAITING ORACLE",
                    "PROPOSED",
                    "YES WINS",
                    "NO WINS",
                    "INVALID",
                  ][quote.state]
                }
              </dd>
            </dl>
            <button
              className="primary full"
              disabled={busy}
              onClick={() => void execute()}
            >
              {busy
                ? "AWAITING WALLET…"
                : quote.state >= 4
                  ? "REDEEM FINAL CLAIMS"
                  : `CONFIRM ${action} · ${side === 0 ? "YES" : "NO"}`}
            </button>
          </>
        )}
        {error && <p className="form-error">{error}</p>}
        <p className="ticket-disclosure">
          Fees depend on the market and your wallet. Trades have 1% slippage tolerance and a two-minute deadline. No HSX
          participation burn. Your wallet authorizes each transaction.
        </p>
      </aside>
    </div>
  );
}
