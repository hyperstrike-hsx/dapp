import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { ARSENAL } from "./arsenalSpec";
import { RANGE_MAPS } from "./mapList";
import { fieldRecording, hordeRecordings } from "./recordings";

afterEach(() => vi.unstubAllGlobals());

it("ships a compact, sourced report for each weapon", () => {
  const credits = readFileSync(new URL("../../public/audio/range/SOURCES.md", import.meta.url), "utf8");
  const reports = new Set<string>();
  for (const { id } of ARSENAL) {
    const path = "shots/" + id + ".mp3";
    const file = readFileSync(new URL("../../public/audio/range/" + path, import.meta.url));
    expect(file.length).toBeGreaterThan(3000);
    expect(file.length).toBeLessThan(40000);
    expect(credits).toContain(path);
    reports.add(file.toString("base64"));
  }
  expect(reports.size).toBe(ARSENAL.length);
});

function audio() {
  const sources: AudioBufferSourceNode[] = [];
  const context = {
    currentTime: 0,
    decodeAudioData: vi.fn(async () => ({ duration: 2 })),
    createGain: () => ({ gain: { setTargetAtTime: vi.fn() }, connect: vi.fn() }),
    createBufferSource() {
      const node = {
        playbackRate: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
        connect: (to: AudioNode) => to,
      } as unknown as AudioBufferSourceNode;
      sources.push(node);
      return node;
    },
  } as unknown as BaseAudioContext;
  const sink = {} as AudioNode;
  return { context, sources, sink, groups: { machine: sink, air: sink, life: sink } };
}

it("ships a credited local loop per range and four takes of each horde call", async () => {
  const credits = readFileSync(new URL("../../public/audio/range/SOURCES.md", import.meta.url), "utf8");
  const fetch = vi.fn(async () => new Response(new Uint8Array([0])));
  vi.stubGlobal("fetch", fetch);
  const { context, groups, sources, sink } = audio();
  for (const { id } of RANGE_MAPS) {
    const field = fieldRecording(context, id, groups);
    await field.ready;
    expect(field.playing).toBe(true);
    expect(sources.at(-1)?.loop).toBe(true);
    field.dispose();
    expect(sources.at(-1)?.stop).toHaveBeenCalledOnce();
  }
  const voices = hordeRecordings();
  expect(voices.play("moan", context, sink, 0, 1)).toBe(false);
  await voices.prepare(context);
  for (const kind of ["moan", "growl", "snarl", "death"] as const) {
    expect(voices.play(kind, context, sink, 0, 1)).toBe(true);
  }
  voices.play("moan", context, sink, 0, 1);
  expect(sources.at(-1)?.buffer).not.toBe(sources.at(-5)?.buffer);
  voices.stop();
  expect(sources.at(-1)?.stop).toHaveBeenCalledOnce();
  expect(voices.play("moan", context, sink, 0, 1)).toBe(false);
  const files = new Set(vi.mocked(globalThis.fetch).mock.calls.map(([url]) => String(url)));
  expect(files.size).toBe(RANGE_MAPS.length + 16);
  for (const file of files) {
    expect(file).toMatch(/^\/audio\/range\//);
    expect(credits).toContain(`](${file.slice("/audio/range/".length)})`);
    expect(readFileSync(new URL("../../public" + file, import.meta.url)).length).toBeGreaterThan(5000);
  }
});

it("keeps the fallback on a failed request and ignores a late decode after leaving", async () => {
  const { context, groups, sources } = audio();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(new Uint8Array([0]))),
  );
  const missing = fieldRecording(context, "vault", groups);
  await missing.ready;
  expect(missing.playing).toBe(false);
  let resolve!: (buffer: AudioBuffer) => void;
  vi.mocked(context.decodeAudioData).mockReturnValueOnce(
    new Promise<AudioBuffer>((done) => {
      resolve = done;
    }),
  );
  const field = fieldRecording(context, "cinema", groups);
  await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledOnce());
  field.dispose();
  resolve({ duration: 1 } as AudioBuffer);
  await field.ready;
  expect(field.playing).toBe(false);
  expect(sources).toHaveLength(0);
});
