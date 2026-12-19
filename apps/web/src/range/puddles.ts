import * as THREE from "three";
import { textureLimit } from "./touch";
import type { Kit } from "./kit";
import type { Cue } from "./cues";

export type FloorWater = Pick<ReturnType<typeof foundryWater>, "field" | "hits" | "clock">;

// One height field for footprint queries, projectile hits and the wet-floor shader.
// A point on the edge of a puddle must not kick up dry concrete dust.
export function puddleField(
  size: number,
  centreZ: number,
  extent: number,
  leak: [number, number] | null,
  bias = 0,
  drainage?: (x: number, z: number) => number,
) {
  const values = new Uint8Array(size * size);
  function hash(x: number, y: number) {
    let v = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ 271828;
    v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
    return ((v ^ (v >>> 15)) >>> 0) / 4294967296;
  }
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    let s = x - i,
      t = y - j;
    s *= s * (3 - 2 * s);
    t *= t * (3 - 2 * t);
    return (
      (1 - t) * ((1 - s) * hash(i, j) + s * hash(i + 1, j)) + t * ((1 - s) * hash(i, j + 1) + s * hash(i + 1, j + 1))
    );
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size - 0.5) * extent,
        z = centreZ + ((j + 0.5) / size - 0.5) * extent;
      let h =
        0.48 * noise(x * 0.53 + 1, z * 0.53) +
        0.27 * noise(x * 1.25, z * 1.4) +
        0.15 * noise(x * 3.1, z * 3.1) +
        0.1 * noise(x * 9, z * 9);
      // Worn depressions track the centre of the hall. Preserve matte shoulders along the walls.
      if (leak) {
        h += 0.095 - 0.18 * THREE.MathUtils.smoothstep(Math.abs(x), 1.2, 6);
        const drain = (x - leak[0]) ** 2 + (z - leak[1]) ** 2;
        h = Math.max(h, 0.78 - drain * 0.36, 0.76 - (x + 0.24) ** 2 * 0.18 - (z - 0.83) ** 2 * 0.21);
      } else {
        h += bias + (drainage?.(x, z) ?? 0);
        h *= THREE.MathUtils.smoothstep(Math.min(i, j, size - 1 - i, size - 1 - j), 0, size * 0.04);
      }
      values[j * size + i] = Math.round(THREE.MathUtils.clamp(h, 0, 1) * 255);
    }
  const texture = new THREE.DataTexture(values, size, size, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const transform = new THREE.Vector3(1 / extent, 0.5, 0.5 - centreZ / extent);
  function wet(x: number, z: number) {
    const u = (x * transform.x + transform.y) * size - 0.5,
      v = (z * transform.x + transform.z) * size - 0.5;
    const i = Math.floor(u),
      j = Math.floor(v),
      t = u - i,
      s = v - j;
    if (i < 0 || j < 0 || i >= size - 1 || j >= size - 1) return false;
    const at = i + j * size;
    return (
      (1 - s) * ((1 - t) * values[at] + t * values[at + 1]) +
        s * ((1 - t) * values[at + size] + t * values[at + size + 1]) >
      0.635 * 255
    );
  }
  return { texture, transform, wet };
}

export function foundryWater(kit: Kit, cue?: Cue) {
  return surfaceWater(kit, cue, [-2.85, -8.95]);
}
export function surfaceWater(
  kit: Kit,
  cue: Cue | undefined,
  leak: [number, number] | null,
  bias = 0,
  drainage?: (x: number, z: number) => number,
) {
  const field = puddleField(Math.min(textureLimit(), kit.high ? 1024 : 512), -9, leak ? 44 : 48, leak, bias, drainage);
  kit.track(field.texture);
  const hits = Array.from({ length: kit.high ? 8 : 4 }, () => new THREE.Vector4(0, 0, 2, 0));
  const drops = Array.from({ length: kit.high ? 144 : 52 }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    life: 0,
    level: 0,
  }));
  const spray = kit.track(
    new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1),
      new THREE.MeshStandardMaterial({
        color: 0xb8deef,
        roughness: 0.08,
        metalness: 0.48,
        envMapIntensity: 2,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
      drops.length,
    ),
  );
  spray.name = "Splash droplets";
  spray.count = 0;
  spray.frustumCulled = false;
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  kit.scene.add(spray);
  kit.mirrorHidden.push(spray);
  kit.probeHidden.push(spray);
  let cursor = 0,
    next = 0,
    last = 0;
  const dummy = new THREE.Object3D(),
    up = new THREE.Vector3(0, 1, 0),
    at = new THREE.Vector3();
  const clock = { value: 0 };
  kit.updates.push((now) => {
    const dt = THREE.MathUtils.clamp((now - last) * 0.001, 0, 0.07);
    clock.value = (now * 0.001) % 1000;
    last = now;
    for (const h of hits) h.z = Math.min(2, h.z + dt);
    let count = 0;
    for (const d of drops) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.v.y -= 9.81 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < d.level) {
        d.life = 0;
        continue;
      }
      dummy.position.copy(d.p);
      dummy.quaternion.setFromUnitVectors(up, at.copy(d.v).normalize());
      dummy.scale.set(0.008, 0.009 + d.v.length() * 0.008, 0.008).multiplyScalar(Math.min(1, d.life * 9));
      dummy.updateMatrix();
      spray.setMatrixAt(count++, dummy.matrix);
    }
    spray.count = count;
    spray.visible = count > 0;
    if (count) spray.instanceMatrix.needsUpdate = true;
  });
  function splash(p: THREE.Vector3, energy: number) {
    if (!field.wet(p.x, p.z)) return false;
    hits[cursor++ % hits.length].set(p.x, p.z, 0, energy);
    sprayAt(p, energy, 0);
    return true;
  }
  function sprayAt(p: THREE.Vector3, energy: number, level = p.y) {
    if (energy > 0.3)
      cue?.("splash", at.set(p.x, level + 0.02, p.z), { gain: energy * 0.88, pitch: 1.55 - energy * 0.2 });
    const n = Math.floor(energy * (kit.high ? 36 : 14));
    for (let i = 0; i < n; i++) {
      const d = drops[next++ % drops.length],
        a = i * 2.4,
        speed = (0.25 + Math.random() * 1.55) * energy;
      d.life = 0.55;
      d.level = level;
      d.p.set(p.x, level + 0.025, p.z);
      d.v.set(Math.sin(a) * speed, (0.7 + Math.random() * 2.9) * energy, Math.cos(a) * speed);
    }
  }
  return { field, hits, clock, splash, sprayAt };
}
