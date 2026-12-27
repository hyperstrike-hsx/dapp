import type { RangeMapId } from "./mapList";

// Local CC0 excerpts. See public/audio/range/SOURCES.md for the takes and edits.
// A missing file, unavailable decoder or cancelled load leaves the procedural sound in place.
async function decode(context: BaseAudioContext, name: string, signal: AbortSignal) {
  try {
    const response = await fetch(`/audio/range/${name}.mp3`, { signal });
    if (!response.ok) return;
    const bytes = await response.arrayBuffer();
    if (signal.aborted) return;
    const buffer = await context.decodeAudioData(bytes);
    if (!signal.aborted) return buffer;
  } catch {
    /* Optional, including during map changes. */
  }
}

// Gains relative to the mastered files. Keep the quieter rooms below their local machines.
const fieldMix: Record<RangeMapId, [number, "machine" | "air" | "life"]> = {
  foundry: [0.42, "machine"],
  courtyard: [0.25, "life"],
  reactor: [0.4, "machine"],
  piazza: [0.36, "air"],
  rooftop: [0.38, "machine"],
  metro: [0.32, "machine"],
  docks: [0.34, "air"],
  hangar: [0.3, "machine"],
  bazaar: [0.25, "life"],
  outpost: [0.43, "air"],
  yard: [0.38, "air"],
  vault: [0.16, "machine"],
  canal: [0.34, "air"],
  ruin: [0.26, "life"],
  glasshouse: [0.21, "life"],
  dam: [0.52, "air"],
  cinema: [0.2, "machine"],
  eclipse:[.31,"machine"],matsuri:[.24,"life"],
  atoll:[.46,"air"],hospital:[.56,"machine"],jungle:[.38,"life"],cathedral:[.31,"air"],
  office: [0.21, "machine"],
};

export function fieldRecording(
  context: BaseAudioContext,
  map: RangeMapId,
  groups: Record<"machine" | "air" | "life", AudioNode>,
) {
  const request = new AbortController();
  const [mix, group] = fieldMix[map];
  let source: AudioBufferSourceNode | undefined;
  const ready = decode(context, map, request.signal).then((buffer) => {
    if (!buffer || request.signal.aborted) return;
    const loop = context.createBufferSource(),
      gain = context.createGain();
    loop.buffer = buffer;
    loop.loop = true;
    gain.gain.value = 0;
    loop.connect(gain).connect(groups[group]);
    loop.start(context.currentTime, Math.random() * buffer.duration);
    gain.gain.setTargetAtTime(mix, context.currentTime, 0.45);
    source = loop;
  });
  return {
    ready,
    get playing() {
      return !!source;
    },
    dispose() {
      request.abort();
      source?.stop();
      source?.disconnect();
      source = undefined;
    },
  };
}

const calls = ["moan", "growl", "snarl", "death"] as const;
type Call = (typeof calls)[number];

export function hordeRecordings() {
  const takes = new Map<Call, AudioBuffer[]>();
  const last = new Map<Call, AudioBuffer>();
  const active = new Set<AudioBufferSourceNode>();
  let request: AbortController | undefined;
  return {
    async prepare(context: BaseAudioContext) {
      if (request) return;
      request = new AbortController();
      const { signal } = request;
      // One stream per call. A slow fourth take needn't delay the first.
      await Promise.all(
        calls.map(async (kind) => {
          const clips: AudioBuffer[] = [];
          takes.set(kind, clips);
          for (let i = 0; i < 4 && !signal.aborted; i++) {
            const buffer = await decode(context, `horde/${kind}-${i}`, signal);
            if (buffer && !signal.aborted) clips.push(buffer);
          }
        }),
      );
    },
    play(kind: Call, context: BaseAudioContext, out: AudioNode, time: number, pitch: number) {
      const clips = takes.get(kind);
      if (!clips?.length) return false;
      // Leave space for attack cues during a dense wave.
      if (active.size >= (kind === "snarl" ? 10 : 7)) return true;
      const pool = clips.length === 1 ? clips : clips.filter((clip) => clip !== last.get(kind));
      const source = context.createBufferSource();
      const take = pool[Math.floor(Math.random() * pool.length)];
      last.set(kind, take);
      source.buffer = take;
      const rate = Math.max(0.72, Math.min(1.2, Math.sqrt(pitch) * (0.93 + 0.1 * Math.random())));
      source.playbackRate.setValueAtTime(rate, time);
      if (kind === "death") source.playbackRate.linearRampToValueAtTime(rate * 0.75, time + take.duration / rate);
      source.connect(out);
      source.onended = () => {
        source.disconnect();
        active.delete(source);
      };
      source.start(time);
      active.add(source);
      return true;
    },
    stop() {
      request?.abort();
      request = undefined;
      takes.clear();
      last.clear();
      for (const source of active) {
        source.stop();
        source.disconnect();
      }
      active.clear();
    },
  };
}
