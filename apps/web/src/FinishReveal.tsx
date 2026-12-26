import { FinishMint, type MintProps } from "./FinishMint";
import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { families, finishArtUrl, finishOptions, getCollection, issue, subscribeFinishes } from "./range/families";
import { RANGE_MAPS, type RangeMapId } from "./range/mapList";
import "./finishReveal.css";

export type FinishReward = { at: number; id: RangeMapId; kind: "unlock" | "repeat" };
export type FinishEvent = FinishReward | { at: number; id: RangeMapId | null; kind: "swap" };
const hex = (color: number) => "#" + color.toString(16).padStart(6, "0");
const palette = (id: RangeMapId | null) => {
  const [, base, ink, foil] = id ? families[id] : issue;
  return { "--base": hex(base), "--ink": hex(ink), "--foil": hex(foil) } as CSSProperties;
};

function Medal({ id }: { id: RangeMapId }) {
  return (
    <div className="finish-medal" aria-hidden="true">
      <svg viewBox="-90 -90 180 180" fill="none">
        <defs>
          <linearGradient id="finish-metal" x2="0.35" y2="1">
            <stop stopColor="white" />
            <stop offset=".37" stopColor="var(--foil)" />
            <stop offset=".53" stopColor="var(--ink)" />
            <stop offset=".98" stopColor="var(--foil)" />
          </linearGradient>
          <clipPath id="finish-portrait">
            <path d="M0 -63 54 -31V22L0 66 -54 22V-31Z" />
          </clipPath>
        </defs>
        <circle r="84" stroke="var(--foil)" opacity=".55" strokeDasharray="1 5.597" />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 45})`}>
            <path
              className="finish-sector"
              style={{ animationDelay: 0.05 * i + "s" }}
              d="M-25 -70 A74.33 74.33 0 0 1 25 -70"
              stroke="url(#finish-metal)"
              strokeWidth="5"
            />
          </g>
        ))}
        <path d="M0 -64 55 -32V23L0 67 -55 23V-32Z" fill="var(--base)" stroke="url(#finish-metal)" strokeWidth="3" />
        <image href={finishArtUrl(id)} x="-154" y="-66" width="402" height="132"
          preserveAspectRatio="xMidYMid slice" clipPath="url(#finish-portrait)" />
      </svg>
    </div>
  );
}

export function FinishSwap({ touch }: { touch: boolean }) {
  const { owned, equipped } = useSyncExternalStore(subscribeFinishes, getCollection);
  const name = equipped ? families[equipped][0] : issue[0];
  const options = finishOptions(owned);
  const source = RANGE_MAPS.find((m) => m.id === equipped);
  return (
    <div role="status" className="finish-swap" style={palette(equipped)}>
      <span>
        {owned.length
          ? `${source?.name ?? "ARMORY"}  /  ${options.indexOf(equipped) + 1} OF ${options.length}`
          : "NO SKINS UNLOCKED"}
      </span>
      <strong>{name}</strong>
      {equipped && <img className="swap-illustration" src={finishArtUrl(equipped)} alt="" />}
      <div aria-hidden="true">
        {options.map((id) => (
          <i key={id ?? "default"} style={palette(id)} className={id === equipped ? "selected" : ""} />
        ))}
      </div>
      <small>
        {!owned.length
          ? "Hit all 8 targets to unlock a family"
          : touch
            ? "SKINS · NEXT"
            : "SHIFT + K  ‹  PREVIOUS     /     NEXT  ›  K"}
      </small>
    </div>
  );
}

export function FinishReveal({
  event,
  account,
  connect,
  resume,
  brief,
}: Omit<MintProps, "id"> & {
  event: FinishReward;
  resume: () => void;
  brief: () => void;
}) {
  const { owned } = useSyncExternalStore(subscribeFinishes, getCollection);
  const equipped = event.id;
  const name = families[equipped][0];
  const source = RANGE_MAPS.find((m) => m.id === equipped);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="finish-reveal"
      style={palette(equipped)}
      aria-label={name + " skin reward"}
      onCancel={(e) => {
        e.preventDefault();
        ref.current?.close();
        brief();
      }}
    >
      <div className="finish-burst" aria-hidden="true">
        {Array.from({ length: 40 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--angle": i * 137.5 + "deg",
                "--distance": 20 + ((i * 13) % 39) + "vmin",
                animationDelay: 0.18 + (i % 7) * 0.07 + "s",
              } as CSSProperties
            }
          />
        ))}
      </div>
      <section>
        <Medal id={equipped} />
        <span>
          {source?.name} &nbsp; / &nbsp; 8/8 &nbsp; / &nbsp;{" "}
          {event.kind === "unlock" ? "SKIN UNLOCKED" : "DRILL PERFECTED"}
        </span>
        <strong>{name}</strong>
        <div className="finish-collection" aria-hidden="true">
          {RANGE_MAPS.map(({ id }) => (
            <i
              key={id}
              style={palette(id)}
              className={id === equipped ? "selected" : owned.includes(id) ? "earned" : ""}
            />
          ))}
        </div>
        <small>Equipped on all 6 weapons &nbsp; · &nbsp; {owned.length}/{RANGE_MAPS.length} families</small>
      </section>
      <footer className="reward-actions">
        <FinishMint id={equipped} account={account} connect={connect} />
        <button
          className="reward-resume"
          onClick={() => {
            ref.current?.close();
            resume();
          }}
        >
          BACK TO RANGE <span aria-hidden="true">↗</span>
        </button>
      </footer>
    </dialog>
  );
}
