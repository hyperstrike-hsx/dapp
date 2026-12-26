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
    brace = new T.BoxGeometry();
  const post = photo(
    outdoor ? "weathered_brown_planks" : "green_metal_rust",
    outdoor ? 0xb18a5e : 0x59645f,
  );
  const band = mat(0x413b32, 0.44, 0.61),
    binding = mat(tropical ? 0xe6be82 : 0x958459);
  const shaft = new T.CylinderGeometry(0.129, 0.162, 1, 12),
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

// Irregular beach ridges with a pale tide scar, deep water notches and a
// green crown. Unequal radial spacing keeps the silhouette detailed at sea level.
export function islands(s: SetDress, trees: Trees) {
  const { kit, rand, photo } = s;
  const rock = photo("sandstone_cracks", 0xe9efe2);
  rock.vertexColors = true;
  const palms: TreeItem[] = [],
    bushes: TreeItem[] = [];
  for (const [x, z, rx, rz, h, yaw] of [
    [45, -54, 23, 11, 9.2, 0.36],
    [39, 50, 21, 10, 6.1, -0.28],
    [75, 41, 12, 6, 3, -0.48],
    [15, -53, 7, 9, 2.4, -0.78],
  ]) {
    const sides = 112,
      levels = 24;
    const g = new T.PlaneGeometry(1, 1, sides, levels);
    const p = g.attributes.position,
      uv = g.attributes.uv,
      c = new T.Color(),
      cols = [];
    for (let j = 0; j <= levels; j++)
      for (let i = 0; i <= sides; i++) {
        const a = (2 * Math.PI * i) / sides,
          t = j / levels;
        const r =
          t *
          (1 +
            0.12 * Math.sin(a * 4 + yaw) +
            0.074 * Math.cos(a * 7) +
            0.043 * Math.sin(a * 21));
        const u = Math.cos(a) * r,
          v = -Math.sin(a) * r;
        const ridge =
          0.63 +
          0.16 * Math.sin(7 * u + v) +
          0.15 * Math.sin(11 * u - 2 * v + yaw) +
          0.08 * Math.sin(21 * u + 7 * v) +
          0.06 * Math.cos(23 * v);
        const y = 0.32 + h * (1 - Math.pow(t, 6)) * ridge - 1.42 * t ** 10;
        const k = j * (sides + 1) + i;
        p.setXYZ(k, rx * u, y, rz * v);
        uv.setXY(k, (i * 18) / sides, t * 2.9 - y * 0.15);
        const cap = y > 1.3 && t < 0.84 + Math.sin(a * 17) * 0.062;
        c.setHex(
          cap ? 0x477341 : y < 1.38 ? 0x876b56 : 0xc2b7a0,
        ).multiplyScalar(0.64 + 0.6 * rand());
        cols.push(c.r, c.g, c.b);
        if (cap && k % 23 === 0) {
          const at: [number, number, number] = [
            x + rx * u * Math.cos(yaw) + rz * v * Math.sin(yaw),
            y - 0.34,
            z + rz * v * Math.cos(yaw) - rx * u * Math.sin(yaw),
          ];
          bushes.push({ at, yaw: a, scale: 1.28 + rand() });
          if (rand() < 0.18)
            palms.push({
              at,
              yaw: a * 3,
              scale: 0.39 + rand() * 0.45,
              lean: 0.1 + 0.36 * rand(),
            });
        }
      }
    g.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const mesh = kit.place(new T.Mesh(kit.track(g), rock), x, 0, z, false);
    mesh.rotation.y = yaw;
    mesh.userData.infrastructure = true;
    kit.mirrorHidden.push(mesh);
  }
  // A lateen-rigged fishing canoe anchored off the reef. Use one moving
  // group so both outriggers and the taut lines ride the swell with the hull.
  const boat = new T.Group();
  kit.scene.add(boat);
  boat.name = "Lagoon outrigger";
  boat.userData.infrastructure = true;
  const hull = s.mat(0x086673),
    trim = s.mat(0x894722),
    canvas = s.mat(0xffedc1),
    red = s.mat(0xe14c1b);
  canvas.side = red.side = T.DoubleSide;
  function part(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(kit.track(g), m);
    mesh.position.set(x, y, z);
    boat.add(mesh);
  }
  function spar(a: T.Vector3, b: T.Vector3, w: number) {
    const c = a.clone().lerp(b, 0.5);
    const pole = new T.CylinderGeometry(w, w, a.distanceTo(b), 7);
    pole.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      ),
    );
    part(pole, trim, c.x, c.y, c.z);
  }
  const V = (x: number, y: number, z = 0) => new T.Vector3(x, y, z);
  for (const side of [-1, 0, 1]) {
    const g = new T.SphereGeometry(1, 28, 12);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i);
      pos.setXYZ(
        i,
        4 * u,
        0.38 * pos.getY(i) + 0.51 * u ** 4,
        0.78 * pos.getZ(i),
      );
    }
    g.computeVertexNormals();
    g.scale(1, side ? 0.32 : 1, side ? 0.28 : 1);
    part(g, side ? trim : hull, 0, side ? 0.015 : 0.09, side * 1.78);
  }
  for (const x of [-1.52, 1.52])
    spar(V(x, 0.24, -1.96), V(x, 0.24, 1.96), 0.088);
  spar(V(-0.93, 0.26), V(-0.93, 6.55), 0.087);
  spar(V(-3.52, 0.46), V(0.11, 7.11), 0.056);
  spar(V(-0.93, 6.2), V(3.69, 0.55), 0.022);
  const top = V(0.07, 7.05),
    left = V(-3.46, 0.65),
    right = V(3.43, 1.06);
  for (let i = 0; i < 12; i++) {
    const sail = new T.PlaneGeometry(1, 1, 12, 1),
      p = sail.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const f = (i + (j < 13 ? 0 : 1)) / 12,
        u = (j % 13) / 12;
      const a = left.clone().lerp(right, u).lerp(top, f);
      p.setXYZ(j, a.x, a.y, 0.47 * Math.sin(u * Math.PI) * (1 - f));
    }
    sail.computeVertexNormals();
    part(sail, i === 1 || i === 3 || i > 9 ? red : canvas);
  }
  boat.position.set(33, 0.86, -4);
  boat.rotation.y = 1.15;
  kit.updates.push((now) => {
    boat.position.y = 0.86 + 0.063 * Math.sin(now * 0.0018);
    boat.rotation.z = 0.027 * Math.sin(now * 0.0013);
  });
  trees.place("datePalm", palms, { detail: "far", hit: false });
  trees.place("shrub", bushes, { detail: "far", hit: false });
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
