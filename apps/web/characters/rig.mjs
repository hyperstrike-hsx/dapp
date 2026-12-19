// Bind the two artist T poses in centimetres. +X is anatomical left.
// See credits.html for sources and characters/README.md for the offline import.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Box3, Matrix4, Vector3 } from "three";
import { finishParts } from "../infected.mjs";

const { abs, sign, sin, cos, PI } = Math;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bell = (x, y, w, h) => Math.exp(-((x / w) ** 2 + (y / h) ** 2));

export function rigSculpt(g, bind, female) {
  const name = female ? "wasting" : "hollow";
  const mesh = JSON.parse(gunzipSync(readFileSync(new URL(name + ".json.gz", import.meta.url))));
  const bones = g.skins[0].joints.map((node, i) => ({
    name: g.nodes[node].name.slice(4),
    i,
    at: new Vector3().setFromMatrixPosition(new Matrix4().fromArray(bind, i * 16).invert()),
  }));
  const bone = (n) => bones.find((b) => b.name === n);
  const pelvis = bone("Pelvis"),
    spine = bone("Spine"),
    chest = bone("Spine1"),
    neck = bone("Neck"),
    head = bone("Head"),
    jaw = bone("jaw");
  const guides = [];
  let next = bones.length;
  function ring(parent, count, cloth, free, point) {
    return Array.from({ length: count }, (_, i) => {
      const a = (i * 2 * PI) / count;
      const guide = {
        parent: parent.i,
        cloth,
        free,
        nodes: [next++, next++],
        points: [0, 0.5, 1].map((t) => point(a, t)),
      };
      guides.push(guide);
      return guide;
    });
  }
  const hem = ring(pelvis, 12, "hem", female ? 0.49 : 0.13, (a, t) => [15 * sin(a), 101 - 19 * t, 10 * cos(a) - 1]);
  // Reserve the bald heads' unused guide slots. All bodies must share a
  // palette size because a detached section can reuse any actor's skeleton.
  for (let i = 0; i < 12; i++) guides.push({ parent: head.i, points: [], nodes: [next++, next++, next++] });
  const sides = ["L", "R"].map((id, i) => {
    const joint = (n) => bone(id + " " + n);
    const arm = joint("UpperArm"),
      elbow = joint("Forearm"),
      thigh = joint("Thigh"),
      knee = joint("Calf"),
      foot = joint("Foot");
    const s = i ? -1 : 1;
    const seam = ring(female ? arm : knee, 6, id, 0.29, (a, t) =>
      female
        ? [arm.at.x + s * (3 + t * 12), arm.at.y + 4 * sin(a), arm.at.z + 4 * cos(a)]
        : [foot.at.x + 6 * sin(a), 36 - t * 25, foot.at.z + 6 * cos(a)],
    );
    return {
      id,
      s,
      arm,
      elbow,
      thigh,
      knee,
      foot,
      seam,
      hand: joint("Hand"),
      fingers: joint("Finger1"),
      tips: joint("Finger11"),
      clavicle: joint("Clavicle"),
      toe: joint("Toe0"),
    };
  });
  const eyeCenter = female ? [3.16, 153.3] : [3.36, 155.7];
  const all = { pos: [], indices: [], tint: [], joints: [], weights: [], uv: [], surface: [], shapes: new Map() };
  function shape(key, i, x, y, z) {
    if (Math.max(abs(x), abs(y), abs(z)) < 0.009) return;
    if (!all.shapes.has(key)) all.shapes.set(key, new Map());
    all.shapes.get(key).set(i, [x, y, z]);
  }
  for (const [material, { vertices, indices }] of mesh.entries()) {
    const offset = all.pos.length / 3;
    for (const index of indices) all.indices.push(index + offset);
    for (const [rawX, rawY, rawZ, u, v] of vertices) {
      const i = all.pos.length / 3;
      const a = abs(rawX),
        side = sides[rawX < 0 ? 1 : 0];
      const { id, s, arm, elbow, hand, thigh, knee, foot } = side;
      const cloth = female ? material === 1 : rawY < 99;
      // Piecewise cage matching the shoulder, elbow, wrist, hip, knee and
      // ankle landmarks. Ease each correction out before its adjacent limb.
      const ax = female ? 16 : 20,
        ex = female ? 42 : 49,
        wx = female ? 67 : 77;
      const t = smooth(12, ax + 5, a) * smooth(115, 132, rawY);
      const armX =
        a < ex
          ? abs(arm.at.x) + ((a - ax) * (abs(elbow.at.x) - abs(arm.at.x))) / (ex - ax)
          : a < wx
            ? abs(elbow.at.x) + ((a - ex) * (abs(hand.at.x) - abs(elbow.at.x))) / (wx - ex)
            : abs(hand.at.x) + (a - wx) * (female ? 0.85 : 0.91);
      const leg = smooth(88, 52, rawY);
      const center = female ? 7.8 : 9.1;
      const spread = abs(knee.at.x) + (abs(foot.at.x) - abs(knee.at.x)) * smooth(49, 10, rawY) - center;
      const x = s * ((a + spread * leg * smooth(0, 3.8, a)) * (1 - t) + armX * t);
      const y = rawY * (female ? 0.952 : 0.937) * (1 - t) + (arm.at.y + (rawY - (female ? 140 : 141)) * 0.91) * t;
      const z = rawZ * 0.93 + leg * (female ? 3.5 : 3.1) * smooth(10, 48, rawY) + t * (female ? 1.4 : 2.2);
      const r = abs(x);
      const weights = new Map();
      function add(b, w) {
        if (w <= 0) return;
        const j = typeof b === "number" ? b : b.i;
        weights.set(j, (weights.get(j) ?? 0) + w);
      }
      function fabric(ring, angle, along, weight) {
        const f = (angle / (2 * PI) + 1) * ring.length;
        const column = Math.floor(f),
          frac = f - column;
        for (let j = 0; j < 2; j++) {
          const chain = ring[(column + j) % ring.length],
            w = weight * (j ? frac : 1 - frac);
          add(chain.nodes[0], w * (1 - along));
          add(chain.nodes[1], w * along);
        }
      }
      const armMix = smooth(13, 22, r) * smooth(116, 131, y);
      const legMix =
        smooth(pelvis.at.y + 6, pelvis.at.y - 13, y) * smooth(76, 68, y) +
        smooth(pelvis.at.y + 6, pelvis.at.y - 13, y) * smooth(68, 76, y) * smooth(0, 6, r);
      if (armMix > 0) {
        const fore = smooth(abs(elbow.at.x) - 5, abs(elbow.at.x) + 5, r);
        const palm = smooth(abs(hand.at.x) - 3, abs(hand.at.x) + 3, r);
        const fingers = smooth(6, 10, r - abs(hand.at.x)),
          tips = smooth(11, 14, r - abs(hand.at.x));
        const silk = female && cloth ? 0.86 * smooth(19, 29, r) : 0;
        if (silk)
          fabric(side.seam, Math.atan2(y - arm.at.y, z - arm.at.z), smooth(24, 32, r), silk * armMix * (1 - fore));
        add(arm, armMix * (1 - fore) * (1 - silk));
        add(elbow, armMix * (fore - palm));
        add(hand, armMix * (palm - fingers));
        add(side.fingers, armMix * (fingers - tips));
        add(side.tips, armMix * tips);
      }
      if (legMix > 0) {
        const calf = smooth(knee.at.y + 6, knee.at.y - 6, y);
        const ankle = smooth(14, 6, y),
          toe = smooth(4, 11, z);
        const cuff = cloth && !female ? 0.91 * smooth(34, 12, y) : 0;
        if (cuff)
          fabric(
            side.seam,
            Math.atan2(x - foot.at.x, z - foot.at.z),
            smooth(26, 11, y),
            cuff * legMix * (calf - ankle),
          );
        add(thigh, legMix * (1 - calf));
        add(knee, legMix * (calf - ankle) * (1 - cuff));
        add(foot, legMix * ankle * (1 - toe));
        add(side.toe, legMix * ankle * toe);
      }
      const body = 1 - armMix - legMix;
      const skull = smooth(head.at.y - 3, head.at.y + 2, y) * smooth(13, 8, r);
      const collar = smooth(neck.at.y - 7, neck.at.y + 1, y) * smooth(15, 6, r);
      const mandible = smooth(eyeCenter[1] - 3, eyeCenter[1] - 8, y) * smooth(2, 7, z) * 0.56;
      const upper = smooth(94, 117, y),
        back = smooth(85, 101, y);
      const shoulder = smooth(6, 16, r) * smooth(118, 136, y);
      const loose = cloth ? (female ? 0.87 : 0.42) * smooth(99, 85, y) : 0;
      if (loose) fabric(hem, Math.atan2(x, z + 1), smooth(94, 82, y), body * (1 - back) * loose);
      add(pelvis, body * (1 - back) * (1 - loose));
      add(spine, body * (back - upper));
      add(chest, body * upper * (1 - collar) * (1 - shoulder));
      add(side.clavicle, body * upper * (1 - collar) * shoulder);
      add(neck, body * collar * (1 - skull));
      add(head, body * skull * (1 - mandible));
      add(jaw, body * skull * mandible);
      const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = top.reduce((sum, e) => sum + e[1], 0);
      if (!total) throw Error("Unbound sculpt vertex");
      let remaining = 255;
      for (let j = 3; j >= 0; j--) {
        const w = j ? Math.round((255 * (top[j]?.[1] ?? 0)) / total) : remaining;
        all.weights[i * 4 + j] = w;
        all.joints[i * 4 + j] = top[j]?.[0] ?? 0;
        remaining -= w;
      }
      const dx = r - eyeCenter[0],
        dy = y - eyeCenter[1],
        front = smooth(4, 8, z);
      const eye = front * bell(dx, dy, 1.22, 0.64);
      shape("squint", i, 0, -dy * front * bell(dx, dy, 1.85, 1.4) * 0.69, 0);
      const snarl = front * bell(r - 2, dy + 5.1, 2.4, 1.42);
      shape("snarl", i, 0.24 * s * snarl, 0.68 * snarl, 0.37 * snarl);
      const grimace = front * bell(r - 2.6, dy + 7, 2.5, 2);
      shape("grimace", i, 0.55 * s * grimace, -0.43 * grimace, 0.23 * grimace);
      const breath = bell(r, y - 121, 15, 12);
      shape("breath", i, x * 0.018 * breath, 0.28 * breath, z * 0.052 * breath);
      const pull = bell(r - 16, y - 130, 5.6, 7);
      shape("reach" + id, i, -s * 0.55 * pull, 0.29 * pull, 0.91 * pull);
      const fold = bell(r - 12, y - knee.at.y, 8, 5) * Math.cos(y * 1.3) * (cloth ? 0.46 : 0.12);
      shape("knee" + id, i, s * 0.26 * fold, 0, fold);
      all.pos.push(x, y, z);
      all.uv.push(u, v);
      all.tint.push(...(cloth ? [49, 47, 44] : [111, 99, 83]), 255);
      all.surface.push(cloth ? 0 : 1, 249, 7 + material, Math.round(255 * eye));
    }
  }
  finishParts([all]);
  return { parts: split(all, head, sides, eyeCenter), guides };
}

