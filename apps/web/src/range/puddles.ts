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
    new THREE.PlaneGeometry(1, 1, kit.high ? 72 : 40, 9),
  );
  const material = kit.track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      vertexShader: /* glsl */ `
      varying vec3 sheet;
      varying vec3 splashPosition;
      void main(){
        vec3 center=instanceMatrix[3].xyz;
        float age=instanceMatrix[3].w;
        float energy=instanceMatrix[0].x;
        float a=uv.x*6.2831853;
        vec2 drift=instanceMatrix[1].xy;
        float phase=instanceMatrix[0].y;
        vec2 radial=vec2(cos(a),sin(a));
        float peak=pow(.5+.5*sin(a*11.+phase+1.6*sin(a*5.+age*3.)),3.);
        float rim=.55+.47*peak+.13*cos(7.*a+phase)+.1*sin(19.*a)+.15*dot(radial,drift);
        float h=uv.y*rim*4.*age*(1.-age);
        float radius=.018+.27*age+.105*h*h+.023*sin(a*8.+phase)*uv.y;
        vec2 offset=radial*radius+drift*(age*.15+h*.07);
        vec3 world=center+energy*vec3(offset.x,.29*h-.025*(1.-uv.y),offset.y);
        sheet=vec3(uv.y,age,rim);
        splashPosition=world;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
      fragmentShader: /* glsl */ `
      varying vec3 sheet;
      varying vec3 splashPosition;
      void main(){
        vec3 n=normalize(cross(dFdx(splashPosition),dFdy(splashPosition)));
        vec3 eye=normalize(cameraPosition-splashPosition);
        float fresnel=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);
        float lip=smoothstep(.78,.97,sheet.x);
        vec3 p=splashPosition*84.;
        float holes=sin(p.x+p.y)*cos(p.z-p.y)+.4*sin(p.z*2.+p.x);
        float film=smoothstep(.0,.32,sheet.z-.78*sheet.y*sheet.x+.19*holes);
        float foam=clamp(.17+.5*lip+.42*fresnel+.13*holes,0.,1.);
        float alpha=film*(.18+.78*foam)*(1.-smoothstep(.42,1.,sheet.y));
        gl_FragColor=vec4(mix(vec3(.12,.32,.4),vec3(1.,1.15,1.2),foam),alpha);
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
    drift: new THREE.Vector2(),
    phase: 0,
  }));
  let next = 0;
  return {
    add(p: THREE.Vector3, energy: number, level: number, direction?: THREE.Vector3) {
      const slot = slots[next++ % capacity];
      slot.center.copy(p).setY(level + 0.006);
      slot.age = 0;
      slot.energy = energy;
      slot.phase = Math.random() * Math.PI * 2;
      slot.drift.set(direction?.x ?? 0, direction?.z ?? 0);
    },
    update(dt: number) {
      mesh.count = 0;
      const data = mesh.instanceMatrix.array;
      for (const slot of slots) {
        if (slot.age >= 1) continue;
        slot.age += dt / 0.29;
        if (slot.age >= 1) continue;
        const i = 16 * mesh.count++;
        data[i] = slot.energy;
        data[i+1] = slot.phase;
        slot.drift.toArray(data,i+4);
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
  const drops = Array.from({ length: kit.high ? 288 : 120 }, () => ({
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
  function splash(p: THREE.Vector3, energy: number, direction?: THREE.Vector3) {
    if (!field.wet(p.x, p.z)) return false;
    hits[cursor++ % hits.length].set(p.x, p.z, 0, energy);
    sprayAt(p, energy, 0, direction);
    return true;
  }
  function sprayAt(p: THREE.Vector3, energy: number, level = p.y, direction?: THREE.Vector3) {
    if (energy > 0.3)
      cue?.("splash", at.set(p.x, level + 0.02, p.z), {
        gain: energy * 0.88,
        pitch: 1.55 - energy * 0.2,
      });
    if (energy > 0.48) crowns.add(p, energy, level, direction);
    const n = Math.floor(energy * (kit.high ? 72 : 36));
    const phase = Math.random()*6.28;
    for (let i = 0; i < n; i++) {
      const d = drops[next++ % drops.length],
        a = phase + i * 2.4,
        jet = energy > .65 && i % 4 === 0,
        speed = (jet ? .15 + Math.random()*.54 : .45 + Math.random()*1.76) * energy;
      d.radius = (0.0028 + 0.0037 * Math.random()) * Math.min(1, energy + 0.25);
      d.life = jet ? 1.12 : .74;
      d.level = level;
      d.p.set(p.x, level + 0.025, p.z);
      d.v.set(
        Math.sin(a) * speed + (direction?.x ?? 0)*.91,
        (jet ? 2.25 + Math.random()*2.13 : .55 + Math.random() ** 2 * 2.15) * energy,
        Math.cos(a) * speed + (direction?.z ?? 0)*.91,
      );
    }
  }
  return { field, hits, clock, splash, sprayAt };
}
