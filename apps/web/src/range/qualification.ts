import { tokenId, type FinishId, type Shot } from "../../../../packages/range-drill/index";

export const finishAddress: string = import.meta.env.VITE_RANGE_FINISH_ADDRESS?.trim() || "";
export const mintEnabled = Boolean(finishAddress) && import.meta.env.VITE_RANGE_FINISH_READ_ONLY !== "true";
const key = (id: FinishId) => "hyperstrike.qualification.999." + finishAddress.toLowerCase() + "." + id;
const receipts = new Map<FinishId, string>();
const listeners = new Set<() => void>();
export function observeReceipts(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function receipt(id: FinishId) {
  if (receipts.has(id)) return receipts.get(id);
  try {
    return localStorage.getItem(key(id)) || undefined;
  } catch {
    return undefined;
  }
}
export function consumeReceipt(id: FinishId, token: string) {
  if (receipt(id) !== token) return;
  receipts.delete(id);
  try {
    localStorage.removeItem(key(id));
  } catch {
    /* Unavailable in private sessions. */
  }
  listeners.forEach((fn) => fn());
}
function save(id: FinishId, token: string) {
  receipts.set(id, token);
  try {
    localStorage.setItem(key(id), token);
  } catch {
    /* Usable in this tab. */
  }
  listeners.forEach((fn) => fn());
}
export async function finishRequest(action: "start" | "hit" | "award", id: FinishId, fields: Record<string, unknown>) {
  if (!mintEnabled) throw Error("Minting is offline.");
  const response = await fetch("/v1/finishes/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    cache: "no-store",
    body: JSON.stringify({ contract: finishAddress, family: tokenId(id), ...fields }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Error("Could not verify this run. Complete the drill again while online.");
  return response.json();
}

// Draw the next plate during the countdown or the return stroke. A slow
// connection must never freeze a drill or take away a free local finish.
export function startQualification(id: FinishId) {
  if (!mintEnabled) return null;
  let token = "",
    next: number | undefined;
  void finishRequest("start", id, {})
    .then((result) => {
      token = result.token;
      next = result.lane;
    })
    .catch(() => {});
  return {
    takeLane() {
      const lane = next;
      next = undefined;
      return lane;
    },
    hit(shot: Shot) {
      return finishRequest("hit", id, { token, shot })
        .then((result) => {
          if (result.complete) save(id, token);
          else next = result.lane;
          return !!result.complete;
        })
        .catch(() => false);
    },
  };
}
