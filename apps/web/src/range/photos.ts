import * as THREE from "three";
import { drawnOnce } from "./memory";
import { heightFromNormal, registerRelief } from "./relief";
import { leanAssets } from "./touch";
import type { PhotoRequest, PhotoResult } from "./photo.worker";

type Track = <T extends { dispose(): void }>(item: T) => T;

// One decoder per world. Retiled instances share the same source, GPU upload
// and height field, even when requested before the first copy has loaded.
export function photoLoader(manager: THREE.LoadingManager, track: Track) {
  const textures = new Map<string, THREE.Texture>();
  const pending = new Map<string, { texture: THREE.DataTexture; depth?: number }>();
  const loader = new THREE.TextureLoader(manager);
  let worker: Worker | undefined;
  let disposed = false;
  let timeout: ReturnType<typeof setTimeout>;
  const relief = (texture: THREE.Texture, depth: number, pixels: Uint8Array) => {
    const height = track(new THREE.DataTexture(pixels, 512, 512, THREE.RedFormat));
    height.wrapS = height.wrapT = THREE.RepeatWrapping;
    height.magFilter = THREE.LinearFilter;
    height.minFilter = THREE.LinearMipmapLinearFilter;
    height.generateMipmaps = true;
    height.needsUpdate = true;
    registerRelief(texture, height, "r", depth);
  };
  const finish = ({ url, image, relief: pixels }: PhotoResult) => {
    const task = pending.get(url);
    if (!task || disposed) return;
    pending.delete(url);
    if (!pending.size) {
      clearTimeout(timeout);
      worker?.terminate();
      worker = undefined;
    }
    if (image) {
      task.texture.image = image;
      task.texture.needsUpdate = true;
      if (pixels && task.depth) relief(task.texture, task.depth, pixels);
    } else {
      // Retry with the browser's image loader if a worker or codec was blocked.
      loader.load(url, (loaded) => {
        if (disposed) return;
        const { width, height } = loaded.image as HTMLImageElement;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.translate(0, height);
        ctx.scale(1, -1);
        ctx.drawImage(loaded.image as HTMLImageElement, 0, 0);
        const rgba = ctx.getImageData(0, 0, width, height).data;
        const channels = task.texture.format === THREE.RedFormat ? 1 : task.texture.format === THREE.RGFormat ? 2 : 4;
        const data = new Uint8Array(width * height * channels);
        for (let i = 0; i < data.length; i++) data[i] = rgba[Math.floor(i / channels) * 4 + (i % channels)];
        task.texture.image = { data, width, height };
        task.texture.needsUpdate = true;
        if (task.depth) {
          const heightData = heightFromNormal(loaded.image as HTMLImageElement);
          if (heightData) relief(task.texture, task.depth, heightData);
        }
      });
    }
    manager.itemEnd(url);
  };
  if (!leanAssets() && typeof OffscreenCanvas !== "undefined" && typeof Worker !== "undefined") {
    try {
      worker = new Worker(new URL("./photo.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<PhotoResult>) => finish(data);
      const retry = () => {
        for (const url of pending.keys()) finish({ url });
      };
      worker.onerror = (event) => {
        event.preventDefault();
        retry();
      };
      worker.onmessageerror = retry;
      timeout = setTimeout(retry, 15000);
    } catch {
      /* Use the image loader below. */
    }
  }
  track({
    dispose() {
      disposed = true;
      clearTimeout(timeout);
      worker?.terminate();
      pending.clear();
      textures.clear();
    },
  });
  return (url: string, depth?: number) => {
    const existing = textures.get(url);
    if (existing) return track(existing.clone());
    let texture: THREE.Texture;
    if (worker) {
      const channels = url.endsWith("/roughness.jpg") ? 2 : url.endsWith("/ao.jpg") ? 1 : 4;
      const placeholder = drawnOnce(new THREE.DataTexture(new Uint8Array(4), 1, 1));
      placeholder.minFilter = THREE.LinearMipmapLinearFilter;
      placeholder.magFilter = THREE.LinearFilter;
      placeholder.generateMipmaps = true;
      placeholder.needsUpdate = true;
      pending.set(url, { texture: placeholder, depth });
      manager.itemStart(url);
      worker.postMessage({ url, channels, relief: !!depth } satisfies PhotoRequest);
      texture = placeholder;
    } else {
      texture = loader.load(url, (loaded) => {
        if (!depth || disposed) return;
        const pixels = heightFromNormal(loaded.image as HTMLImageElement);
        if (pixels) relief(loaded, depth, pixels);
      });
    }
    textures.set(url, texture);
    return track(texture);
  };
}
