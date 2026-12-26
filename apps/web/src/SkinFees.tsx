import { RANGE_MAPS } from "./range/mapList";
import { finishFee, finishFeeTiers } from "@hyperstrike/sdk";

export function SkinFees({ families, paper = false }: { families: number; paper?: boolean }) {
  const { bps, discount, next } = finishFee(families);
  return (
    <details
      className="skin-fees"
      onToggle={({ currentTarget }) => {
        if (currentTarget.open) currentTarget.scrollIntoView({ block: "nearest" });
      }}
    >
      <summary>
        <span>
          {families}/{RANGE_MAPS.length} {paper ? "skin families" : "minted families"}
        </span>
        <strong>
          {String(bps)} bps{discount > 0 && ` · ${discount}% off`}
        </strong>
      </summary>
      <p>
        {paper
          ? "Paper trades count each skin family once across local and wallet unlocks. Eligible live markets count only families minted by your trading wallet."
          : "Each family minted by this wallet counts once, across all weapons. Your equipped skin doesn’t affect the fee."}
      </p>
      <ol aria-label="Minimum skin families and trading fee">
        {finishFeeTiers.map((tier) => (
          <li key={tier.minimum} aria-current={bps === tier.bps ? "step" : undefined}>
            <b>{tier.minimum}</b>
            <span>{String(tier.bps)} bp</span>
          </li>
        ))}
      </ol>
      <p>
        {next
          ? `At ${next.minimum} ${next.minimum === 1 ? "family" : "families"}, the fee drops to ${next.bps} bps.`
          : "Maximum discount reached."}{" "}
        One basis point is 0.01%. Fees round up to the smallest collateral unit.
      </p>
    </details>
  );
}
