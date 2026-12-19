import { paintTree } from "./trees";
import type { Painted, TreeJob } from "./treeQueue";
self.onmessage = ({ data: { id, job } }: MessageEvent<{ id: number; job: TreeJob }>) => {
  const buffers = new Set<ArrayBuffer>();
  function pack({ image, mipmaps, wrapS, wrapT, colorSpace, generateMipmaps }: Painted) {
    buffers.add(image.data!.buffer as ArrayBuffer);
    // Mip zero and the main image point at the same memory.
    for (const level of (mipmaps ?? []) as { data: Uint8Array }[]) buffers.add(level.data.buffer as ArrayBuffer);
    return { image, mipmaps, wrapS, wrapT, colorSpace, generateMipmaps };
  }
  const { map, normal } = paintTree(job, 1);
  self.postMessage({ id, map: pack(map), normal: pack(normal) }, { transfer: [...buffers] });
};
