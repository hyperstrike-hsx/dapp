import { LoadingManager } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { paintSurface, retile, steel, type PaintJob } from "./pbr";
import { surfaceQueue } from "./surfaceQueue";

afterEach(() => vi.unstubAllGlobals());

it.each(["worker", "failure", "cancel"])("handles surface generation and tiled copies on %s", (mode) => {
  let reply!: () => void;
  const terminate = vi.fn(),
    loaded = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      terminate = terminate;
      onmessage!: (event: unknown) => void;
      onerror!: (event: unknown) => void;
      postMessage({ job, limit, id }: { job: PaintJob; limit: number; id: number }) {
        reply = () =>
          mode === "failure"
            ? this.onerror({ preventDefault: vi.fn() })
            : this.onmessage({ data: { id, images: paintSurface(job, limit) } });
      }
    },
  );
  const queue = surfaceQueue(new LoadingManager(loaded));
  const paint = () => steel(2, [82, 95, 120], 0.3, 5, 16);
  const original = paint();
  const surface = queue.build(paint);
  const copy = retile(surface, 3, 2);
  expect(loaded).not.toHaveBeenCalled();
  if (mode === "cancel") queue.dispose();
  reply();
  expect(terminate).toHaveBeenCalledOnce();
  if (mode === "cancel") {
    expect(loaded).not.toHaveBeenCalled();
    expect(copy.map.image.width).toBe(1);
    return;
  }
  expect(loaded).toHaveBeenCalledOnce();
  for (const key of ["map", "normalMap", "ormMap"] as const) {
    expect(copy[key].image).toEqual(original[key].image);
    expect(copy[key].repeat.toArray()).toEqual([3, 2]);
  }
});
