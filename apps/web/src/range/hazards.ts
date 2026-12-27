import {
  vertexShader,
  fragmentShader,
  smokeShader,
  turbulenceVolume,
} from "./hazardShaders";
import * as T from "three";
import type { FloorReflection } from "./floor";
import type { Kit } from "./kit";
import type { Cue } from "./cues";

type Contents = "water" | "beer" | "wine";
export type Hazard = "pressure" | "liquid" | "fuel" | "electric" | "vehicle";

// Some vehicles share a single draw with the rest of the building. Only
// their individual fuel or power compartments take damage. The shell stays
// in the static batch, and continues to block shots after the explosion.
export function hazardBody(
  kit: Kit,
  kind: Hazard,
  center: T.Vector3Tuple,
  size: T.Vector3Tuple,
  yaw = 0,
) {
  const body = new T.Mesh(
    kit.track(new T.BoxGeometry(...size)),
    kit.track(new T.MeshBasicMaterial()),
  );
  body.position.set(...center);
  body.rotation.y = yaw;
  body.visible = false;
  body.name = kind + " compartment";
  body.userData.walkThrough = true;
  body.userData.proxy = body.userData.retain = true;
  body.userData.hazard = kind;
  kit.shootable.push(body);
  kit.scene.add(body);
  return body;
}

