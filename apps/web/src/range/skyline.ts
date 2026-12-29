import type { RangeMapId } from "./mapList";

// Eight groups (four wall finishes, mirrored and distant), then the lamp list.
export function checkDistrict(data: Float32Array) {
  let offset = 0;
  for (let group = 0; group < 8; group++) {
    const n = data[offset++];
    if (!Number.isSafeInteger(n) || n < 0 || offset + n * 104 > data.length)
      throw Error("Invalid skyline section");
    offset += n * 104;
  }
  if ((data.length - offset) % 6) throw Error("Invalid skyline lights");
  return data;
}

export async function loadDistrict(
  id: RangeMapId,
  high: boolean,
  signal: AbortSignal,
) {
  if (!["office", "hospital", "rooftop"].includes(id)) return;
  const path = "/scenery/district-" + (high ? "high" : "lite") + ".bin.gz";
  const response = await fetch(path, { signal });
  if (!response.ok || !response.body) throw Error("Unavailable district");
  return decodeDistrict(await response.arrayBuffer());
}

export async function decodeDistrict(bytes: ArrayBuffer) {
  // Some hosts advertise Content-Encoding: gzip and fetch already decoded
  // the payload. Static file servers may instead send the compressed bytes.
  const signature = new Uint8Array(bytes, 0, 2);
  if (signature[0] === 31 && signature[1] === 139) {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    bytes = await new Response(stream).arrayBuffer();
  }
  return checkDistrict(new Float32Array(bytes));
}