// Compute normals and correctives before the cut. Boundary vertices on
// opposite sides of a joint keep identical normals, skin weights and deltas.
function split(all, head, sides, eyeCenter) {
  const parts = ["trunk", "head", "arm0", "arm1", "leg0", "leg1"].map((name) => ({
    name,
    indices: [],
    pos: [],
    normal: [],
    uv: [],
    surface: [],
    joints: [],
    weights: [],
    tint: [],
    shapes: new Map(),
    bounds: new Box3(),
  }));
  parts[1].eyeCenter = eyeCenter;
  const remap = parts.map(() => new Map());
  const center = new Vector3(),
    p = new Vector3();
  for (let k = 0; k < all.indices.length; k += 3) {
    const tri = all.indices.slice(k, k + 3);
    center.setScalar(0);
    for (const i of tri) center.add(p.fromArray(all.pos, i * 3));
    const { x, y } = center.divideScalar(3);
    const side = Number(x < 0);
    const id =
      y > head.at.y - 1 && abs(x) < 11
        ? 1
        : y > 110 && abs(x) > abs(sides[side].elbow.at.x)
          ? 2 + side
          : y < sides[side].knee.at.y
            ? 4 + side
            : 0;
    const part = parts[id],
      map = remap[id];
    for (const i of tri) {
      if (!map.has(i)) {
        const index = map.size;
        map.set(i, index);
        part.bounds.expandByPoint(p.fromArray(all.pos, i * 3));
        for (const [key, n] of Object.entries({ pos: 3, normal: 3, uv: 2, surface: 4, joints: 4, weights: 4, tint: 4 }))
          for (let j = 0; j < n; j++) part[key].push(all[key][i * n + j]);
        for (const [key, shape] of all.shapes) {
          if (!shape.displacements.has(i) && !shape.changes.has(i)) continue;
          if (!part.shapes.has(key)) part.shapes.set(key, { displacements: new Map(), changes: new Map() });
          const target = part.shapes.get(key);
          for (const channel of ["displacements", "changes"])
            if (shape[channel].has(i)) target[channel].set(index, shape[channel].get(i));
        }
      }
      part.indices.push(map.get(i));
    }
  }
  // Close the two exposed cut faces using the actual seam, slightly recessed
  // so the red tissue stays inside the intact model. The live stump effect
  // covers the trunk side, but the flying section needs its own moving cap.
  for (const [j, joint] of [head, ...sides.map((s) => s.elbow), ...sides.map((s) => s.knee)].entries()) {
    const id = j + 1,
      part = parts[id],
      map = remap[id];
    const seam = new Map();
    for (const [src, dest] of map) if (remap[0].has(src)) seam.set(dest, src);
    const edges = new Map();
    for (let i = 0; i < part.indices.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const a = part.indices[i + k],
          b = part.indices[i + ((k + 1) % 3)];
        if (!seam.has(a) || !seam.has(b)) continue;
        if (!edges.delete(b * 65536 + a)) edges.set(a * 65536 + b, [a, b]);
      }
    const cut = [
      new Vector3(0, 1, 0),
      new Vector3(1, 0, 0),
      new Vector3(-1, 0, 0),
      new Vector3(0, -1, 0),
      new Vector3(0, -1, 0),
    ][j];
    for (const [mesh, dir] of [
      [part, 1],
      [parts[0], -1],
    ]) {
      const hub = mesh.pos.length / 3;
      mesh.pos.push(
        ...joint.at
          .clone()
          .addScaledVector(cut, dir * 1.6)
          .toArray(),
      );
      mesh.joints.push(joint.i, 0, 0, 0);
      mesh.weights.push(255, 0, 0, 0);
      const rim = new Map();
      for (const [vertex, source] of seam) {
        const index = mesh.pos.length / 3;
        rim.set(vertex, index);
        mesh.pos.push(...all.pos.slice(source * 3, source * 3 + 3));
        for (const key of ["weights", "joints"]) mesh[key].push(...all[key].slice(source * 4, source * 4 + 4));
        for (const [name, target] of mesh.shapes) {
          const delta = all.shapes.get(name).displacements.get(source);
          if (delta) target.displacements.set(index, delta);
        }
      }
      for (let i = hub; i < mesh.pos.length / 3; i++) {
        mesh.normal.push(...cut.clone().multiplyScalar(-dir).toArray());
        mesh.uv.push(0, 0);
        mesh.tint.push(i === hub ? 12 : 65, 2, 2, 255);
        mesh.surface.push(4, 0, 0, 0);
      }
      for (const [a, b] of edges.values())
        mesh.indices.push(hub, rim.get(dir === 1 ? b : a), rim.get(dir === 1 ? a : b));
    }
  }
  for (const part of parts) {
    if (part.name.startsWith("leg")) {
      const knee = part.name === "leg0" ? "kneeL" : "kneeR";
      if (part.shapes.has(knee)) {
        part.shapes.set("knee", part.shapes.get(knee));
        part.shapes.delete(knee);
      }
    }
    part.normal = Float32Array.from(part.normal);
    for (const [key, shape] of part.shapes) if (!shape.displacements.size) part.shapes.delete(key);
  }
  return parts;
}
