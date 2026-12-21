import { createRangeSound } from "./sound";
import { afterEach, expect, it, vi } from "vitest";
import { createSoundBank } from "./ambience";

afterEach(() => vi.unstubAllGlobals());

it.each(["unavailable", "rejected"])(
  "caches silence when offline rendering is %s",
  async (mode) => {
    vi.stubGlobal(
      "OfflineAudioContext",
      mode === "unavailable"
        ? undefined
        : class {
            constructor() {
              throw Error("Renderer unavailable");
            }
          },
    );
    const sound = createRangeSound("ruin");
    sound.dispose();
    const bank = createSoundBank();
    expect(bank.taken("timberSnap")).toBeNull();
    const first = bank.voice("timberSnap");
    const result = await first;
    expect(result).toHaveLength(0);
    expect(bank.taken("timberSnap")).toBe(result);
    expect(bank.voice("timberSnap")).toBe(first);
    await bank.prepare("ruin");
    expect(bank.taken("splash")).toEqual([]);
    bank.dispose();
    expect(bank.taken("timberSnap")).toBeNull();
  },
);
