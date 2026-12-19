import type { LoadingManager } from "three";
import { collectSurfaces, paintSurface, type PaintJob, type PbrSet } from "./pbr";
import { textureLimit } from "./touch";

type Images = ReturnType<typeof paintSurface>;

export function surfaceQueue(manager: LoadingManager) {
  const jobs = new Map<number, { job: PaintJob; target: PbrSet }>();
  const limit = textureLimit();
  let next = 0;
  let worker: Worker | undefined;
  let timeout: ReturnType<typeof setTimeout>;
  const finish = (id: number, images: Images) => {
    const item = jobs.get(id);
    if (!item) return;
    for (const key of ["map", "normalMap", "ormMap"] as const) {
      item.target[key].image = images[key];
      item.target[key].needsUpdate = true;
    }
    jobs.delete(id);
    if (!jobs.size) dispose();
    manager.itemEnd("surface-" + id);
  };
  function dispose() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = undefined;
    jobs.clear();
  }
  function fallback() {
    worker?.terminate();
    worker = undefined;
    for (const [id, { job }] of jobs) finish(id, paintSurface(job, limit));
  }
  try {
    worker = new Worker(new URL("./paint.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ id: number; images: Images }>) => finish(data.id, data.images);
    worker.onerror = (event) => {
      event.preventDefault();
      fallback();
    };
    worker.onmessageerror = fallback;
    timeout = setTimeout(fallback, 12000);
  } catch {
    /* The builders also work synchronously where workers are blocked. */
  }

  return {
    build<T>(build: () => T) {
      if (!worker) return build();
      return collectSurfaces((job, target) => {
        const id = next++;
        jobs.set(id, { job, target });
        manager.itemStart("surface-" + id);
        try {
          if (worker) worker.postMessage({ id, job, limit });
          else fallback();
        } catch {
          fallback();
        }
      }, build);
    },
    dispose,
  };
}
