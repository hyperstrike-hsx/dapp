import { buildAnimalData, type CreateAnimalOptions } from "procedural-animals";
import { buildCoatLevels } from "./coatGeometry";

// Never spawn a second worker inside the range worker. Each resident's
// original mesh and every coat level cross the thread boundary together.
self.onmessage = async ({
  data,
}: MessageEvent<{ species: string; opts: CreateAnimalOptions }>) => {
  try {
    const body = await buildAnimalData(data.species, {
      ...data.opts,
      worker: false,
    });
    // A browser blocking WebAssembly can still draw the original animal.
    const levels = await buildCoatLevels(body).catch(() => undefined);
    const buffers = new Set<ArrayBuffer>();
    for (const field of Object.values(body)) {
      if (ArrayBuffer.isView(field) && field.buffer instanceof ArrayBuffer)
        buffers.add(field.buffer);
    }
    if (levels) buffers.add(levels.index.buffer as ArrayBuffer);
    self.postMessage(
      { type: "done", data: body, levels },
      { transfer: [...buffers] },
    );
  } catch (error) {
    self.postMessage({ type: "error", message: String(error) });
  }
};
