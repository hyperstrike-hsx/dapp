import * as T from "three";
import { anatomy, marineLife } from "./marine";
import type { Kit } from "../kit";
import type { Cue } from "../cues";

const { sin, cos, abs, PI } = Math;
const black = 0x090d20,
  white = 0xfff5dc,
  cyan = 0x1ceeff,
  orange = 0xff5603,
  yellow = 0xffdf00;
const patterns = [
  ["Clownfish", 0.064, 0.04, orange, 0.66],
  ["Regal tang", 0.092, 0.036, 0x1851ff, 0.94],
  ["Copperband butterflyfish", 0.11, 0.031, white, 0.84],
  ["Emperor angelfish", 0.101, 0.039, 0x2269e3, 1.08],
  ["Parrotfish", 0.071, 0.053, 0x00b895, 1.26],
] as const;

function reefFish(kit: Kit, time: { value: number }, species: number) {
  const [name, h, w, base] = patterns[species];
  const { oval, skin, batch } = anatomy(kit, time);
  const c = species === 0 ? orange : species === 4 ? 0x00d3c7 : yellow;
  const g = new T.SphereGeometry(1, 38, 26),
    p = g.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const u = p.getZ(j),
      y = p.getY(j);
    const snout = species === 2 ? Math.max(0, -u - 0.78) : 0;
    p.setXYZ(
      j,
      p.getX(j) * w * (1 - u * 0.33),
      y * h * (1 - 0.33 * u) + 0.007 * (1 - u * u) - snout * 0.113,
      u * 0.149 - snout * 0.197,
    );
  }
  skin(g, (_, y, z) => {
    const band = abs(z + 0.018 * sin(y * 34) + 0.019);
    if (species === 0) {
      const edge = Math.min(
        abs(z + 0.082 - y * 0.21) - 0.013,
        band - 0.024,
        abs(z - 0.093) - 0.011,
      );
      return edge < 0 ? white : edge < 0.012 ? black : orange;
    }
    if (species === 1)
      return z > 0.105
        ? yellow
        : (z > -0.08 && abs(y - 0.028 + 0.022 * sin(z * 28)) < 0.021) ||
            (z > 0.026 && abs(y + 0.004) < 0.043)
          ? black
          : base;
    if (species === 2)
      return cos((z - 0.012 * y) * 82) > 0.23
        ? 0xd86205
        : cos(z * 82) > -0.42
          ? yellow
          : white;
    if (species === 3)
      return z < -0.076
        ? black
        : sin(y * 177 + 4 * z + 174 * z * z) > 0.16
          ? yellow
          : base;
    return y > 0.04
      ? 0x176e7d
      : sin(78 * z + 23 * y) > 0.78
        ? 0xda338a
        : y < -0.03
          ? 0x5dfbbb
          : base;
  });
  // Cupped fin rays fan out from the caudal peduncle. Separate upper and
  // anal fins follow the body silhouette with long streamers on the angels.
  const tail = new T.PlaneGeometry(1, 1, 7, 14),
    v = tail.attributes.position;
  for (let j = 0; j < v.count; j++) {
    const a = v.getX(j) + 0.5,
      b = v.getY(j) * 2;
    v.setXYZ(
      j,
      0.005 * sin(b * 14) * a,
      b * (0.017 + 0.046 * a),
      0.112 + a * (0.076 + (species === 1 ? 0.051 : 0.022) * b * b),
    );
  }
  skin(tail, (_, y, z) => (abs(y) > 0.05 || z > 0.202 ? black : c), 1);
  for (const d of [-1, 1]) {
    const fin = new T.PlaneGeometry(1, 1, 17, 5),
      pos = fin.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const a = pos.getX(j) + 0.5,
        b = pos.getY(j) + 0.5,
        arch = sin(PI * a);
      const veil = species === 2 || species === 3;
      pos.setXYZ(
        j,
        0.003 * sin(a * 24),
        0.009 + d * h * (0.45 + 0.32 * arch + b * arch * (veil ? 0.65 : 0.44)),
        (a - 0.5) * 0.216 + b * 0.046 + (veil ? 0.061 : 0) * a * b,
      );
    }
    skin(
      fin,
      (_, y) => (abs(y) > h * 1.14 ? black : species === 3 ? cyan : c),
      0.56,
    );
    oval(
      c,
      [d * w, -0.016, -0.009],
      [0.005, 0.018, 0.052],
      0.36,
      d * 0.38,
      0.87,
    );
    const x = d * w * 0.8;
    oval(
      species === 1 ? cyan : yellow,
      [x, 0.022, -0.097],
      [0.01, 0.016, 0.016],
    );
    oval(black, [x + d * 0.005, 0.022, -0.098], [0.009, 0.013, 0.013]);
    oval(white, [x + d * 0.013, 0.027, -0.101], [0.002, 0.003, 0.003]);
    if (species === 2)
      oval(black, [d * 0.013, 0.088, 0.054], [0.007, 0.014, 0.014]);
  }
  oval(
    species === 4 ? 0xff956b : black,
    [0, species === 2 ? -0.022 : 0, species === 2 ? -0.192 : -0.147],
    [0.011, 0.004, 0.006],
  );
  return batch(
    name,
    kit.high ? 14 : 10,
    `
    float wave=sin(beat-position.z*12.);
    float tail=smoothstep(-.06,.228,position.z);
    transformed.x+=wave*.058*tail;
    transformed.z-=.015*wave*wave*tail;
    transformed.x+=flex.x*.012*sin(beat*1.74+position.y*90.);
  `,
    `
    vec2 grid=skinAt.zy*vec2(99.,120.);
    grid.x+=.5*mod(floor(grid.y),2.);
    float scale=smoothstep(.31,.53,length(fract(grid)-.5));
    float light=sin(skinAt.z*66.+seconds*2.)*cos(skinAt.y*73.-seconds);
    diffuseColor.rgb*=1.24+.32*light-.21*scale;
    diffuseColor.rgb+=vec3(.01,.048,.056)*scale;`,
  );
}