export function hazards(
  scene: T.Scene,
  cue?: Cue,
  floor?: FloorReflection,
  high = true,
) {
  // Reserve independent slots so a spill or shower of sparks never evicts
  // a burning crate. Extra slots let smoke drift out after the fuel is gone.
  const instant = 12;
  const sources = Array.from({ length: instant + 16 }, (_, id) => ({
    p: new T.Vector3(),
    flow: new T.Vector3(),
    normal: new T.Vector3(),
    shelf: new T.Vector3(),
    support: null as T.Object3D | null,
    version: 0,
    liquid: 0,
    age: Infinity,
    scale: 1,
    kind: "fuel" as Hazard,
    smolder: id >= instant,
    seed: 0,
    duration: 7,
    travel: 0,
    from: new T.Vector3(),
    follow: null as T.Vector3 | null,
  }));
  const ashBeds = Array.from({ length: 24 }, () => ({
    p: new T.Vector3(),
    size: 0,
    age: Infinity,
  }));
  let ashIndex = 0;
  const field = turbulenceVolume();
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      defines: { FIRE_STEPS: high ? 16 : 9 },
      premultipliedAlpha: true,
      uniforms: {
        field: { value: field },
        planar: { value: null as T.Texture | null },
        reflectionMatrix: floor?.uniforms.reflectionMatrix ?? {
          value: new T.Matrix4(),
        },
        hasMirror: { value: !!floor?.uniforms.tReflection.value },
      },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
    sources.length * 96 + ashBeds.length,
  );
  // Let fire and arcs appear in the existing floor pass. Never bind its
  // colour attachment for reading while the mirror is being rendered.
  mesh.onBeforeRender = (renderer) => {
    const reflection = floor?.uniforms.tReflection.value;
    const uniforms = mesh.material.uniforms;
    const sampling =
      !!reflection && renderer.getRenderTarget()?.texture !== reflection;
    uniforms.planar.value = sampling ? reflection : null;
    uniforms.hasMirror.value = sampling;
  };
  mesh.name = "Combustion, discharge and spills";
  mesh.userData.walkThrough = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = mesh.visible = false;
  mesh.count = 0;
  mesh.renderOrder = 3;
  // Circumscribe the circular support so no visible billow gets clipped.
  const smoke = new T.InstancedMesh(
    new T.CircleGeometry(0.5 / Math.cos(Math.PI / 16), 16),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: smokeShader,
      uniforms: { field: { value: field } },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    }),
    sources.length * 9,
  );
  smoke.name = "Smoke plumes";
  smoke.userData.walkThrough = true;
  smoke.instanceMatrix.setUsage(T.DynamicDrawUsage);
  smoke.visible = smoke.frustumCulled = false;
  smoke.renderOrder = 2.99;
  smoke.count = 0;
  const layers = [mesh, smoke];
  scene.add(mesh, smoke);
  let cursor = 0,
    liquid = 0;
  const data = mesh.instanceMatrix.array;
  const { smoothstep } = T.MathUtils;
  function sprite(
    k: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    angle: number,
    t: number,
    seed: number,
    alpha: number,
  ) {
    if (alpha <= 0) return;
    const layer = k === 0 ? smoke : mesh;
    const data = layer.instanceMatrix.array;
    const i = 16 * layer.count++;
    data[i] = x;
    data[i + 1] = y;
    data[i + 2] = z;
    data[i + 3] = liquid;
    data[i + 4] = w;
    data[i + 5] = h;
    data[i + 6] = angle;
    data[i + 7] = 0;
    data[i + 8] = k;
    data[i + 9] = t;
    data[i + 10] = seed;
    data[i + 11] = alpha;
    data[i + 12] = data[i + 13] = data[i + 14] = data[i + 15] = 0;
  }
  // Three leaders travel along the struck face, each shedding a thinner
  // fork. Rebuild only short line segments, using the same pool as runoff.
  const right = new T.Vector3(),
    up = new T.Vector3(),
    tip = new T.Vector3(),
    last = new T.Vector3(),
    branch = new T.Vector3();
  function discharge(
    p: T.Vector3,
    normal: T.Vector3,
    k: number,
    t: number,
    power: number,
  ) {
    right.set(0, 1, 0);
    if (Math.abs(normal.y) > 0.92) right.set(1, 0, 0);
    right.cross(normal).normalize();
    up.crossVectors(normal, right);
    const tick = Math.floor(t * 16);
    const seed = p.x * 3.2 + p.z * 11.4;
    sprite(7, p.x, p.y, p.z, k * 0.76, k * 0.76, 0, t, 0, power * 0.85);
    for (let b = 0; b < 3; b++) {
      const a = seed + 2.094 * b + Math.sin(t * 7 + b) * 0.56;
      const span = k * (0.36 + 0.13 * Math.cos(seed + b * 47 + t * 9));
      for (let f = 0; f < 2; f++) {
        const count = f ? 4 : 10;
        const start = f ? branch : p;
        last.copy(start);
        const heading = a + f * (b === 1 ? -1 : 1) * 0.92;
        const c = Math.cos(heading),
          s = Math.sin(heading);
        for (let i = 1; i <= count; i++) {
          const u = i / count,
            arch = Math.sin(Math.PI * u);
          const along = u * span * (f ? 0.45 : 1);
          const jitter =
            arch *
            k *
            (f ? 0.037 : 0.07) *
            (0.75 * Math.sin(tick * 22 + b * 3.25 + i * 4.25) +
              0.58 * Math.cos(i * 1.33 + b * 9.1 + t * 14));
          tip
            .copy(start)
            .addScaledVector(right, c * along - s * jitter)
            .addScaledVector(up, s * along + c * jitter)
            .addScaledVector(
              normal,
              k *
                (0.008 + arch * (0.105 + 0.045 * Math.cos(i * 17 + tick))) *
                (f ? 0.42 : 1),
            );
          if (!f && i === 5) branch.copy(tip);
          const width = k * (f ? 0.041 : 0.091) * (1 - 0.33 * u);
          sprite(
            3,
            (last.x + tip.x) * 0.5,
            (last.y + tip.y) * 0.5,
            (last.z + tip.z) * 0.5,
            width,
            0,
            0,
            t,
            i + b * 45,
            power * (f ? 0.5 : 1),
          );
          const offset = (mesh.count - 1) * 16;
          data[offset + 12] = tip.x - last.x;
          data[offset + 13] = tip.y - last.y;
          data[offset + 14] = tip.z - last.z;
          data[offset + 15] = 1;
          last.copy(tip);
        }
        if (!f)
          sprite(
            7,
            tip.x,
            tip.y,
            tip.z,
            k * 0.16,
            k * 0.16,
            0,
            t,
            0,
            power * 0.85,
          );
      }
    }
  }
  return {
    mesh,
    smoke,
    ash(point: T.Vector3, height: number, span: number) {
      const bed = ashBeds[ashIndex++ % ashBeds.length];
      bed.p.set(point.x, height, point.z);
      bed.age = 0;
      bed.size = T.MathUtils.clamp(span * 0.94, 0.22, 1.2);
    },
    spread(
      from: T.Vector3,
      at: T.Vector3,
      travel: number,
      duration: number,
      scale: number,
    ) {
      // Prefer an idle slot, then the oldest cooling trail.
      let fx = sources[instant];
      for (let i = instant; i < sources.length; i++) {
        const option = sources[i];
        if (!option.follow && (fx.follow || option.age > fx.age)) fx = option;
      }
      fx.p.copy(at);
      fx.from.copy(from);
      fx.follow = at;
      fx.travel = travel;
      fx.duration = duration;
      fx.age = -travel;
      fx.scale = scale;
      fx.seed = at.x * 3.73 + at.z * 5.61 + at.y * 1.72;
      fx.normal.set(0, 0, 0);
      return () => {
        fx.follow = null;
        if (fx.age < 0 || !duration) fx.age = Infinity;
        else fx.age = Math.max(fx.age, fx.duration);
      };
    },
    start(
      kind: Hazard,
      point: T.Vector3,
      scale: number,
      normal?: T.Vector3,
      contents: Contents = "water",
      shelf?: T.Intersection,
      quietBurn = false,
    ) {
      const fx = sources[cursor++ % instant];
      fx.age = 0;
      fx.smolder = quietBurn;
      fx.normal.set(0, 0, 1);
      if (normal && normal.lengthSq() > 0) fx.normal.copy(normal).normalize();
      fx.p.copy(point);
      if (kind === "electric" || kind === "fuel" || kind === "vehicle")
        fx.p.addScaledVector(
          fx.normal,
          scale * (kind === "electric" ? 0.019 : 0.115),
        );
      if (normal) fx.flow.copy(normal).setY(0).normalize();
      else fx.flow.set(0, 0, 0);
      if (kind === "liquid" && !fx.flow.lengthSq() && scale < 0.8) {
        // A shelf can collapse without a bullet normal. Drain downhill
        // in a stable direction, without synchronizing adjacent bottles.
        const yaw = point.x * 12.7 + point.z * 9.4;
        fx.flow.set(Math.cos(yaw), 0, Math.sin(yaw));
      }
      fx.liquid = contents === "wine" ? 2 : contents === "beer" ? 1 : 0;
      fx.support = shelf?.object ?? null;
      if (shelf) {
        fx.shelf.copy(shelf.point);
        fx.version =
          shelf.object instanceof T.InstancedMesh
            ? shelf.object.instanceMatrix.version
            : 0;
      }
      fx.seed =
        point.x * 3.73 + point.z * 5.61 + point.y * 1.72 + cursor * 2.39;
      fx.kind = kind;
      fx.scale = scale;
      if (kind === "pressure") {
        cue?.("steamHiss", point, { gain: 1.15, pitch: 0.85 });
        fx.age = Infinity;
      } else if (kind === "liquid")
        cue?.("splash", point, { pitch: scale < 1 ? 1.26 : 0.9, gain: 0.76 });
      else if (kind === "electric") cue?.("sparkZap", point, { pitch: 0.84 });
      else if (!quietBurn) {
        cue?.("fuelBlast", point, {
          gain: 1.1,
          pitch: kind === "vehicle" ? 0.88 : 1.04,
        });
      }
    },
    update(dt: number, light?: T.PointLight) {
      mesh.count = smoke.count = 0;
      for (const bed of ashBeds) {
        if (bed.age >= 38) continue;
        const { p, size } = bed;
        bed.age += dt;
        sprite(
          8,
          p.x,
          p.y,
          p.z,
          size,
          size * 0.84,
          0,
          bed.age,
          p.x + p.z,
          1 - smoothstep(bed.age, 32, 38),
        );
      }
      for (const src of sources) {
        if (src.age >= Math.max(22, src.duration + 4)) continue;
        const t = (src.age += dt),
          { p, kind, scale: k } = src;
        liquid = kind === "electric" ? 1 : src.liquid;
        if (src.follow) {
          p.copy(src.follow);
          // A stream of embers carries the ignition between the closest
          // faces. Each follows a slightly different rising arc.
          if (t < 0.35)
            for (let j = 0; j < 9; j++) {
              const phase = 1 + (t - j * 0.036) / src.travel;
              if (phase <= 0 || phase >= 1) continue;
              const wave = 4 * phase * (1 - phase);
              const x =
                T.MathUtils.lerp(src.from.x, p.x, phase) +
                0.065 * wave * Math.sin(j * 17);
              const y =
                T.MathUtils.lerp(src.from.y, p.y, phase) +
                wave * (0.095 + 0.019 * j);
              const z =
                T.MathUtils.lerp(src.from.z, p.z, phase) +
                0.063 * wave * Math.cos(j * 11);
              sprite(6, x, y, z, 0.014, 0.028, phase + j, t, j, wave);
              sprite(7, x, y, z, 0.24, 0.24, 0, t, j, 0.42 * wave);
            }
          if (t < 0 || src.duration === 0) continue;
        }
        if (kind === "liquid") {
          if (
            src.support &&
            (!src.support.visible ||
              src.support.userData.broken ||
              (src.support instanceof T.InstancedMesh &&
                src.support.instanceMatrix.version !== src.version))
          ) {
            src.support = null;
          }
          if (src.support) {
            const w = 0.045 + 0.34 * smoothstep(t, 0, 0.62);
            const wet = 1 - smoothstep(t, 8, 14);
            sprite(
              4,
              src.shelf.x,
              src.shelf.y + 0.006,
              src.shelf.z,
              w,
              w * 0.72,
              0,
              t,
              p.z,
              wet,
            );
            // Join the pool to the lip with a narrowing surface rivulet.
            for (let j = 1; j <= 6; j++) {
              const u = j / 6,
                width = (0.19 - 0.1 * u) * (1 - 0.52 * smoothstep(t, 0.6, 1.8));
              sprite(
                4,
                T.MathUtils.lerp(src.shelf.x, p.x, u),
                src.shelf.y + 0.008,
                T.MathUtils.lerp(src.shelf.z, p.z, u),
                width,
                width,
                0,
                t,
                j,
                wet * 0.76,
              );
            }
          }
          const delay = Math.sqrt(Math.max(0, p.y) / 4.905);
          const flow = src.flow;
          const jet = flow.lengthSq() > 0;
          const broken = k < 0.8;
          const drain = broken ? 0.64 : 2.85;
          const distance = (u: number) =>
            u *
            (broken
              ? 0.58 - 0.67 * Math.min(drain, t - u)
              : 1.17 - 0.34 * Math.min(drain, t - u));
          const landing = jet ? distance(delay) : 0;
          // Keep the first wet patch under the jet, then expand back towards the leak.
          const reach = jet
            ? delay *
              ((broken ? 0.58 : 1.17) -
                (broken ? 0.23 : 0.44) *
                  smoothstep(t - delay, 0, broken ? 0.94 : 2.6))
            : 0;
          if (t > delay) {
            const w =
              k *
              (0.12 +
                1.28 * (1 - Math.exp(-(t - delay) * (broken ? 3.5 : 1.57))));
            sprite(
              4,
              p.x + flow.x * reach,
              0.009,
              p.z + flow.z * reach,
              w,
              w * 0.79,
              0,
              t - delay,
              p.x,
              1 - smoothstep(t, 15, 22),
            );
            if (t < 22) {
              const index = 16 * (mesh.count - 1);
              data[index + 12] = flow.x * (landing - reach);
              data[index + 13] =
                1 - smoothstep(t - delay, drain - 0.1, drain + 0.5);
              data[index + 14] = flow.z * (landing - reach);
            }
          }
          // A brief sheet runs off the ledge where a bottle broke. A retained
          // cylinder continues to drain as its hydrostatic head falls.
          if (jet && delay > 0) {
            const end = Math.min(delay, t),
              start = Math.max(0, t - drain);
            const steps = broken ? 16 : 22;
            // Uneven flow across the lip. Follow each packet by its release
            // time, so the necks and beads accelerate as they fall.
            const wander = (u: number) =>
              Math.min(1, u * 7) *
              (broken ? 0.014 : 0.004) *
              (Math.sin((t - u) * 23 + p.x) + 0.31 * Math.sin((t - u) * 51));
            const ribbon = (lane: number) => {
              for (let j = 0; j < steps && end > start; j++) {
                const u = start + ((end - start) * j) / steps,
                  v = start + ((end - start) * (j + 1)) / steps;
                const a = distance(u),
                  b = distance(v),
                  d = (a + b) * 0.5;
                const y0 = p.y - 4.905 * u * u,
                  y1 = p.y - 4.905 * v * v;
                const left = lane
                    ? 0.019 + 0.064 * u - wander(u) * 0.72
                    : wander(u),
                  right = lane
                    ? 0.019 + 0.064 * v - wander(v) * 0.72
                    : wander(v);
                const shift = (left + right) * 0.5;
                const width = broken
                  ? (lane ? 0.011 : 0.037) *
                    (1 + 0.31 * Math.sin(37 * (t - u))) *
                    (1 - 0.52 * smoothstep(u, 0.015, 0.39)) *
                    (1 - 0.84 * smoothstep(t - u, 0.04, drain))
                  : (0.012 - (0.005 * j) / steps) *
                    (1 - 0.52 * smoothstep(t - u, 1.7, drain));
                sprite(
                  5,
                  p.x + flow.x * d - flow.z * shift,
                  (y0 + y1) * 0.5,
                  p.z + flow.z * d + flow.x * shift,
                  width,
                  0,
                  0,
                  t,
                  lane ? -2 : -1,
                  lane ? 0.74 : 0.96,
                );
                const i = 16 * (mesh.count - 1);
                data[i + 6] = u;
                data[i + 7] = v;
                data[i + 12] = flow.x * (b - a) - flow.z * (right - left);
                data[i + 13] = y1 - y0;
                data[i + 14] = flow.z * (b - a) + flow.x * (right - left);
                data[i + 15] = 1;
              }
            };
            ribbon(0);
            if (broken && t < drain + delay) ribbon(1);
            // Fine secondary droplets kick up only where the stream lands.
            if (t > delay && t < drain + delay) {
              const d = distance(delay);
              for (let j = 0; j < 13; j++) {
                const u = (t - delay + j * 0.037) % 0.17;
                const y = u * (0.84 - 4.905 * u);
                if (u > t - delay || y < 0) continue;
                sprite(
                  5,
                  p.x + flow.x * d + Math.cos(j * 2.4) * u * 0.6,
                  0.012 + y,
                  p.z + flow.z * d + Math.sin(j * 2.4) * u * 0.6,
                  0.006,
                  0.014,
                  0.3 * Math.sin(j),
                  t,
                  j,
                  0.68,
                );
              }
            }
            // Successively wider gaps between the last drops at the lip.
            if (broken && t > drain)
              for (const wait of [0.025, 0.09, 0.19, 0.33, 0.55, 0.88]) {
                const u = t - drain - wait;
                if (u > 0 && u < delay)
                  sprite(
                    5,
                    p.x + flow.x * u * 0.13,
                    p.y - 4.905 * u * u,
                    p.z + flow.z * u * 0.13,
                    0.008,
                    0.012 + 0.03 * u,
                    0,
                    t,
                    2,
                    0.94,
                  );
              }
          }
          if ((!jet || broken) && t < 1.6) {
            for (let j = 0; j < 36; j++) {
              const u = t - j * 0.004;
              if (u <= 0) continue;
              const y =
                (src.support ? src.shelf.y + 0.1 : p.y) +
                u * (1.4 * Math.sin(j * 11) - 4.905 * u);
              if (y <= 0) continue;
              const w = 0.004 + 0.006 * Math.abs(Math.sin(j));
              sprite(
                5,
                (src.support ? src.shelf.x : p.x) + Math.sin(j * 2.4) * u * k,
                y,
                (src.support ? src.shelf.z : p.z) + Math.cos(j * 2.4) * u * k,
                w,
                w + 0.025 * u,
                0.21 * Math.sin(j),
                t,
                j,
                0.8,
              );
            }
          }
          continue;
        }
        const arc = kind === "electric";
        const burn = arc ? 1.35 : src.duration;
        const seed = src.seed;
        const build = src.smolder ? Math.min(3.2, burn * 0.41) : 1.55 + 0.28 * Math.sin(seed);
        const growth = arc ? 1 : 0.095 + 0.905 * smoothstep(t, 0, build);
        if (t > burn + 4) {
          src.age = Infinity;
          continue;
        }
        const strength =
          (1 - smoothstep(t, burn * (src.smolder ? 0.74 : 0.68), burn)) *
          (arc ? 1 : 0.24 + 0.76 * smoothstep(t, 0, build * 0.55));
        const flicker = arc
          ? 0.16 +
            0.84 * Math.pow(0.5 + 0.5 * Math.cos(t * 42 + Math.sin(67 * t)), 3)
          : 0.88 +
            0.075 * Math.sin(t * 9.1 + seed) +
            0.045 * Math.sin(t * 17.4 - seed);
        if (
          t < burn &&
          light &&
          light.intensity < strength * growth * k * (arc ? 3 : 6.8) * flicker
        ) {
          light.position
            .copy(p)
            .addScaledVector(src.normal, k * (arc ? 0.09 : 0.19));
          light.position.y += arc ? 0 : k * growth * 0.43;
          light.color.setHex(arc ? 0x72bcff : 0xff943b);
          light.intensity = strength * growth * k * (arc ? 3 : 6.8) * flicker;
        }
        for (let j = 0; j < 9; j++) {
          const age = (t + (j * 4) / 9) % 4;
          if (age > t || t - age > burn) continue;
          const birth = arc ? 1 : 0.13 + 0.87 * smoothstep(t - age, 0, build);
          const w = (0.69 + age * 0.59) * k * (arc ? 0.46 : birth);
          sprite(
            0,
            p.x + age * k * (0.19 + 0.125 * Math.sin(j * 11)),
            p.y + (age * 0.94 + (arc ? 0 : 0.56 * birth)) * k,
            p.z + 0.18 * k * birth * Math.cos(j + seed),
            w,
            w * 1.2,
            0.18 * Math.sin(j) + age * 0.14,
            age,
            j + seed,
            smoothstep(age, 0, 0.4) * (1 - smoothstep(age, 1.3, 4)),
          );
        }
        if (!strength) continue;
        if (arc) {
          discharge(p, src.normal, k, t, strength * (0.32 + 0.68 * flicker));
        } else {
          const size =
            k *
            growth *
            (0.31 + 0.69 * strength) *
            (0.99 + 0.024 * Math.sin(7 * t + seed));
          sprite(
            7,
            p.x,
            p.y + 0.27 * size,
            p.z,
            2.4 * size,
            2.3 * size,
            0,
            t,
            seed,
            strength * flicker * 0.52,
          );
          sprite(
            1,
            p.x,
            p.y + 0.89 * size,
            p.z,
            size,
            size,
            0,
            t,
            seed,
            strength,
          );
          if (!src.smolder && t < 0.46) {
            const radius = k * (0.24 + 1.04 * smoothstep(t, 0, 0.32));
            sprite(
              2,
              p.x,
              p.y + t * k,
              p.z,
              radius,
              radius,
              0,
              t,
              seed,
              1 - smoothstep(t, 0.055, 0.46),
            );
          }
        }
        // Short secondary showers and rising cinders carry energy beyond the flash.
        for (let j = 0; j < (arc ? 11 : high ? 26 : 15); j++) {
          const u = (t + 0.113 * j + (arc ? 0 : Math.abs(seed) % 1.44)) % 1.44;
          if (u > t || (arc && u > 0.35)) continue;
          const y = arc
            ? u * (1.55 - 4.905 * u)
            : u * k * growth * (1.36 + 0.62 * Math.sin(j + seed));
          if (p.y + y > 0)
            sprite(
              6,
              p.x + Math.sin(j * 5) * (0.08 + u * 0.58) * k * growth,
              p.y + y,
              p.z + Math.cos(j * 2.4) * u * 0.5 * k * growth,
              0.011,
              0.036,
              Math.sin(j) * 0.42,
              t,
              j,
              strength * (1 - u / 1.44),
            );
        }
        if (!src.smolder && t < 1)
          for (let j = 0; j < 15; j++) {
            const y = p.y + t * (1.7 + Math.sin(j * 11) * 2.1 - 4.9 * t);
            if (y > 0) {
              sprite(
                6,
                p.x + 2.7 * t * Math.sin(j * 4),
                y,
                p.z + t * 2.7 * Math.cos(j * 4),
                0.011,
                0.057,
                j,
                t,
                j,
                1 - t,
              );
              const i = 16 * (mesh.count - 1);
              data[i + 12] = 0.044 * Math.sin(j * 4);
              data[i + 13] = 0.016 * (1.7 + Math.sin(j * 11) * 2.1 - 9.8 * t);
              data[i + 14] = 0.044 * Math.cos(j * 4);
              data[i + 15] = 1;
            }
          }
      }
      for (const layer of layers) {
        layer.visible = layer.count > 0;
        if (!layer.visible) continue;
        layer.instanceMatrix.clearUpdateRanges();
        layer.instanceMatrix.addUpdateRange(0, layer.count * 16);
        layer.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      scene.remove(mesh, smoke);
      smoke.dispose();
      smoke.material.dispose();
      smoke.geometry.dispose();
      field.dispose();
      mesh.dispose();
      mesh.material.dispose();
      mesh.geometry.dispose();
    },
  };
}
