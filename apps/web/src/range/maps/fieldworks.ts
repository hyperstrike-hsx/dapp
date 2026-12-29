import { fittedPart } from "../architecture";
import * as T from "three";
import { forestTexture } from "./ruin";

import type { Transform } from "../kit";
import type { SetDress } from "./expedition";
import type { Trees, TreeItem } from "../trees";

// Clear the play space right up to the face of each sign. All the supporting
// hardware sits behind its housing, including the back of the chart at spawn.
export function mounts(s: SetDress, outdoor: boolean, tropical: boolean) {
  const { box, put, photo, mat } = s;
  const cable = new T.CylinderGeometry(0.024, 0.024, 1, 6),
    brace = fittedPart("brace");
  const post = photo(
    outdoor ? "weathered_brown_planks" : "green_metal_rust",
    outdoor ? 0xb18a5e : 0x59645f,
  );
  const band = mat(0x413b32, 0.44, 0.61),
    binding = mat(tropical ? 0xe6be82 : 0x958459);
  const shaft = fittedPart("shrine", .15, 1, .15),
    ring = new T.TorusGeometry(0.152, 0.023, 5, 14).rotateX(Math.PI / 2);
  function pile(x: number, z: number, h: number) {
    if (outdoor) {
      put(shaft, post, [x, h / 2, z], [1, h, 1]);
      for (const y of [h - 0.22, 1.08]) {
        for (let j = 0; j < 4; j++) put(ring, binding, [x, y + j * 0.04, z]);
      }
      put(shaft, band, [x, h, z], [1.1, 0.063, 1.1]);
    } else box(post, x, h / 2, z, 0.17, h, 0.17);
  }
  for (const [side, z, h] of [
    [-1, -11, 3.8],
    [-1, -17, 3.6],
    [1, -17, 3.6],
    [1, -23, 3.8],
  ]) {
    for (const k of [-1, 1]) {
      pile(side * 9.74, z + k * 1.95, h);
      box(post, side * 9.56, 2.52 + k * 0.45, z, 0.13, 0.16, 4.59);
      if (outdoor)
        put(
          brace,
          post,
          [side * 9.8, 1.33, z + k * 1.24],
          [0.14, 1.98, 0.14],
          [k * 0.82, 0, 0],
        );
    }
  }
  for (const z of [3.5, -7.7, -20.5]) {
    pile(-9.75, z, 3.97);
    box(post, -9.62, 3.62, z, 0.09, 0.26, 0.56);
  }
  for (const x of [-5.98, -2, 2, 5.98]) {
    pile(x, 9.94, 7.19);
    for (const y of [0.76, 3.4, 6.9]) box(band, x, y, 9.77, 0.27, 0.25, 0.16);
  }
  for (const y of [0.5, 7.16]) box(post, 0, y, 9.79, 12.88, 0.18, 0.27);
  // Continuous fascia behind the wordmark, carried by the steel market rack.
  box(band, 0, 5.44, -26.12, 12, 0.98, 0.18);
  for (const x of [-5.83, -3, 0, 3, 5.83])
    box(post, x, 5.39, -26.29, 0.125, 1.23, 0.22);
  box(post, 0, 5.98, -26.11, 12.24, 0.14, 0.5);
  if (tropical) {
    // Timber jetty on the seaward side of the control room. The inner edge
    // stays beyond the shooting lanes, the piles enter the sea floor.
    for (let i = 0; i < 78; i++)
      box(post, 10.9, 1.04, -27 + i * 0.274, 2.84, 0.15, 0.265);
    for (const x of [9.85, 12]) box(post, x, 0.91, -16.45, 0.17, 0.22, 21.65);
    for (let j = 0; j < 8; j++) {
      const z = -26.8 + 3 * j;
      pile(12, z, 1.83);
      if (j !== 1 && j !== 3 && j !== 5) pile(9.86, z, 1.14);
      if (j === 7) break;
      for (let i = 0; i < 8; i++) {
        const u = i / 8,
          v = (i + 1) / 8;
        const y = (t: number) => 1.69 - 0.78 * t * (1 - t);
        put(
          cable,
          binding,
          [12, (y(u) + y(v)) / 2, z + (3 * (u + v)) / 2],
          [1, Math.hypot(0.375, y(v) - y(u)), 1],
          [Math.atan2(0.375, y(v) - y(u)), 0, 0],
        );
      }
    }
  }
}

