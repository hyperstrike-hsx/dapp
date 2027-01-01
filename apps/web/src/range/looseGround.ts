import * as T from "three";
import type { Body, ContactEquation } from "cannon-es";

export const soils = new WeakMap<T.Scene, ReturnType<typeof looseGround>>();

// Cannon emits first contact for each body pair, not every frame it rests.
// Use the actual contact patch centre and normal velocity, not the mesh pivot.
export function bindSoil(scene: T.Scene, floor: Body) {
  const soil = soils.get(scene);
  if (!soil) return;
  floor.addEventListener(
    "collide",
    ({ contact: c, body }: { contact: ContactEquation; body: Body }) => {
      const v = Math.abs(c.getImpactVelocityAlongNormal());
      if (v < 0.65) return;
      const r = c.bi === floor ? c.ri : c.rj;
      soil.drop(
        floor.position.x + r.x,
        floor.position.z + r.z,
        body.mass,
        v,
        body.boundingRadius,
      );
    },
  );
}

// Keep the fine lattice in the playable lane. The outer apron retains world UVs.
export function looseGround(
  w: number,
  d: number,
  z: number,
  snow: boolean,
  compact = false,
) {
  const rate = compact ? 12 : 16,
    nx = 22 * rate,
    ny = 40 * rate,
    row = nx + 1;
  const g = new T.PlaneGeometry(w, d, nx, ny);
  const p = g.attributes.position as T.BufferAttribute,
    n = g.attributes.normal as T.BufferAttribute,
    uv = g.attributes.uv;
  p.setUsage(T.DynamicDrawUsage);
  n.setUsage(T.DynamicDrawUsage);
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * row + i,
        x = i === 0 ? -w / 2 : i === nx ? w / 2 : (i - nx / 2) / rate,
        y = j === 0 ? d / 2 : j === ny ? -d / 2 : (ny / 2 - j) / rate;
      p.setXYZ(k, x, y, 0);
      uv.setXY(k, x / w + 0.5, y / d + 0.5);
    }
  g.userData.dentDepth = 0.1;
  g.computeBoundingBox();
  g.boundingBox!.expandByVector(new T.Vector3(0, 0, 0.1));
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.1;

  // A compacted core hardens under repeated pressure. Loose material piles
  // up at its edges, more in sand where less of it compresses into air gaps.
  function press(
    x: number,
    worldZ: number,
    angle: number,
    width: number,
    length: number,
    depth: number,
    boot = false,
  ) {
    const cx = nx / 2 + x * rate,
      cy = ny / 2 + (worldZ - z) * rate;
    const reach = Math.ceil(Math.max(width, length) * rate * 1.65) + 1;
    const l = Math.max(2, Math.floor(cx) - reach),
      r = Math.min(nx - 2, Math.ceil(cx) + reach);
    const top = Math.max(2, Math.floor(cy) - reach),
      bottom = Math.min(ny - 2, Math.ceil(cy) + reach);
    if (l > r || top > bottom) return;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (let j = top; j <= bottom; j++)
      for (let i = l; i <= r; i++) {
        const dx = (i - cx) / rate,
          dz = (j - cy) / rate;
        const u = (dx * c - dz * s) / width,
          v = (dx * s + dz * c) / length;
        // Rounded heel, narrower instep and a wide forefoot.
        const distance = boot
          ? Math.min(
              Math.hypot(u * 0.95, (v + 0.37) / 0.68),
              Math.hypot(u * 1.12, (v - 0.5) / 0.52),
            )
          : Math.hypot(u, v);
        if (distance > 1.65) continue;
        const k = j * row + i,
          h = p.getZ(k);
        const pressure = boot
          ? 1 - T.MathUtils.smoothstep(distance, 0.37, 1.05)
          : Math.exp(-3.1 * distance ** 2);
        const rim =
          (snow ? 0.115 : 0.205) * Math.exp(-17 * (distance - 1.17) ** 2);
        const cut =
          depth * (rim - pressure * Math.max(0.28, 1 + Math.min(h, 0) * 8));
        p.setZ(k, T.MathUtils.clamp(h + cut, -0.095, 0.029));
      }
    for (let j = top - 1; j <= bottom + 1; j++) {
      for (let i = l - 1; i <= r + 1; i++) {
        const k = j * row + i,
          dx = (p.getZ(k - 1) - p.getZ(k + 1)) * rate * 0.5,
          dy = (p.getZ(k + row) - p.getZ(k - row)) * rate * 0.5;
        const inv = 1 / Math.hypot(dx, dy, 1);
        n.setXYZ(k, dx * inv, dy * inv, inv);
      }
      for (const attr of [p, n])
        attr.addUpdateRange(3 * (j * row + l - 1), 3 * (r - l + 3));
    }
    p.needsUpdate = n.needsUpdate = true;
  }
  function dent(at: T.Vector3) {
    const r = snow ? 0.165 : 0.14;
    press(at.x, at.z, 0, r, r, 0.063);
  }
  function step(at: T.Vector3, yaw: number, side: number, load: number) {
    if (snow) return;
    press(
      at.x + side * 0.115 * Math.cos(yaw),
      at.z - side * 0.115 * Math.sin(yaw),
      yaw - side * 0.09,
      0.102,
      0.205,
      0.028 * load,
      true,
    );
  }
  function drop(
    x: number,
    worldZ: number,
    mass: number,
    speed: number,
    radius: number,
  ) {
    const energy = 0.5 * mass * speed * speed;
    if (energy < 0.055) return;
    const patch = T.MathUtils.clamp(0.07 + radius * 0.42, 0.08, 0.42);
    const depth =
      (snow ? 0.019 : 0.013) * Math.log1p(energy / (patch * patch * 38));
    if (depth > 0.002)
      press(x, worldZ, 0, patch, patch, Math.min(0.075, depth));
  }
  // Use the same two triangles per cell as PlaneGeometry, including its
  // diagonal. A bilinear sample can leave a small shard above the slope.
  function height(x: number, worldZ: number) {
    const u = nx / 2 + x * rate,
      v = ny / 2 + (worldZ - z) * rate;
    const i = Math.floor(u),
      j = Math.floor(v);
    if (i < 1 || i >= nx - 1 || j < 1 || j >= ny - 1) return 0;
    const dx = u - i,
      dz = v - j,
      k = i + j * row;
    const right = p.getZ(k + 1),
      bottom = p.getZ(k + row);
    return dx + dz <= 1
      ? p.getZ(k) * (1 - dx - dz) + right * dx + bottom * dz
      : p.getZ(k + row + 1) * (dx + dz - 1) +
          right * (1 - dz) +
          bottom * (1 - dx);
  }
  return { g, dent, step, drop, height };
}