export function reef(kit: Kit, cue?: Cue) {
  const time = { value: 0 },
    wildlife = marineLife(kit, time, cue);
  const schools = patterns.map((_, i) => reefFish(kit, time, i));
  const pose = new T.Object3D(),
    origin = new T.Vector3(3.9, 1.38, 5.12);
  const feed = kit.track(
    new T.InstancedMesh(
      kit.track(new T.IcosahedronGeometry(0.024, 1)),
      kit.track(new T.MeshStandardMaterial({ roughness: 0.7 })),
      36,
    ),
  );
  const rings = kit.track(
    new T.InstancedMesh(
      kit.track(new T.RingGeometry(0.86, 1, 28).rotateX(-PI / 2)),
      kit.track(
        new T.MeshBasicMaterial({
          color: 0xe6ffff,
          opacity: 0.65,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      ),
      12,
    ),
  );
  feed.name = "Reef feed cast";
  rings.name = "Feed ripples";
  for (const m of [rings, feed]) {
    kit.scene.add(m);
    m.visible = false;
    m.frustumCulled = false;
    m.userData.infrastructure = true;
    m.renderOrder = 5;
  }
  const bits = Array.from({ length: feed.count }, (_, i) => {
    feed.setColorAt(i, new T.Color(i % 3 ? 0xff9928 : 0xffe6a3));
    return {
      duration: 0.69 + 0.173 * sin(i * 1.25),
      delay: 0.008 * i,
      x: 6.06 + sin(i * 7.5) * 0.88,
      z: 4.16 + 1.07 * cos(i * 2.39),
    };
  });
  const shoals = schools.map((school, k) =>
    Array.from({ length: school.count }, (_, i) => ({
      pos: new T.Vector3(),
      yaw: 0,
      home: [4.21, 1.6, -4.24, -12, -20][k] - Math.floor(i / 7) * 2.34,
      bite: bits[(i + 7 * k) % bits.length],
    })),
  );
  let scatter = 0,
    feeding = false,
    cast = 10,
    splashed = false,
    initialized = false;
  const spook = new T.Vector3();
  return {
    feed(on: boolean) {
      feeding = on;
      if (on) {
        cast = 0;
        splashed = false;
      }
    },
    alarm(p: T.Vector3, energy: number) {
      spook.copy(p);
      scatter = Math.max(scatter, energy);
      wildlife.scare(p,energy);
    },
    update(t: number) {
      const dt = Math.max(0.001, Math.min(0.075, t - time.value));
      time.value = t;
      wildlife.update(dt);
      scatter *= Math.exp(-dt * 1.15);
      cast += dt;
      if (feeding && cast > 5.2) {
        cast = 0;
        splashed = false;
      }
      if (!splashed && cast > 0.77 && cast < 1.6) {
        cue?.("splash", new T.Vector3(6, 0.9, 4.16), {
          gain: 0.5,
          pitch: 1.32,
        });
        splashed = true;
      }
      let live = 0,
        n = 0;
      if (cast < 4.2)
        for (const bit of bits) {
          const age = cast - bit.delay;
          if (age < 0) continue;
          const u = Math.min(1, age / bit.duration),
            sink = age - bit.duration;
          const y =
            0.903 +
            0.066 * sin(bit.x * 1.64 + t * 1.84 + bit.z * 0.24) +
            0.027 * sin(bit.z * 1.6 - bit.x * 0.81 + t * 2.2);
          // Initial velocity is solved for each landing, gravity in m/s².
          pose.position.set(
            origin.x + (bit.x - origin.x) * u,
            origin.y +
              (y - origin.y) * u +
              4.905 * age * Math.max(0, bit.duration - age),
            origin.z + (bit.z - origin.z) * u,
          );
          if (sink > 0) {
            if (live % 3 === 0 && sink < 0.63 && n < 12) {
              pose.scale.setScalar(0.038 + sink * 0.51);
              pose.rotation.set(0, 0, 0);
              pose.updateMatrix();
              rings.setMatrixAt(n++, pose.matrix);
            }
            pose.position.y -= sink * 0.103;
          }
          const size = 1 - T.MathUtils.smoothstep(sink, 1.36, 2.52);
          if (size <= 0) continue;
          pose.scale.set(size, 0.64 * size, 1.37 * size);
          pose.rotation.set(age * 9, live, age * 4);
          pose.updateMatrix();
          feed.setMatrixAt(live++, pose.matrix);
        }
      feed.count = live;
      feed.visible = live > 0;
      feed.instanceMatrix.needsUpdate = live > 0;
      rings.count = n;
      rings.visible = n > 0;
      rings.instanceMatrix.needsUpdate = n > 0;
      schools.forEach((school, k) => {
        shoals[k].forEach((f, i) => {
          const a = t * (0.38 + 0.04 * k + 0.014 * i) + i * 2.397 + k;
          const chase = feeding && k < 3 && cast > 0.39;
          const r = 0.41 + 0.26 * sin(t * 2.2 + i);
          const x = chase
            ? f.bite.x + r * cos(a * 3)
            : 6.72 + sin(a) * 1.48 + 0.85 * cos(k + t * 0.24);
          const z = chase
            ? f.bite.z + r * sin(a * 3)
            : f.home + cos(a) * 1.49 + 0.58 * sin(0.84 * t + k);
          const y = chase
            ? 0.617 + 0.074 * cos(4 * a)
            : 0.45 + 0.12 * sin(2 * a) + 0.06 * cos(i * 2);
          if (!initialized) f.pos.set(x, y, z);
          const px = f.pos.x - spook.x,
            pz = f.pos.z - spook.z,
            avoid =
              scatter *
              (1 - T.MathUtils.smoothstep(Math.hypot(px, pz), 0.4, 6));
          const dx = x - f.pos.x + px * avoid * 2.4,
            dz = z - f.pos.z + pz * avoid * 2.4;
          const target = Math.atan2(-dx, -dz),
            diff = Math.atan2(sin(target - f.yaw), cos(target - f.yaw));
          f.yaw += diff * Math.min(1, dt * 6.7);
          const speed = Math.min(
            (chase ? 2.16 : 1.13) + avoid,
            Math.hypot(dx, dz) * 2.13,
          );
          f.pos.x = T.MathUtils.clamp(
            f.pos.x - dt * speed * sin(f.yaw),
            4.63,
            9.21,
          );
          f.pos.z -= dt * speed * cos(f.yaw);
          f.pos.y += (y - f.pos.y - avoid * 0.099) * dt * 3.1;
          pose.position.copy(f.pos);
          pose.rotation.set(
            (y - f.pos.y) * 1.65,
            f.yaw,
            -0.45 * T.MathUtils.clamp(diff, -0.61, 0.61),
            "YXZ",
          );
          pose.scale.setScalar(patterns[k][4] * (0.83 + 0.24 * sin(i * 4.12)));
          pose.updateMatrix();
          school.setMatrixAt(i, pose.matrix);
        });
        school.instanceMatrix.needsUpdate = true;
      });
      initialized = true;
    },
  };
}
