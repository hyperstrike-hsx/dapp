import * as THREE from "three";
import { textureLimit } from "./touch";
import type { Kit } from "./kit";
import type { Cue } from "./cues";

export type FloorWater = Pick<
  ReturnType<typeof foundryWater>,
  "field" | "hits" | "clock"
>;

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
      (1 - t) * ((1 - s) * hash(i, j) + s * hash(i + 1, j)) +
      t * ((1 - s) * hash(i, j + 1) + s * hash(i + 1, j + 1))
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
        h = Math.max(
          h,
          0.78 - drain * 0.36,
          0.76 - (x + 0.24) ** 2 * 0.18 - (z - 0.83) ** 2 * 0.21,
        );
      } else {
        h += bias + (drainage?.(x, z) ?? 0);
        h *= THREE.MathUtils.smoothstep(
          Math.min(i, j, size - 1 - i, size - 1 - j),
          0,
          size * 0.04,
        );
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

// A short, perforated sheet thrown up around the impact. Its rim expands
// ahead of the collapsing base, then separates into the ballistic droplets.
function splashCrowns(kit: Kit) {
  const capacity = kit.high ? 6 : 3;
  const geometry = kit.track(
    new THREE.PlaneGeometry(1, 1, kit.high ? 56 : 32, 5),
  );
  const material = kit.track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      vertexShader: /* glsl */ `
      varying vec3 sheet;
      void main(){
        vec3 center=instanceMatrix[3].xyz;
        float age=instanceMatrix[3].w;
        float energy=instanceMatrix[0].x;
        float a=uv.x*6.2831853;
        float phase=dot(center.xz,vec2(12.,7.));
        float rim=.55+.23*sin(9.*a+phase)+.17*cos(14.*a)+.15*sin(21.*a+phase);
        float h=uv.y*rim*4.*age*(1.-age);
        float radius=.027+.174*age+.084*h;
        vec3 world=center+energy*vec3(cos(a)*radius,.214*h,sin(a)*radius);
        sheet=vec3(uv.y,age,rim);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
      fragmentShader: /* glsl */ `
      varying vec3 sheet;
      void main(){
        float lip=smoothstep(.71,.99,sheet.x);
        float cover=smoothstep(.08,.38,sheet.z-.5*sheet.y*sheet.x);
        float alpha=cover*(.18+.26*sheet.z+.54*lip)*(1.-smoothstep(.35,1.,sheet.y));
        gl_FragColor=vec4(mix(vec3(.23,.41,.5),vec3(1.35,1.56,1.68),lip),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    }),
  );
  const mesh = kit.track(new THREE.InstancedMesh(geometry, material, capacity));
  mesh.name = "Splash crowns";
  mesh.frustumCulled = mesh.visible = false;
  mesh.userData.prime = true;
  mesh.userData.walkThrough = true;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  kit.scene.add(mesh);
  kit.mirrorHidden.push(mesh);
  kit.probeHidden.push(mesh);
  const slots = Array.from({ length: capacity }, () => ({
    center: new THREE.Vector3(),
    age: 1,
    energy: 0,
  }));
  let next = 0;
  return {
    add(p: THREE.Vector3, energy: number, level: number) {
      const slot = slots[next++ % capacity];
      slot.center.copy(p).setY(level + 0.006);
      slot.age = 0;
      slot.energy = energy;
    },
    update(dt: number) {
      mesh.count = 0;
      const data = mesh.instanceMatrix.array;
      for (const slot of slots) {
        if (slot.age >= 1) continue;
        slot.age += dt / 0.235;
        if (slot.age >= 1) continue;
        const i = 16 * mesh.count++;
        data[i] = slot.energy;
        slot.center.toArray(data, i + 12);
        data[i + 15] = slot.age;
      }
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    },
  };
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
  const field = puddleField(
    Math.min(textureLimit(), kit.high ? 1024 : 512),
    -9,
    leak ? 44 : 48,
    leak,
    bias,
    drainage,
  );
  kit.track(field.texture);
  const hits = Array.from(
    { length: kit.high ? 8 : 4 },
    () => new THREE.Vector4(0, 0, 2, 0),
  );
  const crowns = splashCrowns(kit);
  const drops = Array.from({ length: kit.high ? 144 : 52 }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    life: 0,
    level: 0,
    radius: 0,
  }));
  const spray = kit.track(
    new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, kit.high ? 1 : 0),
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
  spray.userData.prime = true;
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
    crowns.update(dt);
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
      dummy.scale
        .set(d.radius, d.radius * (1 + d.v.length() * 0.58), d.radius)
        .multiplyScalar(Math.min(1, d.life * 9));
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
      cue?.("splash", at.set(p.x, level + 0.02, p.z), {
        gain: energy * 0.88,
        pitch: 1.55 - energy * 0.2,
      });
    if (energy > 0.48) crowns.add(p, energy, level);
    const n = Math.floor(energy * (kit.high ? 36 : 14));
    for (let i = 0; i < n; i++) {
      const d = drops[next++ % drops.length],
        a = i * 2.4,
        speed = (0.25 + Math.random() * 1.55) * energy;
      d.radius = (0.0028 + 0.0037 * Math.random()) * Math.min(1, energy + 0.25);
      d.life = 0.62;
      d.level = level;
      d.p.set(p.x, level + 0.025, p.z);
      d.v.set(
        Math.sin(a) * speed,
        (0.68 + Math.random() ** 2 * 2.25) * energy,
        Math.cos(a) * speed,
      );
    }
  }
  return { field, hits, clock, splash, sprayAt };
}
