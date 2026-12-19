import * as T from "three";

// Linear pigment maps. Generate just the coats used in the current room.
// Fine detail falls away through the mip chain instead of sparkling in motion.
export function coat(pattern: "plumes" | "guard hairs" | "scales") {
  const size = 512;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 3814;
  const grain = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5;
  const smooth = T.MathUtils.smoothstep;
  const hair = new Float32Array(size * size);
  if (pattern === "guard hairs") {
    // Lay fibres root to tip, with tufts that share a nap but split near the end.
    for (let i = 0; i < 32000; i++) {
      const x = grain() * size,
        y = grain() * size,
        bend = 5 * grain() + 3 * Math.sin(y * 0.049);
      const n = 10 + Math.floor((grain() + 0.5) * 35),
        shade = grain() * 0.56;
      for (let j = 0; j < n; j++) {
        const s = j / n;
        hair[(Math.floor(y + j) & 511) * size + (Math.floor(x + s * s * bend) & 511)] += shade * Math.sin(s * Math.PI);
      }
    }
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = y * size + x;
      let r = 1,
        g = 1,
        b = 1;
      if (pattern === "plumes") {
        // Four staggered courses of overlapping vanes, with rachis and barbs.
        const row = v * 4;
        const side = ((u * 4 + Math.floor(row) * 0.5) % 1) - 0.5,
          d = Math.abs(side);
        const arch = (row % 1) + d * d * 1.6;
        const dx = arch > 1 ? 0.5 - d : d;
        const t = arch > 1 ? (row % 1) - 1 + dx * dx * 1.6 : arch;
        const strand = Math.sin(155 * (t + dx * 0.53) + 0.6 * Math.sin(dx * 17) + grain() * 0.82);
        const shade =
          0.79 +
          0.08 * strand +
          0.12 * grain() -
          0.31 * smooth(t, 0.85, 0.985) +
          0.19 * (1 - smooth(dx, 0, 0.026)) +
          0.13 * Math.cos(t * 6);
        r = g = b = shade;
      } else if (pattern === "guard hairs") {
        const shade = 0.74 + hair[i] + 0.13 * grain();
        r = shade * 1.05;
        g = shade;
        b = shade * 0.94;
      } else {
        // The perimeter of each wing lobe is u=1, v measures the arc around it.
        const angle = Math.PI * 2 * v;
        const sector = v * 13 + Math.sin(angle * 3) * 0.33 + u * 0.16;
        const cell = sector - Math.floor(sector);
        const rim = 0.755 + 0.052 * Math.sin(angle * 4) + 0.04 * Math.sin(cell * Math.PI);
        const edge = 1 - smooth(u - rim, -0.02, 0.01);
        const vein = smooth(Math.min(cell, 1 - cell) * u, 0.003, 0.029);
        const spots = 1 - smooth(Math.hypot((u - 0.887) * 8, (cell - 0.5) * 1.6), 0.21, 0.31);
        const dust = 1 - smooth(Math.hypot((u - 0.955) * 11, Math.sin(sector * 6.283)), 0.135, 0.24);
        const eye = Math.hypot((u - 0.622) * 1.2, Math.sin((v - 0.09) * Math.PI));
        const pigment = edge * vein * (0.65 + 0.35 * u + grain() * 0.18) * smooth(u, 0.06, 0.36);
        r = g = b = 0.013 + pigment + spots * 0.98 + dust * 0.71;
        if (eye < 0.107) {
          r = g = b = eye < 0.052 ? 0.028 : eye < 0.076 ? 0.96 : eye < 0.084 ? 0.32 : 0.015;
          if (eye < 0.04) b = 0.63;
        }
      }
      pixels[i * 4] = T.MathUtils.clamp(r * 255, 0, 255);
      pixels[i * 4 + 1] = T.MathUtils.clamp(g * 255, 0, 255);
      pixels[i * 4 + 2] = T.MathUtils.clamp(b * 255, 0, 255);
      pixels[i * 4 + 3] = 255;
    }
  const map = new T.DataTexture(pixels, size, size);
  map.name = pattern;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
