import { heightFromNormal } from "./relief";

export type PhotoRequest = { url: string; channels: number; relief: boolean };
export type PhotoResult = {
  url: string;
  image?: { width: number; height: number; data: Uint8Array };
  relief?: Uint8Array | null;
};

// JPEGs are opaque. Read once on the worker, packing grayscale maps into just
// the channels the material samples. Row zero in a DataTexture is the bottom.
self.onmessage = async ({ data: request }: MessageEvent<PhotoRequest>) => {
  const { url, channels } = request;
  let bitmap: ImageBitmap | undefined;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" });
    const { width, height } = bitmap;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.translate(0, height);
    ctx.scale(1, -1);
    ctx.drawImage(bitmap, 0, 0);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const data = channels === 4 ? new Uint8Array(rgba.buffer) : new Uint8Array(width * height * channels);
    if (channels < 4) {
      for (let i = 0, j = 0; i < rgba.length; i += 4) {
        data[j++] = rgba[i];
        if (channels === 2) data[j++] = rgba[i + 1];
      }
    }
    const relief = request.relief ? heightFromNormal(bitmap) : null;
    const result: PhotoResult = { url, image: { width, height, data }, relief };
    self.postMessage(result, { transfer: relief ? [data.buffer, relief.buffer] : [data.buffer] });
  } catch {
    self.postMessage({ url });
  } finally {
    bitmap?.close();
  }
};