// Build a spray of narrow folded leaves around branching side shoots. Its
// local origin is the internode on the stem, with the tip pointing along +X.
export function grove(s: SetDress, trees: Trees) {
  const { kit, rand, mat, put } = s;
  const map = kit.track(forestTexture());
  map.repeat.set(4, 1);
  map.wrapT = T.ClampToEdgeWrapping;
  const horizon = kit.track(
    new T.MeshBasicMaterial({
      map,
      alphaTest: 0.5,
      color: 0x869b89,
      side: T.BackSide,
    }),
  );
  // Shape the skyline, including the seam between the last and first tree.
  const skyline = kit.track(new T.CylinderGeometry(33, 33, 26, 384, 1, true));
  const pos = skyline.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0) continue;
    const a = Math.atan2(pos.getX(i), pos.getZ(i));
    pos.setY(
      i,
      11 +
        1.91 * Math.sin(5 * a) +
        1.4 * Math.sin(17 * a) +
        0.73 * Math.sin(53 * a) +
        0.44 * Math.cos(141 * a),
    );
  }
  const curtain = kit.place(new T.Mesh(skyline, horizon), 0, 11, -10, false);
  curtain.scale.z = 1.48;
  curtain.userData.infrastructure = true;
  const cane = mat(0x82934e),
    node = mat(0xadad66);
  const pole = new T.CylinderGeometry(0.018, 0.083, 1, 9);
  const joint = new T.CylinderGeometry(0.092, 0.092, 1, 9);
  const leaves = mat(0xffffff);
  leaves.side = T.DoubleSide;
  leaves.vertexColors = true;
  const time = { value: 0 };
  kit.updates.push((now) => (time.value = now * 0.001));
  leaves.onBeforeCompile = (shader) => {
    shader.uniforms.leafTime = time;
    shader.vertexShader =
      "uniform float leafTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
     float phase=instanceMatrix[3].x*.92+instanceMatrix[3].z*.62;
     transformed.y+=position.x*(.062*sin(leafTime*1.68+phase)+.022*sin(leafTime*3.1+phase+position.z*4.));`,
      );
  };
  const pts: number[] = [],
    colors: number[] = [],
    idx: number[] = [];
  const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  function v(p: T.Vector3, c: T.Color, l = 1) {
    pts.push(...p.toArray());
    colors.push(c.r * l, c.g * l, c.b * l);
    return pts.length / 3 - 1;
  }
  const olive = new T.Color(0x728632);
  for (let b = -2; b <= 2; b++) {
    const start = vec(0.05 * Math.abs(b), 0.036 * Math.abs(b), 0),
      tip = vec(1.63 - 0.23 * Math.abs(b), rand() * 0.49, 0.48 * b);
    const a = v(start, olive),
      d = v(start.clone().add(vec(0, 0.026, 0.014)), olive),
      e = v(tip, olive);
    idx.push(a, d, e);
    for (let k = 0; k < 11; k++) {
      const root = start.clone().lerp(tip, 0.14 + 0.081 * k);
      const l = 0.34 + rand() * 0.37,
        w = 0.034 + rand() * 0.04;
      const dir = vec(
        0.53 + rand() * 0.43,
        0.53 - 0.067 * k,
        (k % 2 ? 1 : -1) * 0.52 + b * 0.18,
      ).multiplyScalar(l);
      const mid = root.clone().addScaledVector(dir, 0.38);
      const hue = new T.Color().setHSL(
        0.19 + 0.1 * rand(),
        0.49 + rand() * 0.33,
        0.18 + rand() * 0.26,
      );
      const i = v(root, hue, 0.44);
      v(mid.clone().add(vec(-w * 0.5, 0.014, w)), hue, 0.83);
      v(mid, hue, 1.3);
      v(mid.clone().add(vec(w * 0.5, 0.012, -w)), hue);
      v(
        root
          .clone()
          .add(dir)
          .add(vec(0, -0.12 - rand() * 0.17, 0)),
        hue,
        1.15,
      );
      idx.push(
        i,
        i + 1,
        i + 2,
        i,
        i + 2,
        i + 3,
        i + 1,
        i + 4,
        i + 2,
        i + 2,
        i + 4,
        i + 3,
      );
    }
  }
  // Separate spatial cells keep the leaves behind the viewer out of
  // both the colour and depth passes, without thinning the canopy.
  const cells = new Map<string, Transform[]>();
  const spray = kit.track(new T.BufferGeometry());
  spray.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  spray.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  spray.setIndex(idx);
  spray.computeVertexNormals();
  const canopy: TreeItem[] = [],
    under: TreeItem[] = [];
  for (let i = 0; i < 50; i++) {
    const side = i % 2 ? 1 : -1,
      back = i >= 36;
    const x = back ? rand() * 24 - 12 : side * (10.65 + rand() * 2.9),
      z = back
        ? i % 4 < 2
          ? 13 + rand() * 3
          : -32 - rand() * 3
        : 10 - (i % 36) * 1.1 + rand() * 2;
    if (!back && side > 0 && [1, -12, -25].some((k) => Math.abs(k - z) < 3.4))
      continue;
    for (let n = 0; n < 4; n++) {
      const ox = x + rand() - 0.5,
        oz = z + rand() - 0.5,
        tilt = (rand() - 0.47) * 0.44;
      const h = 5.4 + rand() * 8.6;
      const at = (f: number): [number, number, number] => [
        ox - Math.sin(tilt) * h * f,
        Math.cos(tilt) * h * f,
        oz,
      ];
      put(pole, cane, at(0.5), [1, h, 1], [0, 0, tilt]);
      for (let j = 1; j <= 16; j++) {
        const f = j / 16,
          t = 1 - f * 0.76;
        put(joint, node, at(f), [t, 0.041, t], [0, 0, tilt]);
        if (j < 5 || (j < 10 && rand() < 0.58)) continue;
        const scale = (0.39 + rand() * 0.57) * (j === 16 ? 0.56 : 1);
        const position = at(f);
        const key = position.map((n) => Math.floor(n / 9)).join(",");
        let cell = cells.get(key);
        if (!cell) cells.set(key, (cell = []));
        cell.push({
          position,
          scale: [scale, scale, scale],
          rotation: [0, j * 2.4 + ox, rand() * 0.77 - 0.22],
        });
      }
    }
  }
  for (const cell of cells.values()) {
    const mesh = kit.track(kit.instances(spray, leaves, cell, false, false));
    // The full shader displacement is bounded by 0.084 * leaf length.
    mesh.boundingSphere!.radius += 0.26;
    Object.assign(mesh.userData, {
      walkThrough: true,
      fixed: true,
      infrastructure: true,
    });
  }
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1;
    const x = i < 26 ? side * (13.6 + rand() * 4) : rand() * 27 - 13.5;
    const z =
      i < 26
        ? 13 - rand() * 50
        : i % 4 < 2
          ? 13 + rand() * 3
          : -33 - rand() * 3;
    canopy.push({
      at: [x, 0, z],
      yaw: i * 2.38,
      lean: 0.14 + rand() * 0.24,
      scale: 1.12 + rand() * 0.65,
    });
    for (let j = 0; j < 3; j++)
      under.push({
        at: [x + rand() * 2, 0, z + rand() * 2],
        yaw: rand() * 6.28,
        scale: 1 + rand() * 1.2,
      });
  }
  trees.place("plane", canopy, { detail: "mid", hit: false });
  trees.place("shrub", under, { detail: "far", hit: false });
}
