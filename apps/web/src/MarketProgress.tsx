import {
  targetE8,
  type MarketDefinition,
  type IndicativeIndex,
} from "@hyperstrike/market-types";
import { percent, changeLabel, previewValue } from "./IndicativeIndex";

export function MarketProgress({
  definition: d,
  index,
}: {
  definition: MarketDefinition;
  index?: IndicativeIndex;
}) {
  const opening = Number(d.creationReferenceValueE8) / 1e8;
  const target = Number(targetE8(d)) / 1e8;
  const level = index?.value;
  const gain = level && opening ? (level / opening - 1) * 100 : null;
  const need = level ? (target / level - 1) * 100 : null;
  const reached =
    need !== null && (d.direction === "UP" ? need <= 0 : need >= 0);
  const lo = Math.min(level ?? target, target, opening || target) * 0.985,
    hi = Math.max(level ?? target, target, opening || target) * 1.015;
  const at = (v: number) => ((v - lo) / (hi - lo)) * 100 + "%";
  const minutes = Math.ceil((d.resolutionTime - Date.now() / 1000) / 60);
  const left =
    minutes >= 1440
      ? Math.floor(minutes / 1440) +
        "d " +
        Math.floor((minutes % 1440) / 60) +
        "h"
      : minutes >= 60
        ? Math.floor(minutes / 60) + "h " + (minutes % 60) + "m"
        : minutes + "m";
  return (
    <div className="market-gap">
      <div className="gap-track" aria-hidden="true">
        {level != null && <i className="gap-now" style={{ left: at(level) }} />}
        <i className="gap-strike" style={{ left: at(target) }} />
      </div>
      <p>
        Indicative <b>{previewValue(index)}</b> · {changeLabel(index)}
      </p>
      <p>
        {opening > 0 && (
          <>
            Open{" "}
            <b title={new Date(d.creationReferenceTime * 1000).toUTCString()}>
              {opening.toFixed(2)}
            </b>{" "}
            ({percent(gain)}) ·{" "}
          </>
        )}
        Target <b>{target.toFixed(2)}</b>
      </p>
      <p>
        {need === null
          ? "No current mark"
          : reached
            ? "At or beyond target"
            : "Needs " + percent(need)}{" "}
        · {minutes > 0 ? left + " to expiry" : "Expired"}
      </p>
    </div>
  );
}
