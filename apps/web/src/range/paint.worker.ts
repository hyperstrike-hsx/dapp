import { paintSurface, type PaintJob } from "./pbr";

self.onmessage = ({ data }: MessageEvent<{ job: PaintJob; limit: number; id: number }>) => {
  const images = paintSurface(data.job, data.limit);
  self.postMessage({ id: data.id, images }, { transfer: Object.values(images).map((image) => image.data.buffer) });
};
