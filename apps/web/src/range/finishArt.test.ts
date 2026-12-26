import { readFileSync } from "node:fs";
import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { earnFinish, finishArtUrl, selectFinish } from "./families";
import { RANGE_MAPS } from "./mapList";
import { portraitFocal } from "./finishProjection";
import { compositions, fits } from "./finishComposition";
import * as stencil from "./finishStencil";
import { loadFinishArt } from "./weapon";

afterEach(() => {
  vi.restoreAllMocks();
  selectFinish(null);
});

it("ships a distinct panoramic WebP for every range reward", () => {
  const sources = new Set<string>();
  for (const { id } of RANGE_MAPS) {
    const file = readFileSync(new URL("../../public" + finishArtUrl(id), import.meta.url));
    expect(file.toString("ascii", 8, 16)).toBe("WEBPVP8 ");
    const width = file.readUInt16LE(26), height = file.readUInt16LE(28);
    expect(width).toBeGreaterThanOrEqual(1200);
    expect(width / height).toBeCloseTo(3, 0);
    sources.add(file.toString("base64"));
  }
  expect(sources.size).toBe(RANGE_MAPS.length);
});

it("gives every family a unique silhouette, contour drawing and trim pattern", () => {
  for (const layer of ["cut", "pen", "repeat"] as const) {
    const paths = RANGE_MAPS.map(({ id }) => stencil.stencils[id][layer]);
    expect(paths.every(path => path.startsWith("M"))).toBe(true);
    expect(new Set(paths).size).toBe(RANGE_MAPS.length);
  }
});

it("registers an individual focal point and secondary motif inside each print", () => {
  const motifs = new Set<string>();
  for (const { id } of RANGE_MAPS) {
    const { focal: [x,y,scale,slope], motif: [mx,my,span], contour } = compositions[id];
    for (const [px,py] of [[x,y],[mx,my]]) {
      expect(px).toBeGreaterThan(0);
      expect(px).toBeLessThan(600);
      expect(py).toBeGreaterThan(0);
      expect(py).toBeLessThan(200);
    }
    expect(scale).toBeGreaterThan(0);
    expect(Number.isFinite(slope)).toBe(true);
    expect(span).toBeGreaterThan(0);
    expect(contour).toMatch(/^M.*Z$/);
    motifs.add(contour);
  }
  expect(motifs.size).toBe(RANGE_MAPS.length);
});

it("registers all weapon portraits and keeps the AK cover aligned after a swap", () => {
  const keys = { ak47: "foundry-receiver", m4: "m4-hydro", famas: "famas-shell",
    uzi: "uzi-stripe", rifle: "rifle-walnut", deagle: "deagle-fold" } as const;
  for (const { id } of RANGE_MAPS) {
    for (const gun of Object.keys(keys) as (keyof typeof keys)[]) {
      const [x, y, scale, slope] = portraitFocal(keys[gun], id);
      expect([x, y].every(n => n > 0 && n < 1)).toBe(true);
      expect(Math.abs(slope)).toBeLessThan(.25);
      expect(scale).toBeCloseTo(compositions[id].focal[2] * fits[gun][id]![2]);
    }
    expect(portraitFocal("foundry-cover", id)).toEqual(portraitFocal(keys.ak47, id));
  }
});

it("shares the drill preload, discards late swaps and frees textures on exit", () => {
  const masks: THREE.Texture[] = [];
  vi.spyOn(stencil, "finishStencil").mockImplementation(() => {
    const mask = new THREE.CanvasTexture({} as HTMLCanvasElement);
    vi.spyOn(mask, "dispose");
    masks.push(mask);
    return mask;
  });
  const requests = new Map<string, () => THREE.Texture>();
  const load = vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((url, onLoad) => {
    const texture = new THREE.Texture<HTMLImageElement>();
    vi.spyOn(texture, "dispose");
    requests.set(url, () => {
      onLoad?.(texture);
      return texture;
    });
    return texture;
  });
  const art = loadFinishArt(new THREE.Group(), 16, "foundry");
  art.ready();
  earnFinish("foundry");
  expect(load).toHaveBeenCalledTimes(1);
  const first = requests.get(finishArtUrl("foundry"))!();
  expect(first.colorSpace).toBe(THREE.SRGBColorSpace);
  earnFinish("rooftop");
  earnFinish("metro");
  const current = requests.get(finishArtUrl("metro"))!();
  const late = requests.get(finishArtUrl("rooftop"))!();
  expect(late.dispose).toHaveBeenCalledOnce();
  expect(current.dispose).not.toHaveBeenCalled();
  selectFinish("foundry");
  expect(load).toHaveBeenCalledTimes(3);
  earnFinish("dam");
  art.dispose();
  expect(requests.get(finishArtUrl("dam"))!().dispose).toHaveBeenCalledOnce();
  expect(masks).toHaveLength(2);
  masks.forEach(mask => expect(mask.dispose).toHaveBeenCalledOnce());
  expect(first.dispose).toHaveBeenCalledOnce();
  expect(current.dispose).toHaveBeenCalledOnce();
  selectFinish("rooftop");
  expect(load).toHaveBeenCalledTimes(4);
});
