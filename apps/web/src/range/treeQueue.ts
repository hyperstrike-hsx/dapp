import * as T from "three";
import { drawnOnce } from "./memory";
import type { TreePart } from "./trees";

export type TreeJob = { sakura?: boolean; part: TreePart; size: number; seed: number; high: boolean; limit: number };
export type Painted = Pick<T.DataTexture, "image" | "mipmaps" | "wrapS" | "wrapT" | "colorSpace" | "generateMipmaps">;
type Pair = { map: Painted; normal: Painted };

export function treeQueue(manager: T.LoadingManager, anisotropy: number) {
  const pending = new Map<number, { finish: (result: Pair) => void; fallback: () => Pair }>();
  let next = 0,
    worker: Worker | undefined,
    failed = false,
    timeout: ReturnType<typeof setTimeout>;
  function close() {
    worker?.terminate();
    worker = undefined;
    clearTimeout(timeout);
    pending.clear();
  }
  function retry() {
    failed = true;
    for (const job of pending.values()) job.finish(job.fallback());
  }
  function request(job: TreeJob, fallback: () => { map: T.DataTexture; normal: T.DataTexture }) {
    if (failed || typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return fallback();
    if (!worker) {
      try {
        worker = new Worker(new URL("./tree.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = ({ data }) => pending.get(data.id)?.finish(data);
        worker.onmessageerror = retry;
        worker.onerror = (e) => {
          e.preventDefault();
          retry();
        };
        timeout = setTimeout(retry, 12000);
      } catch {
        failed = true;
        return fallback();
      }
    }
    const make = () => {
      const tex = drawnOnce(new T.DataTexture(new Uint8Array(4), 1, 1));
      tex.anisotropy = anisotropy;
      tex.minFilter = T.LinearMipmapLinearFilter;
      tex.magFilter = T.LinearFilter;
      return tex;
    };
    const map = make(),
      normal = make();
    const id = next++,
      key = "tree-atlas-" + id;
    manager.itemStart(key);
    pending.set(id, {
      fallback,
      finish(pair) {
        for (const [target, source] of [
          [map, pair.map],
          [normal, pair.normal],
        ] as const) {
          target.image = source.image;
          target.mipmaps = source.mipmaps;
          target.wrapS = source.wrapS;
          target.wrapT = source.wrapT;
          target.colorSpace = source.colorSpace;
          target.generateMipmaps = source.generateMipmaps;
          target.needsUpdate = true;
        }
        pending.delete(id);
        if (!pending.size) close();
        manager.itemEnd(key);
      },
    });
    worker.postMessage({ id, job });
    return { map, normal };
  }
  return { request, dispose: close };
}
