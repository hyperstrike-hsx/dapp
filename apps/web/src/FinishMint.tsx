import { useRef, useState } from "react";
import { families, finishArtUrl } from "./range/families";
import { finishAddress, mintEnabled } from "./range/qualification";
import { RANGE_MAPS, type RangeMapId } from "./range/mapList";
import type { useFinishWallet } from "./finishWallet";

export type MintProps = {
  id: RangeMapId;
  account: ReturnType<typeof useFinishWallet>;
  connect: () => Promise<boolean>;
};

export function finishPattern(id: RangeMapId) {
  const [, base, ink, foil] = families[id];
  const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
  return `url("${finishArtUrl(id)}") 40% center / cover no-repeat, linear-gradient(115deg, ${hex(base)} 0 34%, ${hex(ink)} 34% 50%, ${hex(base)} 50% 56%, ${hex(foil)} 56% 61%, ${hex(ink)} 61% 76%, ${hex(base)} 76%)`;
}

export function FinishMint({ id: feature, account, connect }: MintProps) {
  // Connecting can repopulate the briefing. Always review the family that was clicked.
  const [review, setReview] = useState<RangeMapId | null>(null);
  const id = review ?? feature;
  const dialog = useRef<HTMLDialogElement>(null);
  const [connecting, setConnecting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [name] = families[id];
  const range = RANGE_MAPS.find((m) => m.id === id)!;
  const { wallet, owned, status, busy, checked, checkFailed } = account;
  const minted = checked && owned.includes(id);
  const link = async () => {
    setConnecting(true);
    setFailed(false);
    try {
      setFailed(!(await connect()));
    } finally {
      setConnecting(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className="mint-family"
        aria-haspopup="dialog"
        onClick={() => {
          setReview(feature);
          account.clear();
          setFailed(false);
          dialog.current?.showModal();
        }}
      >
        <svg
          width="20"
          height="22"
          viewBox="0 0 24 26"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <path d="m12 1 10 6v12l-10 6-10-6V7zM2 7l10 6 10-6M12 13v12M7 4l10 6" />
        </svg>
        {minted
          ? "IN WALLET"
          : busy
            ? "MINT PENDING"
            : finishAddress && !mintEnabled
              ? "MINT PAUSED"
              : "MINT SKIN · 1 HYPE"}
        <span aria-hidden="true">↗</span>
      </button>
      <dialog
        ref={dialog}
        className="finish-ticket"
        aria-label="Review skin mint"
        onClose={() => setReview(null)}
        onCancel={(e) => e.stopPropagation()}
      >
        <div className="finish-band" style={{ background: finishPattern(id) }} />
        <article>
          <header>
            <span>
              RANGE {range.code} &nbsp; / &nbsp; {range.name}
            </span>
            <button type="button" aria-label="Close mint review" onClick={() => dialog.current?.close()}>
              ×
            </button>
          </header>
          <h2>{name}</h2>
          <select
            className="mint-choice"
            aria-label="Skin family to mint"
            value={id}
            disabled={busy || connecting}
            onChange={(event) => {
              setReview(event.target.value as RangeMapId);
              account.clear();
              setFailed(false);
            }}
          >
            {RANGE_MAPS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.code} · {families[entry.id][0]} / {entry.name}{owned.includes(entry.id) ? " (in wallet)" : ""}
              </option>
            ))}
          </select>
          <p>
            {minted
              ? "This wallet owns the family for all six weapons. Connect it on another device to restore the skins."
              : "Mint now for all six weapons, or hit 8/8 to unlock this family for free on this device. A mint follows your wallet across devices."}
          </p>
          <dl>
            <dt>Network</dt>
            <dd>HyperEVM · 999</dd>
            {finishAddress && (
              <>
                <dt>Collection</dt>
                <dd>
                  <a href={`https://hyperevmscan.io/address/${finishAddress}`} target="_blank" rel="noopener noreferrer" title={finishAddress}>
                    {finishAddress.slice(0, 6)}…{finishAddress.slice(-4)} ↗
                  </a>
                </dd>
              </>
            )}
            <dt>Ownership</dt>
            <dd>Permanent · Non-transferable</dd>
            {!minted && (
              <>
                <dt>Real payment</dt>
                <dd>1 HYPE + network gas</dd>
              </>
            )}
          </dl>
          <p>Predictions use paper funds. Skin minting is optional and uses real HYPE.</p>
          {wallet && <code>{wallet}</code>}
          <p role="status">
            {failed
              ? "Wallet connection failed. Check your wallet and try again."
              : status ||
                (!finishAddress
                  ? "Preview only. Minting is offline in this build."
                  : !mintEnabled && !minted
                    ? "Minting is paused. Existing wallet skins are still available."
                    : checkFailed
                      ? "Could not read your wallet. Retry on HyperEVM."
                      : wallet && !checked
                        ? "Checking your collection…"
                        : minted
                          ? "In your wallet"
                          : "Ready to mint. No challenge required.")}
          </p>
          <footer>
            <button type="button" onClick={() => dialog.current?.close()}>
              {minted ? "DONE" : "BACK"}
            </button>
            {mintEnabled &&
              !minted &&
              (!wallet || checkFailed ? (
                <button type="button" disabled={connecting || busy} onClick={() => void link()}>
                  {connecting ? "CONNECTING…" : checkFailed ? "RETRY WALLET" : "CONNECT WALLET"}
                </button>
              ) : (
                <button type="button" disabled={!checked || busy} onClick={() => void account.mint(id)}>
                  {busy ? "PENDING…" : "MINT · 1 HYPE + GAS"}
                </button>
              ))}
          </footer>
        </article>
      </dialog>
    </>
  );
}
