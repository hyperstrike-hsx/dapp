// Original character surfaces, built in the rig's centimetre bind space.
// Each piece is a closed mesh with its own skin and shares the motion rig.
// Bake at build time so a wave never has to tessellate or paint a character.
import { CatmullRomCurve3, BufferGeometry, Float32BufferAttribute, Vector3, Matrix4, Color } from "three";

const { sin, cos, abs, PI, exp, pow } = Math;
const v = (...p) => new Vector3(...p);
const TAU = 2 * PI;
const palette = new Map();
const color = (hex) => {
  if (!palette.has(hex)) palette.set(hex, new Color(hex));
  return palette.get(hex);
};
const strands = 7,
  cloth = 0,
  skin = 1,
  leather = 2,
  metal = 3,
  blood = 4,
  enamel = 6;
const hide = [0x302724, leather],
  black = [0x191920, leather],
  dull = [0x5c6058, metal],
  steel = [0xa9a796, metal],
  wound = [0x771b1b, blood],
  lip = [0x521e24, blood],
  ivory = [0xd8bd89, enamel],
  rubber = [0x191b1d, leather];
const clamp = (x) => Math.max(0, Math.min(1, x));
// Shirt, trousers, flesh, chest, waist, arm, skull width and jaw. All widths
// are relative to the bind pose. Each row corresponds to a garment atlas cell.
const outfits = [
  [0x303743, 0x414758, 0x79594b, 1.19, 1.11, 1.11, 1.08, 1.13], // response officer
  [0xb5a798, 0x343238, 0xbea691, 0.88, 0.84, 0.82, 0.92, 0.82], // clerk
  [0x69543e, 0x52513c, 0x98725a, 1.06, 0.96, 1, 0.99, 1.04], // scout
  [0x6a2a27, 0x44556a, 0xb79381, 1.16, 1.32, 1.08, 1.11, 1.18], // logger
  [0xb77a21, 0xa47621, 0xa78365, 1.03, 1.11, 1.07, 0.97, 0.94], // hazmat
  [0x282324, 0x29272b, 0xb29887, 0.87, 0.79, 0.84, 0.96, 0.93], // biker
  [0x386367, 0x2d5157, 0x795646, 0.97, 1, 0.94, 1, 0.99], // medic
  [0x827156, 0x8c785f, 0x9b7361, 1.07, 0.92, 0.98, 0.98, 1.06], // ranger
  [0x623939, 0x575253, 0xb49d93, 0.89, 0.9, 0.83, 0.94, 0.87], // drifter
  [0x292c34, 0x242427, 0xb79680, 1.12, 1.07, 1.05, 0.91, 0.89], // riot unit
];
// Two 887px faces per sheet, ordered female A–E then male A–E.
// Eye centre, half eye spacing, eye line, nose, bite, lip centre X and half mouth width.
const faces = [
  [1338, 197, 264, 464, 672, 1346, 128],
  [453, 186, 266, 487, 674, 463, 114],
  [1346, 184, 291, 516, 690, 1355, 98],
  [466, 177, 291, 462, 654, 470, 116],
  [1340, 170, 306, 519, 690, 1348, 106],
  [456, 179, 291, 513, 706, 470, 107],
  [1339, 189, 293, 468, 691, 1347, 124],
  [460, 188, 279, 511, 692, 472, 124],
  [1348, 176, 291, 510, 691, 1361, 107],
  [451, 180, 282, 474, 681, 465, 108],
];

export function infectedGeometry(g, bind, variant, low) {
  const bones = g.skins[0].joints.map((node, i) => ({
    name: g.nodes[node].name.replace(/^bip /, ""),
    i,
    at: v().setFromMatrixPosition(new Matrix4().fromArray(bind, i * 16).invert()),
  }));
  const joint = (name) => bones.find((b) => b.name === name);
  const is = (...ids) => ids.includes(variant);
  const female = variant >= 5;
  const slim = female ? [0.79, 0.78, 0.83, 0.76, 0.84][variant - 5] : 1;
  const handScale = female ? [0.76, 0.76, 0.79, 0.74, 0.78][variant - 5] : 0.956;
  const [shirt, trouser, tone, chestCut, waistCut, sleeveSize, width, chin] = outfits[variant];
  const size = chestCut * (female ? 0.9 : 0.875);
  const belt = waistCut * (female ? 0.89 : 0.86);
  const armSize = sleeveSize * slim * (female ? 0.89 : 0.805);
  const top = [shirt, is(5) ? leather : cloth],
    pants = [trouser, is(5) ? leather : cloth],
    flesh = [tone, skin];
  const tactical = is(0, 2, 7, 9),
    glove = is(0, 4, 5, 7, 9) ? black : flesh;
  let seed = 339 + variant * 17;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Guide joints are identity children of a motion joint, with the same
  // inverse bind matrix. Their translations are solved per actor at runtime.
  // Reserve the same indices on every skin so detached sections can pool.
  const guides = [];
  function guide(parent, count) {
    const chain = { parent: parent.i, points: [], nodes: [] };
    guides.push(chain);
    for (let i = 0; i < count; i++) {
      const index = bones.length;
      chain.nodes.push(index);
      bones.push({ i: index });
    }
    return chain;
  }
  const parts = [];
  let part;
  function section(name) {
    part = { name, pos: [], indices: [], tint: [], joints: [], weights: [], surface: [], uv: [], shapes: new Map() };
    parts.push(part);
  }
  // Record only the vertices affected by a corrective shape. Values are
  // displacements from the undeformed surface in centimetres, before skinning.
  function shape(name, x, y, z) {
    if (Math.max(abs(x), abs(y), abs(z)) < 0.007) return;
    if (!part.shapes.has(name)) part.shapes.set(name, new Map());
    part.shapes.get(name).set(part.pos.length / 3, [x, y, z]);
  }
  // Closed loops along an arbitrary profile. Stitch the last radial segment to
  // the first so that the surface normal stays continuous around the seam.
  function rings(count, steps, sample, weight, material, closed = false) {
    const start = part.pos.length / 3,
      n = low ? Math.max(5, Math.round(count * 0.59)) : count;
    for (let j = 0; j < steps; j++)
      for (let i = 0; i < n; i++) {
        const a = (TAU * i) / n;
        const [p, finish = material, value = 1, paint] = sample(j, a);
        const [primary, secondary = primary, w = 0] = typeof weight === "function" ? weight(p, j, a) : [weight];
        const c = color(finish[0]);
        part.pos.push(...p.toArray());
        part.joints.push(primary.i, secondary.i, 0, 0);
        const blend = Math.round(255 * Math.min(1, Math.max(0, w)));
        part.weights.push(255 - blend, blend, 0, 0);
        part.tint.push(...[c.r, c.g, c.b].map((x) => Math.max(1, Math.min(255, Math.round(255 * x * value)))), 255);
        // UV, blend weight, atlas number, corneal highlight mask.
        const [u, t, opacity, atlas, eye] = paint ?? [0, 0, 0, 0, 0];
        part.uv.push(Math.round(clamp(u) * 65535), Math.round(clamp(t) * 65535));
        part.surface.push(finish[1], Math.round(clamp(opacity) * 255), atlas, Math.round(clamp(eye ?? 0) * 255));
        if (j < steps - 1 || closed) {
          const left = start + j * n + i,
            right = start + j * n + ((i + 1) % n),
            up = j === steps - 1 ? -(steps - 1) * n : n;
          part.indices.push(left, right, left + up, right, right + up, left + up);
        }
      }
  }
  // From bottom to crown. A sign-preserving power squares off pockets and shoes.
  function loft(b, m, origin, rows, n = 14, shape = 1, deform) {
    const power = (x) => Math.sign(x) * pow(abs(x), shape);
    rings(
      n,
      rows.length,
      (j, a) => {
        const [y, rx, rz = rx, z = 0, x = 0, finish = m, shade = 1] = rows[j];
        const p = v(rx * power(sin(a)) + x, y, rz * power(cos(a)) + z);
        const paint = deform?.(p, j, a);
        return [p.add(origin), finish, shade, paint];
      },
      b,
      m,
    );
  }
  function oval(b, m, o, x, y, z, n = 10, tilt = 0, twist = 0, paint) {
    const k = low ? 4 : Math.max(5, Math.round(n * 0.61));
    rings(
      n,
      k + 1,
      (j, a) => {
        const t = PI * (j / k - 0.5),
          p = v(x * sin(a) * cos(t), y * sin(t), z * cos(a) * cos(t));
        if (tilt) p.applyAxisAngle(v(0, 0, 1), tilt);
        if (twist) p.applyAxisAngle(v(0, 1, 0), twist);
        return [p.add(o), m, 1, paint?.(p)];
      },
      b,
      m,
    );
  }
  function box(b, m, o, x, y, z, r = 0.22) {
    const rows = [
      [-y, 0],
      [-y, x - r, z - r],
      [-y + r, x, z],
      [y - r, x, z],
      [y, x - r, z - r],
      [y, 0],
    ];
    loft(b, m, o, rows, 12, 0.27);
  }
  // Sweep a ridge, strap edge, cable, finger or tube along a 3D centreline.
  function pipe(b, m, points, r, n = 7) {
    const path = points.map((p) => v(...p));
    let axis;
    const frames = path.map((p, i) => {
      const up = path[Math.min(i + 1, path.length - 1)]
        .clone()
        .sub(path[Math.max(i - 1, 0)])
        .normalize();
      if (!axis) axis = abs(up.x) > 0.8 ? v(0, 0, 1) : v(1, 0, 0);
      const z = axis.clone().cross(up).normalize();
      axis = up.clone().cross(z);
      return [axis, z];
    });
    rings(
      n,
      path.length,
      (j, a) => {
        const [x, z] = frames[j],
          radius = Array.isArray(r) ? r[j] : r;
        return [
          path[j]
            .clone()
            .addScaledVector(x, sin(a) * radius)
            .addScaledVector(z, cos(a) * radius),
        ];
      },
      b,
      m,
    );
  }
  const pelvis = joint("Pelvis"),
    spine = joint("Spine"),
    chest = joint("Spine1"),
    neck = joint("Neck"),
    head = joint("Head"),
    jaw = joint("jaw");
  const bell = (x, y, w, h) => exp((-x * x) / (w * w) - (y * y) / (h * h));
  const H = chest.at.y,
    waist = pelvis.at.y + 7,
    neckY = neck.at.y;
  const torso = (p) =>
    p.y < waist ? [pelvis, spine, (p.y - waist + 6) / 7] : [spine, chest, (p.y - waist) / (H - waist)];
  const panels = Array.from({ length: 12 }, (_, i) => {
    const a = (TAU * i) / 12;
    const chain = guide(pelvis, 2);
    chain.cloth = "hem";
    const long = is(1, 3, 6, 8);
    chain.points = [10, 3, long ? -10 : -4].map((y) => [16 * belt * sin(a), waist + y, 11.8 * belt * cos(a) - 1]);
    return chain;
  });
  const locks = Array.from({ length: 12 }, () => guide(head, 3));
  section("trunk");
  // Canvas shell with a ragged hem, sagging fabric folds and a loaded belt.
  loft(
    (p, j, a) => {
      if (j < 4 || j > 9) return torso(p);
      const u = (a * panels.length) / TAU,
        index = Math.floor(u);
      const row = j < 6 ? 1 : 0;
      const left = panels[index].nodes[row],
        right = panels[(index + 1) % panels.length].nodes[row];
      return [bones[left], bones[right], u - index];
    },
    top,
    v(),
    [
      [waist - 19, 0],
      [waist - 17, 10 * size, 7, -2, 0, pants],
      [waist - 11, 17 * size, 12, -2, 0, pants],
      [waist - 4, 17 * size, 12, -1, 0, pants],
      [waist - 3, 16 * size, 11, -1, 0, hide],
      [waist, 16 * size, 11, -1],
      [waist + 1, 19 * size, 13, -1],
      [waist + 3, 18 * size, 12.6, -1],
      [waist + 5, 16 * size, 11.3, -1],
      [waist + 6, 17 * size, 11.7, -1],
      [waist + 9, 15 * size, 11, -1],
      [H - 3, 16 * size, 11, 0],
      [H + 1, 16.3 * size, 11.4],
      [H + 3, 15.7 * size, 10.8],
      [H + 8, 17.4 * size, 12.3],
      [H + 13, 18.3 * size, 13.4, -0.9],
      [neckY - 11, 19.5 * size, 13.7, -1.7],
      [neckY - 8, 20.3 * size, 12.4, -2.5],
      [neckY - 4, 20 * size, 10, -3.3],
      [neckY - 1, 12 * size, 8.2, -3.5],
      [neckY + 1, 7, 6.8, -3],
      [neckY + 1, 0],
    ],
    low ? 38 : 56,
    is(0, 9) ? 0.73 : 0.93,
    (p, j, a) => {
      const t = clamp((p.y - waist + 2) / (neckY - waist + 2)),
        front = Math.max(0, cos(a));
      const gut = exp(-((t - 0.34) ** 2) / 0.085);
      if (j >= 16 && j <= 19) p.x *= 1 + 0.26 * Math.max(0, 1 - size);
      p.x *= 1 + (belt / size - 1) * (1 - clamp((t - 0.18) * 2));
      p.z *= belt + (size - belt) * t;
      if (female) {
        const hip = clamp(1 - (p.y - waist + 6) / 14);
        const mid = bell(t - 0.31, 0, 0.24, 1);
        p.x *= 1 - 0.045 * mid - 0.042 * t;
        p.x += (16.7 - belt * 17) * sin(a) * hip;
        p.z *= 1 - 0.105 * t - 0.062 * mid;
        if (j >= 16) p.y -= 0.91 * Math.pow(abs(sin(a)), 3);
      }
      if (j >= 4 && j < 20) {
        const f = sin(5 * a + j * 0.59 + variant) + 0.55 * sin(a * 12 + j);
        p.y += f * (j < 13 ? 0.77 : 0.38);
        p.z += cos(a) * f * 0.47 + front * gut * (is(3) ? 2 : is(1, 5) ? -1.2 : 0);
        if (is(5, 6, 7, 8)) p.z += front * exp(-((t - 0.72) ** 2) / 0.018) * 1.34;
        if (is(0, 7, 9)) p.z += front ** 3 * (1.6 + 0.8 * sin(t * 24));
        if (j < 7 && is(1, 3, 6, 8)) {
          p.y -= (7 - j) * (2.38 + 0.58 * sin(a * 11 + variant));
          p.z += front * (7 - j) * 0.94;
          p.x *= 1 + (7 - j) * (female ? 0.045 : 0.054);
        }
        if (j === 4) p.z += front * 1.1;
        // Subcostal arch and clavicles under tension. Leave the hard
        // centre panels of the carriers uninterrupted.
        const layer = tactical ? 0.28 : is(4) ? 0.43 : 0.91;
        const lateral = abs(p.x);
        const clavicle = bell(lateral - 7, p.y - neckY + 6 - 0.18 * lateral, 5.5, 1.42);
        const ribs = bell(t - 0.58, 0, 0.184, 1) * sin(2.34 * p.y + 0.52 * lateral + variant);
        p.z += layer * front * (0.78 * clavicle + 0.29 * ribs - 0.86 * bell(p.x, t - 0.45, 5, 0.16));
        p.x *= 1 - layer * 0.036 * bell(t - 0.4, 0, 0.19, 1);
        // Separate the yielding fabric from the stiffer centre of the vest.
        const softness = tactical ? 0.35 + 0.5 * abs(sin(a)) : 0.97;
        const tension = softness * bell(t - 0.68, 0, 0.215, 1);
        shape("breath", 0.36 * sin(a) * tension, 0.32 * tension, (0.24 + 0.71 * front) * cos(a) * tension);
        for (const side of [-1, 1]) {
          const pull = clamp(side * sin(a) * 1.6) * softness * bell(t - 0.73, 0, 0.24, 1);
          const fold = pull * sin(21 * t + side * 3 * sin(a));
          shape(
            side > 0 ? "reachL" : "reachR",
            side * 0.5 * pull,
            0.92 * pull + 0.48 * fold,
            1.34 * pull + 0.63 * fold,
          );
        }
      }
      const col = variant % 5,
        row = Math.floor(variant / 5);
      if (j < 4) return [(variant + 0.5 + 0.42 * sin(a)) / 10, 0.14 - 0.032 * j, 0.94, 3];
      // Project the unbroken panel on the back separately. Leave a small
      // unpainted seam where the two sets of UVs meet under the arm.
      if (cos(a) < 0) {
        const opacity = clamp((-cos(a) - 0.17) * 3.1);
        if (is(1, 3, 6, 8)) {
          const fabric = is(1) ? 0 : is(6) ? 2 : 1;
          return [(fabric + 0.5 + 0.42 * sin(a)) / 3, (1.89 - 0.8 * t) / 3, opacity * 0.92, 5];
        }
        return [(variant + 0.5 + 0.4 * sin(a)) / 10, 0.89 - 0.6 * t, opacity * 0.81, 3];
      }
      const across = sin(a) * (0.34 + 0.037 * t);
      return [(col + 0.512 + across) / 5, (row + 0.956 - 0.9 * t) / 2, j > 20 ? 0 : clamp((cos(a) - 0.08) * 3), 2];
    },
  );
  if (tactical || is(4, 5)) {
    loft(
      torso,
      hide,
      v(),
      [
        [waist - 4, 16 * belt, 11 * belt, -1],
        [waist - 3.8, 17.9 * belt, 12.8 * belt, -1],
        [waist - 0.1, 17.7 * belt, 12.6 * belt, -1],
        [waist + 0.2, 16 * belt, 11.6 * belt, -1],
      ],
      28,
      0.91,
    );
    box(spine, dull, v(0, waist - 2, 12 * belt), 3.25, 2.1, 0.68);
    box(spine, black, v(0, waist - 2, 12 * belt + 0.64), 2.3, 1.37, 0.17, 0.1);
  }
  if (tactical || is(6))
    for (const side of [-1, 1]) {
      const x = side * 15 * belt;
      const bag = is(2, 7) ? top : hide;
      box(spine, bag, v(x, waist + 1, 5), 3.42, 5.37, 3.65, 1.26);
      box(spine, bag, v(x, waist + 3.35, 8.5), 3.41, 2.3, 0.57);
      box(spine, black, v(x, waist - 0.85, 8.84), 0.87, 3.61, 0.28);
      box(spine, dull, v(x, waist - 0.33, 9.12), 1.02, 1.11, 0.22);
      box(spine, black, v(x, waist - 0.33, 9.34), 0.75, 0.71, 0.12, 0.08);
    }
  // Keep the cut surface tucked inside the head during head turns.
  loft(
    (p) => [neck, head, clamp((p.y - neckY - 2) / 6)],
    flesh,
    v(0, neckY, -3),
    [
      [-7, 9, 7],
      [-4, 7.9, 6.5],
      [-2, 6.9, 6.38],
      [0, 5.64, 5.36, 0.5],
      [2, 4.93, 5.17, 1],
      [4, 4.82, 5.35, 1.13],
      [5, 4.98, 5.42, 1.2],
      [7, 4.9, 5.1, 1.25],
      [8, 4.15, 4.5, 1.42],
      [8.2, 3.7, 3.95, 1.42, 0, lip],
      [8.3, 3, 3.2, 1.42, 0, wound],
      [8.42, 0],
    ],
    36,
    1,
    (p, j, a) => {
      p.x *= female ? 0.77 : 0.88;
      p.z *= female ? 0.82 : 0.91;
      const tendon = bell(abs(a > PI ? a - TAU : a) - 0.72 - 0.072 * p.y, 0, 0.16, 1);
      p.z += tendon * 0.53 + bell(p.x, p.y - 1.18, 1.26, 1.3) * 0.51 * Math.max(0, cos(a));
    },
  );
  // Turn the collar in on itself. The dark lining continues down to the
  // neckline so that raised shoulders cannot expose the background.
  const raised = is(0, 2, 4, 8, 9),
    wrap = is(4, 8);
  const c = is(0, 9) ? black : top;
  const height = is(6) ? 0.09 : raised ? 3.5 : 2.33;
  const collarScale = female ? 0.86 : 0.97;
  loft(
    (p) => [chest, neck, 0.3 + 0.46 * clamp((p.y - neckY + 4) / 7)],
    c,
    v(0, neckY, -3),
    [
      [-7, 11.3, 10],
      [-4, 10.55, 9.43],
      [-2, 9.92, 8.52],
      [height - 0.62, 9.37, 8.24],
      [height, 9.25, 8.1],
      [height + 0.2, 8.76, 7.88],
      [height - 0.25, 8.39, 7.51, 0, 0, black],
      [-1.77, 6.58, 6.06, 0, 0, black],
      [-3.08, 4.52, 4.41, 0, 0, black],
      [-3.57, 0, 0, 0, 0, black],
    ],
    40,
    0.94,
    (p, j, a) => {
      const turn = Math.max(0, cos(a)),
        drop = raised ? 2.16 : 4.29;
      const seam = wrap ? 0.76 : 0.33;
      p.y += seam * sin(3 * a + j * 0.24) - drop * turn ** 2 + 0.46 * sin(a);
      p.x *= collarScale * (1 + 0.033 * sin(5 * a + j * 0.66));
      p.z *= collarScale;
      const dye = clamp(6 - j);
      const u = 0.5 + 0.4 * sin(a);
      if (is(1, 6, 8)) return [((is(1) ? 0 : is(8) ? 1 : 2) + u) / 3, (1.18 + 0.064 * j) / 3, 0.96 * dye, 5];
      if (is(3)) return [(0.185 + 3 + 0.081 * cos(a * 3)) / 5, 0.19 + 0.031 * j, 0.94 * dye, 2];
      return [(variant + u) / 10, 0.49 + 0.043 * j, 0.84 * dye, 3];
    },
  );
  oval(neck, ivory, v(0, neckY + 7, -2.8), 1.22, 1.19, 1.24);
  // Silhouettes remain distinct from behind. Tanks sit on a carrier frame,
  // the scout and medic have canvas packs and the officer wears a radio.
  if (is(4)) {
    box(chest, black, v(0, H + 9, -15), 10, 14, 3, 1);
    for (const s of [-1, 1]) {
      loft(
        chest,
        dull,
        v(s * 5, H + 10, -19),
        [
          [-16, 0],
          [-15, 4.2],
          [-13, 4.6],
          [-9, 4.7, 4.7, 0, 0, black],
          [-7, 4.7],
          [7, 4.7],
          [9, 4.7, 4.7, 0, 0, black],
          [10, 4.6],
          [13, 4.1],
          [15, 1.7],
          [16, 1.6],
          [16, 0],
        ],
        18,
      );
      pipe(
        chest,
        black,
        [
          [s * 5, H + 25, -19],
          [s * 5, H + 28, -19],
          [s * 10, neckY, -13],
          [s * 11, neckY, -3],
          [s * 11, neckY - 6, 9],
        ],
        0.69,
      );
    }
  } else if (is(0, 2, 6, 7, 9)) {
    const canvas = is(6) ? [0xafa28b, cloth] : top;
    const depth = is(2, 6) ? 6.4 : 2.6;
    box(chest, canvas, v(0, H + 10, -14), 13, 13, depth, 1.7);
    for (const s of [-1, 1]) {
      pipe(
        chest,
        is(2, 7) ? hide : black,
        [
          [s * 12, H + 3, -13],
          [s * 11, neckY - 7, -14],
          [s * 11, neckY - 1, -7],
          [s * 11, neckY - 2, 1],
          [s * 11, neckY - 6, 7],
        ],
        1.61,
      );
      box(chest, canvas, v(s * 6, H + 8, -14 - depth), 5.2, 6.6, 1.85, 0.85);
      for (let i = 0; i < 3; i++) box(chest, hide, v(s * 6, H + 5 + 3 * i, -16 - depth), 4.8, 0.72, 0.25);
    }
    if (is(9, 0)) {
      const x = is(9) ? 12 : -13;
      box(chest, black, v(x, neckY - 10, 11), 3, 5, 1.55, 0.65);
      for (let j = 0; j < 4; j++) box(chest, dull, v(x, neckY - 12 + j, 12.58), 2.15, 0.18, 0.13, 0.1);
      pipe(
        chest,
        black,
        [
          [x, neckY - 6, 11],
          [x, neckY, 10],
          [x * 1.15, neckY + 8, 7],
        ],
        [0.64, 0.35, 0.13],
      );
    }
  }
  for (const s of [-1, 1]) {
    const side = s === 1 ? "L " : "R ",
      upper = joint(side + "UpperArm"),
      elbow = joint(side + "Forearm"),
      hand = joint(side + "Hand"),
      hip = joint(side + "Thigh"),
      knee = joint(side + "Calf"),
      foot = joint(side + "Foot");
    // Sleeves run from the shoulder to the elbow, in the bind pose's horizontal plane.
    const sleeve = [
      [-0.42, 0],
      [-0.32, 5.92],
      [-0.24, 7.1],
      [-0.14, 8.04],
      [-0.07, 8.42],
      [0, 8.6],
      [0.12, 8.4],
      [0.23, 7.9],
      [0.285, 8.1],
      [0.32, 7.7],
      [0.51, 7.2],
      [0.54, 7.45],
      [0.58, 7.28],
      [0.72, 6.54],
      [0.79, 6.95],
      [0.81, 6.76],
      [0.91, 5.77],
      [1, 5.38],
      [1.04, 3.72],
      [1.06, 0],
    ];
    const cuff = [2, 0.48, 1.29, 0.17, 2, 1.79, 0.67, 1.41, 1.94, 2][variant];
    // Two bands around each sleeve yield between the shoulder seam and
    // elbow. Bare skin, the elbow hinge and the armour keep the rigid rig.
    const shortSleeve = cuff < 1;
    const endT = shortSleeve ? cuff : 0.76;
    const sleeveGuides = Array.from({ length: 6 }, (_, i) => {
      const a = (i * TAU) / 6;
      const chain = guide(upper, 2);
      chain.cloth = side.trim();
      chain.free = shortSleeve ? 0.29 : 0.18;
      chain.points = [0.16, 0.65, 1].map((f) => {
        const p = upper.at.clone().lerp(elbow.at, f * endT);
        return [p.x, p.y - 7 * armSize * s * sin(a), p.z + 7 * armSize * cos(a)];
      });
      return chain;
    });
    const arm = (from, to, rows) => {
      const offset = from === elbow ? 1 : 0;
      rings(
        32,
        rows.length,
        (j, a) => {
          const [t, r] = rows[j],
            p = from.at.clone().lerp(to.at, t),
            d = t + offset;
          const bare = d > cuff,
            edge = abs(d - cuff) < 0.068;
          const radius =
            r *
            armSize *
            (bare ? 0.88 : edge ? 1.09 : 1) *
            (1 + 0.042 * sin(4 * a + 6 * t) + 0.028 * sin(7 * a - 15 * t));
          // Deltoid, biceps belly, ulna and wrist have different axes.
          const outer = -s * sin(a),
            forward = cos(a);
          const deltoid = bell(d - 0.15, outer - 0.71, 0.25, 0.68);
          const biceps = bell(d - 0.54, forward - 0.9, 0.24, 0.52);
          const ulna = bell(d - 1.42, outer + 0.76, 0.36, 0.53);
          const wrist = clamp((d - 1.52) * 2.1);
          const triceps = bell(d - 0.42, forward + 0.79, 0.27, 0.54);
          const extensor = bell(d - 1.28, forward - 0.44, 0.31, 0.26);
          const tendon = bell(d - 1.79, forward - 0.19, 0.28, 0.14);
          const folds = bare ? 0 : sin(a * 3 + j * 0.81) * Math.min(0.6, r * 0.08);
          p.x += folds;
          if (edge && shortSleeve && !bare) {
            p.x += s * (0.65 * sin(7 * a + variant) + 0.42 * sin(11 * a) + 1.2 * bell(cos(a) - 0.45, 0, 0.13, 1));
          }
          p.y += outer * radius * (1 + 0.09 * deltoid - 0.11 * ulna - 0.14 * wrist + 0.083 * extensor + 0.059 * tendon);
          p.z += forward * radius * (0.91 + 0.135 * biceps + 0.092 * triceps + 0.08 * ulna + 0.19 * wrist);
          if (!offset && t < 0.24) {
            p.y += Math.max(0, outer) * 0.36;
            p.z += 0.57 * forward * clamp(1 - t / 0.24);
          }
          if (!bare && r > 4) {
            const elbowBunch = bell(d - 1, 0, 0.29, 1);
            const pressure = elbowBunch * (0.34 + 0.48 * forward) * sin(32 * d + 1.5 * sin(a));
            const wave = offset ? "elbow" : s > 0 ? "elbowL" : "elbowR";
            shape(wave, -s * pressure, outer * pressure, forward * pressure);
          }
          const cap = offset ? j < 2 : j >= rows.length - 2;
          const mat = cap ? wound : bare ? flesh : top;
          const sample = is(1, 8, 6)
            ? [
                ((is(1) ? 0 : is(8) ? 1 : 2) + 0.5 + 0.43 * sin(a)) / 3,
                (1.08 + 0.42 * d) / 3,
                bare || cap ? 0 : 0.91,
                5,
              ]
            : [(variant + 0.5 + 0.4 * sin(a + 0.45 * s)) / 10, 0.35 + 0.29 * d, bare || cap ? 0 : 0.75, 3];
          return [p, mat, 0.9 + 0.1 * cos(4 * a + 2 * j), sample];
        },
        (_, j, a) => {
          const t = rows[j][0];
          if (!offset && t >= Math.min(0.24, endT * 0.6) && t <= endT + 0.005) {
            const u = (a * 6) / TAU,
              index = Math.floor(u),
              row = t < 0.78 * endT ? 0 : 1;
            return [bones[sleeveGuides[index].nodes[row]], bones[sleeveGuides[(index + 1) % 6].nodes[row]], u - index];
          }
          if (offset) return t < 0.4 ? [upper, elbow, 0.54 + 1.91 * t] : [elbow, hand, (t - 0.81) * 2.84];
          return t < 0.5 ? [chest, upper, (t + 0.25) * 2.22] : [upper, elbow, (t - 0.77) * 2.08];
        },
      );
    };
    // Continuous shoulder yoke between the clavicle and the sleeve.
    // Follow the shoulder blade through the overhead part of the swipe.
    const clavicle = joint(side + "Clavicle");
    loft(
      (p) => [chest, clavicle, clamp((abs(p.x) - 5) / 10)],
      top,
      v(s * 11.9, neckY - 6.4, -3.5),
      [
        [-10, 0],
        [-7, 6, 6],
        [-4, 7, 7.1],
        [0, 7.6, 7.8],
        [3, 7.3, 6.6],
        [5, 6.8, 5],
        [6, 4, 3.8],
        [6.5, 0],
      ],
      24,
      0.95,
      (p, j, a) => {
        p.y += 0.36 * cos(3 * a + j * 0.38) - s * p.x * 0.14;
        p.z *= female ? 0.77 : 0.86;
        if (is(1, 6, 8))
          return [((is(1) ? 0 : is(8) ? 1 : 2) + 0.5 + 0.36 * sin(a)) / 3, (1.13 + 0.042 * j) / 3, 0.91, 5];
        return [(variant + 0.5 + 0.31 * sin(a)) / 10, 0.42 + 0.024 * j, 0.62, 3];
      },
    );
    arm(upper, elbow, sleeve);
    if (is(0, 9)) {
      const pad = upper.at.clone().lerp(elbow.at, 0.17);
      const shellScale = slim * 0.82;
      pad.y += 3.4 * shellScale;
      oval(upper, black, pad, 10.3 * shellScale, 6.3 * shellScale, 10 * shellScale, 19);
      pad.y += 1.2;
      oval(upper, pants, pad, 9.9 * shellScale, 5.9 * shellScale, 9.7 * shellScale, 22, 0, 0, (p) => [
        (variant + 0.5 + p.x * 0.041) / 10,
        0.63 + p.z * 0.019,
        0.88,
        3,
      ]);
      for (const row of [-1, 1]) {
        const curve = [-7, -4, 0, 4, 7].map((x) =>
          pad
            .clone()
            .add(v(x, 5.9 * Math.sqrt(1 - (x / 10) ** 2 - 0.16), row * 3.86).multiplyScalar(shellScale))
            .toArray(),
        );
        pipe(upper, black, curve, 0.37);
        for (const i of [1, 3]) oval(upper, dull, v(...curve[i]), 0.47, 0.5, 0.47);
      }
    }
    const elbowFabric = cuff > 1 ? top : flesh;
    oval(upper, ivory, elbow.at.clone(), 2.3, 1.64, 1.77);
    const legWidth = (female ? 0.911 : 0.852) * [1.05, 0.89, 1, 1.07, 1.09, 0.83, 0.92, 0.9, 0.83, 0.96][variant];
    const leg = (from, to, rows, b, m) => {
      // From the ankle upward so the winding always faces out.
      rings(
        24,
        rows.length,
        (j, a) => {
          const [t, x, z, finish = m] = rows[j],
            p = from.at.clone().lerp(to.at, t);
          const f = 1 + 0.042 * sin(4 * a - j * 0.9) + 0.038 * sin(7 * a + j * 0.68);

          const kneeHollow = bell(abs(t - (from === hip ? 1 : 0)), cos(a) + 0.9, 0.18, 0.56);
          const calf = from === knee ? bell(t - 0.36, cos(a) + 0.76, 0.18, 0.6) : 0;
          p.x += sin(a) * x * f * legWidth * (1 + 0.061 * calf);
          p.z += cos(a) * z * f * legWidth * (1 + 0.136 * calf - 0.125 * kneeHollow);
          p.y += Math.min(x * 0.16, 1.14) * sin(2 * a + j * 0.6);
          const thigh = from === hip;
          if (thigh) {
            const groin = bell(t - 0.135, 0, 0.29, 1);
            // Adductors sweep inward to meet the pelvic floor.
            p.x -= s * groin * (female ? 2.45 : 1.6) * (1 - 0.66 * s * sin(a));
            p.z += 0.81 * groin * cos(a);
          }
          const distance = thigh ? 1 - t : t;
          if (finish !== wound && distance > 0.04 && distance < 0.46) {
            const fold = sin(distance * 35 + sin(2 * a)) * bell(distance - 0.18, 0, 0.2, 1);
            shape(
              thigh ? (s > 0 ? "kneeL" : "kneeR") : "knee",
              0.44 * fold * sin(a),
              0.38 * fold,
              0.59 * fold * cos(a),
            );
          }
          if (female) {
            p.x -= s * (0.94 * clamp(1 - distance * 4) + 0.48);
          }
          const down = from === hip ? 0.06 + 0.46 * t : 0.52 + 0.45 * t;
          return [
            p,
            finish,
            0.92 + 0.08 * cos(a * 3 + j),
            [(variant + 0.5 + 0.44 * s * sin(a)) / 10, down, finish === wound ? 0 : 0.96, 3],
          ];
        },
        b,
      );
    };
    leg(
      hip,
      knee,
      [
        [1.02, 0, 0, wound],
        [1.015, 4, 4, wound],
        [0.987, 7, 7],
        [0.9, 7.5, 7.4],
        [0.82, 7.3, 7.7],
        [0.73, 8.4, 8.2],
        [0.67, 8, 8.2],
        [0.46, 9.1, 10],
        [0.26, 9.6, 11.5],
        [0.12, 9.6, 11.7],
        [0, 9.4, 11.2],
        [-0.12, 7, 9],
        [-0.18, 0, 0],
      ],
      (p, j) => [hip, pelvis, (j - 7) * 0.18],
      pants,
    );
    if (is(0, 2, 7, 9)) {
      const pocket = hip.at.clone().lerp(knee.at, 0.51);
      pocket.x += s * (female ? 6.28 : 6.99);
      box(hip, pants, pocket, 1.86, 6.92, 5.44, 1.21);
      box(hip, hide, pocket.clone().add(v(s * 1.63, 4.9, 0)), 0.65, 1.71, 5.21);
    }
    oval(hip, ivory, knee.at.clone(), 1.72, 2.66, 1.81);
    section("leg" + (s === 1 ? 0 : 1));
    leg(
      knee,
      foot,
      [
        [1, 0, 0],
        [0.96, 5, 5],
        [0.78, 6.2, 6.1],
        [0.72, 7.42, 7.3],
        [0.66, 7, 6.96],
        [0.58, 6.4, 6.31],
        [0.56, 6.75, 6.56],
        [0.5, 6.92, 7.12],
        [0.48, 6.97, 7.1],
        [0.31, 7.4, 8.1],
        [0.19, 7, 7.1],
        [0.13, 7.3, 7.5],
        [0.05, 6.7, 7],
        [-0.016, 4.7, 4.8, wound],
        [-0.019, 0, 0, wound],
      ],
      knee,
      pants,
    );
    // An overlapping knee guard covers the articulation until the shin detaches.
    if (is(0, 7, 9)) {
      const cap = knee.at.clone().add(v(0, 0.35, 5.1));
      loft(
        knee,
        hide,
        cap,
        [
          [-8, 0],
          [-7, 5.3, 2],
          [-4, 6.66, 3.1],
          [4, 6.51, 3.1],
          [7, 4.91, 2],
          [8, 0],
        ],
        18,
        0.72,
      );
      for (const side of [-1, 1])
        for (const dy of [-4, 4]) oval(knee, dull, cap.clone().add(v(4.6 * side, dy, 2.49)), 0.45, 0.45, 0.37, 8);
      loft(
        knee,
        rubber,
        cap,
        [
          [-6, 0, 0, 2],
          [-4.8, 4.2, 1.4, 1.82],
          [-2.8, 5.25, 2.12, 1.87],
          [2.8, 5.25, 2.12, 1.87],
          [5.3, 4.2, 1.4, 1.82],
          [6, 0, 0, 2],
        ],
        18,
        0.63,
      );
      for (const dy of [-1.77, 0, 1.77]) box(knee, black, cap.clone().add(v(0, dy, 3.92)), 3.79, 0.31, 0.29);
    } else {
      // Soft fabric bridge is bound to the detachable half of the joint.
      loft(
        (p) => [hip, knee, clamp(0.5 - (p.y - knee.at.y) / 14)],
        pants,
        knee.at,
        [
          [-10, 5.9, 6.4],
          [-6, 7.2, 7.4],
          [-2, 7.4, 7.8],
          [0, 7.54, 8.3],
          [2, 7.63, 8],
          [6, 7.38, 7.4],
          [10, 6.73, 6.9],
        ],
        24,
        0.94,
        (p, j, a) => {
          p.x *= legWidth * 1.04;
          p.z *= legWidth * 1.04;
          if (female) p.x -= 1.3 * s;
          return [(variant + 0.5 + 0.44 * s * sin(a)) / 10, 0.63 - 0.036 * j, 0.95, 3];
        },
      );
    }
    const boot = v(foot.at.x, 0, foot.at.z);
    const footwear = is(6, 8) ? 2 : is(2, 3, 7) ? 1 : 0;
    loft(
      foot,
      hide,
      boot,
      [
        [0, 0],
        [0.1, 5.5, 12.4, 6, 0, rubber],
        [1, 6.1, 13.2, 6, 0, rubber],
        [2.5, 6.24, 13.5, 6, 0, rubber],
        [2.96, 6.1, 13.26, 6],
        [5.5, 6, 12.64, 5.7],
        [7.1, 5.8, 11.45, 5.1],
        [9, 5.8, 8.31, 2.41],
        [12, 5.6, 6.6, 0.4],
        [16, 5.75, 6.26],
        [17, 6.31, 6.75],
        [18, 6.32, 6.84],
        [18.2, 0],
      ],
      24,
      0.64,
      (p, j, a) => {
        p.y *= footwear === 2 ? 0.79 : 0.94;
        p.x *= female ? 0.82 : 0.93;
        p.z *= female ? 0.87 : 0.96;
        return [
          (footwear + 0.5 + p.x * 0.07) / 3,
          (2.97 - clamp((j - 4) * 0.123) * 0.91) / 3,
          j < 4 ? 0 : clamp(0.65 + cos(a)),
          5,
        ];
      },
    );
    section("arm" + (s === 1 ? 0 : 1));

    oval(() => [upper, elbow, 0.5], elbowFabric, elbow.at.clone(), 5.74 * armSize, 5.42 * armSize, 5.42 * armSize, 16);
    arm(elbow, hand, [
      [-0.06, 0],
      [-0.04, 4.1],
      [0, 5.35],
      [0.12, 5.95],
      [0.29, 5.78],
      [0.4, 5.57],
      [0.45, 5.73],
      [0.49, 5.12],
      [0.59, 4.58],
      [0.72, 3.93],
      [0.8, 3.76],
      [0.94, 3.36],
      [1.04, 3.22],
      [1.1, 0],
    ]);
    const palm = hand.at.clone();
    if (is(0, 4, 5, 7, 9) || (s === -1 && is(2, 6))) {
      const wrist = hand.at.clone().lerp(elbow.at, 0.106);
      oval(elbow, black, wrist, 2.25 * handScale, 3.58 * handScale, 4.12 * handScale, 16);
      if (is(2, 6, 7))
        oval(elbow, steel, wrist.add(v(0, 3.35 * handScale, 0)), 1.95 * handScale, 0.66, 1.95 * handScale, 13);
    }
    const knuckle = joint(side + "Finger1"),
      tip = joint(side + "Finger11");
    // Taper into the carpal arch and then fan out across the metacarpals.
    // The two rigs have distinct knuckle pivots as well as different wrists.
    const handPoint = (x, y, z) => palm.clone().add(v(s * x, y, z).multiplyScalar(handScale));
    const arch = [
      [-1, 0, 0],
      [0, 2.1, 3],
      [2.25, 2.25, 3.54],
      [4.3, 2.24, 4.14],
      [6.5, 2, 4.32],
      [8.2, 1.74, 4.22],
      [9.4, 1.36, 3.91],
      [10.5, 0, 0],
    ];
    rings(
      28,
      arch.length,
      (j, a) => {
        const [x, h, w] = arch[j],
          u = cos(a);
        const y = -x * 0.235 - s * sin(a) * h + 0.34 * (1 - u * u) - 0.48 * u * u;
        return [handPoint(x, y, x * 0.16 + w * u), glove, 0.88 + 0.09 * cos(3 * a)];
      },
      (_, j) => (j <= 2 ? [elbow, hand, 0.44 + j * 0.28] : [hand, knuckle, (j - 5) * 0.24]),
    );
    for (let i = 0; i < 4; i++) {
      const len = [0.97, 1.04, 0.98, 0.79][i],
        z = 4.34 - i * 2.02,
        curl = 0.39 + 0.46 * rand() + i * 0.078;
      const spread = (1.34 - i) * 0.53,
        start = 9.32 - 0.27 * abs(i - 1) ** 2;
      const fingerPoint = (x, y, d) => handPoint(x, y, z + d).toArray();
      const path = [fingerPoint(6.6, -1.7, -0.45), fingerPoint(start, -2.14, 0)];
      let x = start,
        y = -2.14;
      for (const [length, angle, fan] of [
        [0.45, 0.21, 0],
        [2.69, 0.34, 0.52],
        [0.56, 0.52, 0.62],
        [1.68, 0.78, 0.89],
        [0.49, 1.03, 1],
        [1.24, 1.27, 1.18],
        [0.46, 1.38, 1.2],
        [0.21, 1.41, 1.22],
      ]) {
        x += length * len * cos(angle * curl);
        y -= length * len * sin(angle * curl);
        path.push(fingerPoint(x, y, spread * fan));
      }
      const flex = (p, j) => (j < 3 ? [hand, knuckle, j * 0.49] : [knuckle, tip, (j - 3) * 0.51]);
      const covered = is(0, 4, 9),
        pad = covered ? black : flesh;
      const radius = handScale * (i === 3 ? 0.85 : 1);
      pipe(
        flex,
        pad,
        path,
        [1.12, 1.05, 0.99, 0.85, 0.91, 0.74, 0.77, 0.71, 0.51, 0.06].map((r) => r * radius),
        10,
      );
      if (!covered) {
        const nail = v(...path[7]).add(v(s * 0.54, 0.33, 0).multiplyScalar(radius));
        oval(tip, [0x90725c, enamel], nail, 0.68 * radius, 0.14 * radius, 0.48 * radius, 10, -1.12 * s * curl);
      }
      const centre = handPoint(start - 0.65, -0.88, z);
      oval(hand, glove, centre, 1.42 * radius, 1.02 * radius, radius, 10, -0.3 * s);
      if (glove === black)
        oval(
          hand,
          [0x393631, leather],
          centre.add(v(0, 0.63 * radius, 0)),
          1.28 * radius,
          0.61 * radius,
          0.83 * radius,
          10,
          -0.3 * s,
        );
      else
        pipe(
          hand,
          flesh,
          [handPoint(2.2, 1.48, z * 0.39).toArray(), handPoint(5.5, 0.87, z * 0.72).toArray(), centre.toArray()],
          [0.11, 0.21, 0.18],
          6,
        );
    }
    const thumb = joint(side + "Finger0"),
      end = joint(side + "Finger01");
    const thumbRoot = thumb.at.clone().lerp(palm, 0.24);
    const thumbEnd = end.at.clone().lerp(thumb.at, 0.16);
    oval(
      hand,
      glove,
      handPoint(3.84, -2.12, 3.21),
      3.12 * handScale,
      1.74 * handScale,
      1.8 * handScale,
      12,
      -0.57 * s,
      -0.39 * s,
    );
    pipe(
      (_, i) => (i < 3 ? [hand, thumb, i * 0.5] : [thumb, end, (i - 2) * 0.63]),
      glove,
      [
        handPoint(1.7, -1.3, 2.2),
        thumbRoot,
        thumb.at,
        thumb.at.clone().lerp(thumbEnd, 0.61),
        thumbEnd,
        thumbEnd.clone().add(v(s * 1.21, -1.58, 0.42).multiplyScalar(handScale)),
        thumbEnd.clone().add(v(s * 1.44, -1.98, 0.49).multiplyScalar(handScale)),
      ].map((p) => p.toArray()),
      [1.73, 1.65, 1.31, 1.14, 1.05, 0.91, 0.12].map((r) => r * handScale),
      11,
    );
    part = parts[0];
  }
  section("head");
  // Positive-X eye in bind space. Mirror for the opposite socket.
  part.eyeCenter = [3.23 * width, head.at.y + 10];
  const base = head.at,
    at = (x, y, z) => base.clone().add(v(x, y, z)),
    P = (...args) => at(...args).toArray();
  // Skin follows a skull profile with a projected cheek ridge, hollow temples,
  // brow furrow and two orbital depressions. Front is positive Z.
  const skull = [
    [-1, 0, 0, 3],
    [-0.8, 4, 4.87, 2.4],
    [0.2, 5.1, 5.92, 2.1],
    [1.6, 6.11, 7.1, 1.3],
    [3, 6.6, 7.54, 0.9],
    [4.2, 6.78, 7.97, 0.56],
    [5.3, 7.07, 8.34, 0.4],
    [6.35, 7.61, 8.72, 0.23],
    [7.28, 7.82, 8.93, 0],
    [8.35, 7.91, 9.12, -0.1],
    [9.46, 7.93, 9.24, -0.25],
    [10.49, 8.1, 9.28, -0.4],
    [11.4, 8.31, 9.35, -0.52],
    [12.35, 8.41, 9.41, -0.68],
    [13.93, 8.54, 9.49, -0.8],
    [15.65, 8.42, 9.26, -0.95],
    [17.36, 8.14, 8.9, -1.03],
    [18.9, 7.47, 8.3, -1.17],
    [20.33, 6.35, 7.3, -1.18],
    [21.5, 4.76, 5.48, -1.23],
    [22.29, 2.4, 3.12, -1.25],
    [22.54, 0, 0, -1.25],
  ];
  const dullHair = [0x67584d, strands];
  const [cx, eyeSpan, eyeY, noseY, lipY, lipX, mouthPixels] = faces[variant];
  const steps = low ? 2 : 5;
  const rows = [];
  for (let i = 0; i < skull.length - 1; i++) {
    const count = i >= 13 ? 2 : steps;
    for (let k = 0; k < count; k++) {
      const row = skull[i].map((r, b) => r + ((skull[i + 1][b] - r) * k) / count);
      if (abs(row[0] - 3.45) > 0.31) rows.push(row);
    }
  }
  rows.push(skull.at(-1));
  // Paired lip edges and recessed lining. The teeth stay on the upper and
  // lower jaws respectively while the inner folds unfold across the gap.
  const bite = rows.findIndex((row) => row[0] > 3.45);
  rows.splice(
    bite,
    0,
    ...[-0.225, -0.076, -0.033, 0, 0.033, 0.076, 0.225].map((d) => [
      3.45 + d,
      6.6 + 0.15 * (0.45 + d),
      7.54 + (0.43 * (0.45 + d)) / 1.2,
      0.9 - (0.34 * (0.45 + d)) / 1.2,
    ]),
  );
  const mouthWidth = (mouthPixels * 3.23) / eyeSpan;
  let jawWeight = 0;
  rings(
    low ? 102 : 164,
    rows.length,
    (j, a) => {
      const [y, rx, rz, z] = rows[j];
      const jawline = clamp((7 - y) / 5) ** 1.39;
      const x = sin(a) * rx * (width + (chin - width) * jawline),
        u = abs(x) / width,
        front = Math.max(0, cos(a));
      const socket = bell(u - 3.23, y - 10, 2.34, 1.56),
        cornea = bell(u - 3.23, y - 10, 1.13, 0.66);
      const ridge = bell(u - 3.1, y - 11.18 - 0.14 * u, 2.94, 1.16),
        cheek = bell(u - 4.81, y - 7.37, 2.12, 1.45);
      const mouth = bell(u, y - 3.44, 2.55, 0.72),
        hollow = bell(u - 4.61, y - 5.06, 1.68, 1.54);
      const nasal = is(0, 6, 7) ? 1.36 : is(1, 2) ? 1.01 : 0.88;
      const nose =
        1.48 * bell(u, y - 8.94, 1.08 * nasal, 2.37) +
        2.25 * bell(u, y - 7.06, 1.2 * nasal, 0.96) +
        0.94 * bell(u - 1.28 * nasal, y - 6.84, 0.56, 0.58);
      const corner = clamp(1 - pow(u / (mouthWidth + 0.19), 3)) * clamp(front * 2);
      const biteRow = j - bite - 3;
      const seam = abs(biteRow) <= 2 ? corner : 0;
      const inside = abs(biteRow) < 2 ? clamp(seam * 3) : 0;
      const biteCurve = 0.095 * sin(x * 1.12) + 0.034 * sin(x * 3.47);
      const lipFold = bell(u, y - 3.45, 3.8, 0.72) * front;
      const labial = bell(u, y - 4.39, 2.1, 0.38) + bell(u, y - 2.56, 2.16, 0.41);
      const lid = bell(u - 3.23, y - 10.56, 1.51, 0.22) + 0.73 * bell(u - 3.23, y - 9.49, 1.59, 0.18);
      const crease = bell(u - 2.21 - 0.29 * (6.55 - y), y - 5.22, 0.31, 1.66);
      const tooth = cos(((x + 0.08) * TAU) / 0.82) * bell(u, y - 3.45, 2.35, 0.61);
      const septum = 0.22 * bell(u, y - 6.46, 0.36, 0.33) - 0.47 * bell(u - 0.97 * nasal, y - 6.45, 0.42, 0.27);
      const tearTrough = bell(u - 3.34, y - 8.78 - 0.14 * (u - 3.2) ** 2, 1.88, 0.27);
      const philtrum = bell(u - 0.44, y - 5.67, 0.24, 0.63);
      const wasting = [0.72, 1.26, 0.95, 0.56, 1, 0.98, 0.79, 0.87, 1.12, 1.13][variant];
      const temporal = bell(u - 7.35, y - 11.49, 1.38, 1.79);
      const asymmetry = Math.sign(x) * sin(variant * 3.48 + 1.6);
      const dz =
        septum -
        0.22 * tearTrough +
        0.12 * philtrum -
        0.6 * temporal * wasting +
        0.19 * bell(u - 1.09, y - 11.73, 0.41, 0.81) +
        0.11 * asymmetry * cheek +
        0.31 * lid +
        0.29 * labial -
        0.18 * crease +
        0.049 * tooth -
        inside * (biteRow === 0 ? 1.17 : 0.37) +
        0.74 * ridge +
        0.93 * cheek -
        0.97 * socket +
        0.67 * cornea -
        wasting * hollow -
        0.38 * mouth +
        nose +
        0.81 * bell(u, y - 3.4, 3.8, 1.96) +
        0.78 * bell(u, y - 0.85, 2.61, 0.91);
      const V =
        y < 3.45
          ? 881 + (lipY - 881) * clamp((y + 0.22) / 3.67)
          : y < 7
            ? lipY + ((noseY - lipY) * (y - 3.45)) / 3.55
            : y < 10
              ? noseY + ((eyeY - noseY) * (y - 7)) / 3
              : eyeY - (y - 10) * eyeSpan * 0.266;
      const U =
        cx +
        (lipX - cx) * clamp((10 - y) / 5) +
        (Math.sign(x) * (Math.min(u, 5.45) + 0.49 * Math.max(0, u - 5.45)) * eyeSpan) / 3.23;
      const opacity = clamp((front - 0.25) * 2.88) * clamp((V - 5) / 91) * clamp((y + 1) * 1.76) * (1 - inside);
      const uv = [U / 1774, Math.max(5, V) / 887, opacity, 1, cornea * front];
      const frontFace = clamp((front - 0.37) * 1.9);
      const jawBlend = clamp((4.64 - y) / 2.69) * (1 - corner) + clamp((3.49 - y) / 0.08) * corner;
      jawWeight = jawBlend * frontFace * (is(4) ? 0.14 : 1);
      if (frontFace > 0) {
        const lift = frontFace * bell(u - 2.01, y - 5.32, 1.64, 1.14);
        const noseFlare = frontFace * bell(u - 1.28, y - 6.75, 0.71, 0.65);
        const brow = frontFace * bell(u - 2.27, y - 11.56, 2.51, 1.12);
        shape(
          "snarl",
          Math.sign(x) * (0.17 * lift + 0.16 * noseFlare - 0.11 * brow),
          0.49 * lift + 0.18 * noseFlare - 0.36 * brow,
          0.19 * lift + 0.19 * brow,
        );
        const eyeFold = frontFace * bell(u - 3.22, y - 10, 1.86, 1.18);
        const weight = clamp((y - 10) * 0.91 + 0.5);
        shape("squint", 0, -(y - 10) * eyeFold * 1.04 - 0.064 * eyeFold, 0.16 * eyeFold * weight);
        const tension = frontFace * bell(u - 3.17, y - 5.7, 1.5, 2);
        shape("grimace", 0.25 * tension, Math.sign(x) * 0.39 * tension, 0.14 * tension);
      }
      const beard = is(2, 3) && y < 5.7 && front < 0.58;
      return [
        at(
          x * (1 - 0.048 * jawline - 0.033 * temporal),
          y + sin(a * 4 + 0.3) * 0.07 + biteCurve * lipFold + 0.12 * asymmetry * ridge,
          z + cos(a) * rz + front * dz,
        ),
        inside > 0.25 ? [0x1e080c, 8] : beard ? (is(3) ? dullHair : hide) : flesh,
        1 - 0.28 * socket - 0.25 * hollow,
        uv,
      ];
    },
    () => [head, jaw, jawWeight],
    flesh,
  );
  for (const s of [-1, 1]) {
    const ex = 7.95 * s * width;
    oval(head, flesh, at(ex, 8.52, -0.96), 1.18, 2.63, 1.45, 18, -0.21 * s);
    oval(head, [0x6a4940, skin], at(ex + s * 0.82, 8.72, -0.34), 0.39, 1.49, 0.78, 13, -0.24 * s);
    pipe(
      head,
      flesh,
      [
        [0.68, 6.76, 0.08],
        [1, 8.15, 0.49],
        [1.16, 10.26, 0.28],
        [0.98, 10.93, -0.62],
        [0.76, 10.11, -1.69],
        [0.51, 8.94, -1.26],
      ].map(([x, y, z]) => P(ex + x * s, y, z)),
      [0.19, 0.25, 0.26, 0.34, 0.31, 0.14],
      8,
    );
  }
  if (is(3)) {
    loft(
      head,
      [0x382e2b, cloth],
      base,
      [
        [13.39, 8.53, 9.52, -0.58],
        [13.12, 9.72, 10.45, -0.58],
        [13.35, 10.1, 10.66, -0.66],
        [13.7, 10.22, 10.85, -0.72],
        [16.4, 10.22, 10.93, -0.75],
        [16.78, 10.04, 10.89, -0.75],
        [16.83, 9.59, 10.54, -0.74],
        [17.12, 9.61, 10.36, -0.75],
        [17.6, 9.83, 10.58, -0.8],
        [18.75, 9.61, 10.55, -0.91],
        [19.9, 9.31, 10.3, -1],
        [21.37, 8.42, 9.3, -1.34],
        [22.4, 7.4, 8, -2],
        [23.53, 6.1, 6.87, -2.36],
        [24.3, 4.6, 4.9, -2.8],
        [24.83, 2.44, 2.67, -2.91],
        [25, 0, 0, -2.95],
      ],
      128,
      0.96,
      (p, j, a) => {
        const cuff = j < 7;
        const weight = clamp((16 - j) / 3);
        p.y += weight * (0.65 * sin(a + 0.45) + 0.21 * sin(4 * a + j * 0.36));
        const ridge = cuff ? 0.067 * sin(39 * a) : weight * 0.14 * sin(9 * a + j * 0.46);
        p.x += sin(a) * ridge;
        p.z += cos(a) * ridge;
        return [(0.5 + 0.39 * sin(a)) / 3, (1.08 + 0.042 * j) / 3, cuff ? 0.14 : 0.09, 5];
      },
    );
  }
  if (is(0, 9)) {
    const shell = is(9) ? pants : top;
    loft(
      head,
      shell,
      base,
      [
        [12.93, 0],
        [12.97, 10.43, 11.58, 0.22],
        [13.68, 10.65, 11.7, 0.24],
        [14.11, 10.5, 11.13, -0.59],
        [15.1, 10.32, 10.76, -0.8],
        [17.71, 10.09, 10.51, -0.82],
        [20.47, 9.43, 9.76, -0.93],
        [22.4, 7.87, 8.1, -0.99],
        [23.53, 4.8, 6, -1],
        [24.06, 0],
      ],
      32,
      0.91,
      (p, j, a) => [(variant + 0.5 + 0.42 * sin(a)) / 10, 0.89 - 0.029 * j, 0.79, 3],
    );
    loft(
      head,
      black,
      base,
      [
        [13.68, 10.71, 11.75, 0.24],
        [15.3, 10.52, 11.43, -0.1],
      ],
      32,
      0.91,
    );
    for (const s of [-1, 1]) {
      // Accessory rail, sockets and recessed retention bolts.
      box(head, black, at(10.03 * s, 16.3, -1.7), 0.59, 1.36, 4.76, 0.39);
      for (let k = 0; k < 6; k++) box(head, dull, at(10.6 * s, 16.3, -5.2 + k * 1.41), 0.17, 0.73, 0.28, 0.11);
      for (const z of [-5, 5]) oval(head, dull, at(9.38 * s, 14.4, z), 0.51, 0.49, 0.53, 10);
      box(head, black, at(s * 9.38, 9, -1), 1.8, 4.54, 3.3, 1.33);
      oval(head, shell, at(s * 10.48, 9, -1), 1.42, 4, 3, 14);
      pipe(
        head,
        black,
        [P(s * 9, 13, 2.15), P(s * 7.9, 6.2, 3), P(s * 5, 1.38, 4), P(s * 2, -0.18, 5.6), P(0, -0.21, 6)],
        0.59,
      );
    }
    if (is(0)) {
      box(head, black, at(0, 16, 10.28), 2.95, 2.2, 1);
      box(head, dull, at(0, 16, 11.2), 1.9, 1.48, 0.46);
      box(head, black, at(0, 16, 11.65), 1.3, 1, 0.28);
      pipe(head, rubber, [P(-10, 8, 2), P(-9, 5, 7), P(-6, 4, 10), P(-4, 4, 11)], 0.26);
      oval(head, black, at(-4, 4, 11), 1.32, 0.67, 0.67);
    } else {
      // Raised curved riot shield and hinge.
      for (const s of [-1, 1]) oval(head, dull, at(s * 10.8, 14, 1), 0.78, 1.39, 1.39);
      loft(
        head,
        [0x303f47, metal],
        base,
        [
          [13.5, 11.4, 12.9],
          [14.3, 11.4, 12.9],
          [20, 10.9, 12.4],
          [22, 9.8, 11.4],
        ],
        28,
        0.84,
        (p, j, a) => {
          p.y += 1.3 * cos(a);
          p.z += j * 0.52;
        },
      );
    }
  } else if (is(4, 8)) {
    // Hood encloses the back of the skull. Forward rim rises over the brow.
    const rows = [
      [-4, 13.4, 12],
      [-1, 13.8, 13],
      [4, 12.2, 12.8],
      [9, 11.9, 12.4],
      [14, 11.5, 12.5],
      [19, 10.3, 11.5],
      [23, 7.5, 8],
      [25, 3, 3],
      [25, 0],
    ];
    const hood = (j, a) => {
      const [y, r, d = r] = rows[j],
        front = clamp((cos(a) + 0.025) / 1.025);
      return [
        sin(a) * r * (1 + 0.035 * sin(8 * a)),
        y + Math.max(0, 16.3 - y) * front ** 1.48,
        d * cos(a) - 1 + front * 0.41,
      ];
    };
    loft(head, top, base, rows, 44, 1, (p, j, a) => {
      p.set(...hood(j, a));
    });
    // Reversed winding lines the hood, visible behind the jaw.
    rings(
      44,
      rows.length,
      (j, a) => {
        const [x, y, z] = hood(rows.length - 1 - j, a);
        return [at(x * 0.98, y - 0.08, z * 0.98)];
      },
      head,
      black,
    );
    const rim = Array.from({ length: 41 }, (_, k) => P(...hood(0, ((k - 20) * PI) / 20)));
    pipe(head, black, rim, 1.04);
    pipe(
      head,
      top,
      rim.map(([x, y, z]) => [x, y + 0.56, z + 0.4]),
      0.75,
    );
  }
  // Dense roots under curved locks. Every lock has a tapered cross section,
  // UVs along the fibres and a progressively freer tip for secondary motion.
  function lock(points, radius, looseness = 0, grey = false) {
    const curve = new CatmullRomCurve3(points.map(([x, y, z]) => at(x, y, z)));
    const n = low ? 6 : 12,
      path = curve.getPoints(n);
    const frames = curve.computeFrenetFrames(n, false);
    const strandOffset = rand() * 0.16,
      phase = rand() * TAU;
    const beard = is(2, 3) && points[0][1] < 10;
    const [ex, , ez] = points.at(-1);
    const sector = Math.round((Math.atan2(ex, ez) * locks.length) / TAU);
    const chain = locks[(sector + locks.length) % locks.length];
    if (!beard && looseness > (chain.free ?? 0)) {
      chain.points = curve.getPoints(3).map((p) => p.toArray());
      chain.free = looseness;
    }
    const weight = (p, j) => {
      if (beard) return [head, jaw, 0.5 * clamp((6 - (p.y - base.y)) / 6)];
      if (!looseness) return [head];
      const scaled = (3 * j) / n;
      const segment = Math.min(2, Math.floor(scaled));
      return [segment ? bones[chain.nodes[segment - 1]] : head, bones[chain.nodes[segment]], scaled - segment];
    };
    // Broken edge fibres follow their own curved paths around a tapered
    // core. Share the guide skin so roots stay attached on fast turns.
    if (!low && radius > 0.18) {
      const fibres = radius > 0.47 ? 2 : 1;
      for (let k = 0; k < fibres; k++) {
        const turn = phase + k * 2.7;
        rings(
          3,
          7,
          (j, a) => {
            const index = j * 2,
              t = j / 6;
            const orbit = turn + sin(4 * t + phase) * 0.64 + t * 1.52;
            const extent = radius * (0.21 + 0.67 * sin(t * PI)) + 0.15 * t;
            const thin = (0.023 + 0.019 * cos(phase) ** 2) * (1 - t ** 4);
            const p = path[index]
              .clone()
              .addScaledVector(frames.normals[index], extent * cos(orbit) - thin * sin(a))
              .addScaledVector(frames.binormals[index], extent * sin(orbit) + thin * cos(a));
            return [
              p,
              grey ? dullHair : hair,
              0.63 + 0.34 * sin(turn + a),
              [(grey ? 0.71 : 0.376) + strandOffset, 0.018 + 0.291 * t, 0.69, 6],
            ];
          },
          (p, j) => weight(p, j * 2),
        );
      }
    }
    rings(
      6,
      n + 1,
      (j, a) => {
        const t = j / n,
          r = radius * (0.31 + 0.69 * sin(PI * t)) * (1 - t ** 2.25);
        const pos = path[j]
          .clone()
          .addScaledVector(frames.normals[j], -sin(a) * r)
          .addScaledVector(frames.binormals[j], cos(a) * r * 0.58);
        return [
          pos,
          grey ? dullHair : hair,
          0.74 + 0.21 * cos(a + phase),
          [(grey ? 0.71 : 0.376) + strandOffset + 0.032 * sin(a), 0.018 + 0.291 * t, 0.82, 6],
        ];
      },
      weight,
    );
  }
  const hair = [is(5) ? 0x31201b : 0x171618, strands];
  if (is(2, 5, 6)) {
    // Follow the skull down to the hairline behind the ears. Stagger the
    // parting across the forehead instead of a uniform fringe.
    const short = is(6),
      lift = short ? 0.4 : is(2) ? 1.17 : 0.53;
    rings(
      88,
      19,
      (j, a) => {
        const t = j / 18,
          front = cos(a);
        const hairline =
          9.1 +
          (short ? 6.26 : 7.41) * front +
          0.6 * sin(3 * a + variant) +
          0.32 * sin(7 * a + 0.73) +
          0.25 * sin(23 * a + variant);
        const root = clamp(t * 18);
        const start = hairline + 0.84 + 0.24 * sin(13 * a) + 0.15 * sin(33 * a);
        // Fit the roots to this character's actual cranium, even at the
        // temples and rear where an ellipsoid can cut through the skin.
        const y = start + (22.54 - start) * sin(t * PI * 0.5);
        const index = skull.findIndex((row) => row[0] >= y - 1e-6);
        const lo = skull[index - 1],
          hi = skull[index];
        const interp = (i) => lo[i] + ((hi[i] - lo[i]) * (y - lo[0])) / (hi[0] - lo[0]);
        const shell = 0.939 + root * (0.117 + 0.012 * sin(21 * a + 6 * t) + 0.019 * cos(11 * a - 4 * t));
        const x = interp(1) * width * sin(a) * shell;
        const z = interp(2) * front * shell + interp(3);
        return [
          at(x, y + root * lift, z),
          hair,
          0.76 + 0.14 * sin(23 * a + 2 * t),
          [0.495 + 0.143 * sin(3 * a + 0.66 * t), 0.313 - 0.285 * t, 0.68, 6],
        ];
      },
      head,
    );
    if (is(5)) {
      oval(head, hair, at(0.83, 18.55, -10.65), 4.3, 4.55, 4.69, 23);
      for (let j = 0; j < (low ? 7 : 17); j++) {
        const a = (TAU * j) / (low ? 7 : 17);
        lock(
          [
            [1.1, 18.5, -8],
            [4.4 * cos(a) + 1, 19 + 3.9 * sin(a), -9.9],
            [4.1 * cos(a + 0.63) + 0.7, 19 + 4 * sin(a + 0.63), -13.2],
            [1, 19, -15.6],
          ],
          0.79,
        );
      }
    }
    // Stagger the short curls over an ellipsoidal crown. Nest the base
    // of each curl inside a darker clump so no strand floats off the scalp.
    if (short) {
      const curls = low ? 66 : 213;
      for (let i = 0; i < curls; i++) {
        const a = i * 2.39996 + 0.35 * rand();
        const t = Math.acos(1 - ((1.14 - 0.34 * cos(a)) * (i + 0.5)) / curls) + 0.14 * (rand() - 0.5);
        const turn = 0.32 + rand() * 0.45,
          height = 0.42 + rand() * 0.92;
        const x = 9.02 * sin(t) * sin(a),
          z = 9.87 * sin(t) * cos(a) - 0.86,
          y = 14.44 + 8.78 * cos(t);
        const radius = (low ? 1.4 : 0.63) + height * 0.67;
        rings(
          8,
          6,
          (k, q) => {
            const lat = PI * (k / 5 - 0.5),
              r = radius * cos(lat) * (0.92 + 0.17 * sin(q * 3 + k * 4 + a * 7));
            const u = sin(q) * r,
              h = sin(lat) * radius;
            return [
              at(x + u - (0.32 + 0.4 * sin(a * 7)) * h, y + h * 0.87, z + r * cos(q)),
              hair,
              0.68 + 0.31 * cos(q + k),
              [0.42 + 0.084 * sin(u * 3 + a), 0.14 + 0.091 * cos(h * 2 + t), 0.72, 6],
            ];
          },
          head,
        );
        if (i % 2 === 0) {
          const path = [];
          for (let j = 0; j <= 7; j++) {
            const f = j / 7,
              arc = f * TAU * 1.52 + turn * 5;
            const reach = radius * 1.46 * sin(f * PI);
            const along = 0.64 * sin(arc) + f * 0.89;
            path.push([
              x + along * cos(a) + reach * sin(t) * sin(a),
              y + reach * cos(t) + 0.61 * cos(arc) - 0.86 * f,
              z - along * sin(a) + reach * sin(t) * cos(a),
            ]);
          }
          lock(path, 0.045 + rand() * 0.1, 0.12);
        }
      }
    }
    const count = short ? 0 : low ? 31 : 87;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand() * 0.071,
        dx = sin(a),
        dz = cos(a),
        h = rand();
      if (is(2)) {
        const part = a - 0.25 - h * 0.12;
        lock(
          [
            [1 + dx, 22.46, dz],
            [6.4 * dx + 1.2, 21.5 + 1.7 * h, 7.4 * dz - 1],
            [8.57 * sin(part) + 0.54, 17.4 + h * 1.3, 10.15 * cos(part) - 0.94],
            [8.85 * sin(part - 0.11), 13 + h * 2 + 2.4 * dz, 9.32 * cos(part - 0.11) - 1],
          ],
          0.22 + h * 0.49,
          0.12,
        );
      } else if (dz > 0.39) {
        // Sweep outwards from the parting, staying tangent to the forehead.
        const turn = a + (dx > -0.24 ? 1 : -1) * (0.18 + 0.21 * h);
        lock(
          [
            [0.5, 22.32, -3],
            [6.4 * dx, 20 + h, 8.35 * dz - 1],
            [8.44 * sin(turn), 17.66 + 0.6 * h, 9.79 * cos(turn) - 0.71],
            [8.69 * sin(turn + 0.093), 13.15 + 1.6 * dz + 2.18 * h, 9.9 * cos(turn + 0.093) - 0.68],
          ],
          0.11 + 0.18 * h,
          0.14,
        );
      } else {
        lock(
          [
            [0.5, 22.32, -3],
            [7.61 * dx, 19.1 + h, 8.77 * dz - 1],
            [8.45 * dx, 14.4 + h, 9.61 * dz - 1],
            [8.21 * dx, 10.2 + h * 2.7 + 4.8 * dz, 9 * dz - 1],
          ],
          0.21 + 0.53 * h,
          0.11,
        );
      }
    }
  }
  if (is(2, 5, 6)) {
    // Individually staggered baby hairs and broken tufts interrupt the
    // scalp edge. Sweep the medic's fringe across one temple.
    for (let i = 0; i < (low ? 22 : 96); i++) {
      const a = rand() * 3.46 - 1.73,
        h = rand(),
        curl = is(6) ? 0.18 + 0.24 * h + 0.11 * sin(12 * a) : is(2) ? -0.21 : 0.22 * sin(4 * a) + 0.17;
      const edge = 10.87 + (is(6) ? 7.2 : 6.25) * cos(a) - 3.42 * h + 0.47 * sin(13 * a);
      lock(
        [
          [6.8 * width * sin(a - curl), 19.6, 7.53 * cos(a - curl) - 1],
          [8.44 * width * sin(a - 0.62 * curl), 17.7 + 0.58 * h, 9.45 * cos(a - 0.62 * curl) - 0.73],
          [9.07 * width * sin(a), 15.53 - 0.81 * h, 10.05 * cos(a) - 0.86],
          [8.89 * width * sin(a + 0.37 * curl), edge, 9.92 * cos(a + 0.37 * curl) - 0.83],
        ],
        0.017 + 0.066 * h * h,
        0.19 + 0.21 * h,
      );
    }
    for (let i = 0; i < (low ? 14 : 48); i++) {
      const a = rand() * 2.46 - 1.23,
        r = rand(),
        x = 8.53 * sin(a),
        z = 9.76 * cos(a) - 0.86;
      const edge = 10.4 + 4.66 * cos(a) + 0.72 * sin(7 * a) - r * 2.52;
      lock(
        [
          [x * 0.39, 21, 3.5],
          [x * 0.86, 18.3, z * 0.85],
          [x, 16, z],
          [x + (r - 0.5) * 2.46 + 0.47, edge, z + 0.38],
        ],
        0.025 + 0.07 * r,
        0.07,
      );
    }
  }
  if (is(5, 6, 8, 9)) {
    const hooded = is(8),
      grey = is(9);
    const n = low ? 15 : 45;
    for (const sign of [-1, 1])
      for (let i = 0; i < n; i++) {
        const t = (i + rand()) / n,
          a = 0.85 + t * 1.52;
        if (grey && t > 0.24) continue;
        if (is(5) && t > 0.49) continue;
        if (is(6) && t < 0.06) continue;
        const dx = sign * sin(a),
          dz = cos(a);
        const length = (hooded ? 17.1 : is(5) ? 12.4 : is(6) ? 8.2 : 6.5) + rand() * 5;
        const r = rand(),
          curl = sign * (r - 0.48) * 2.1,
          h = 15.4 - length;
        const radius = hooded ? 0.21 + r * 0.48 : is(6) ? 0.095 + r * 0.23 : 0.05 + r * 0.14;
        if (is(6)) {
          const path = [];
          for (let j = 0; j <= 10; j++) {
            const t = j / 10,
              arc = t * (6 + 8 * r) + a * 2 + r * 6;
            const falloff = sin(t * PI);
            const radial = 7.49 + 1.6 * clamp(4 * t) + (0.52 + 0.39 * cos(arc)) * falloff;
            path.push([
              dx * radial + 0.67 * sin(arc) * falloff + curl * t,
              16.3 - (length + 1.2) * t + 0.32 * sin(arc),
              dz * radial * 1.12 - 0.62 + 0.64 * cos(arc),
            ]);
          }
          lock(path, radius, 0.65);
          continue;
        }
        lock(
          [
            [dx * 7.7, 16.8, 8.31 * dz - 0.3],
            [dx * 8.74, 13.78, 9.72 * dz - 0.44],
            [dx * 9.24 + 0.35 * curl, 9.77, 10.07 * dz - 0.61],
            [dx * 9.18 + curl, 15.4 - length * 0.64, 10.36 * dz - 1.11],
            [dx * 8.81 + 0.47 * curl, h + 2, 10 * dz - 0.49],
            [dx * 8.6 + curl, h, 10.6 * dz - 0.19],
          ],
          radius,
          grey ? 0.21 : hooded ? 0.48 : 0.76,
          grey,
        );
      }
    if (is(5, 8))
      for (let i = 0; i < (low ? 6 : 18); i++) {
        const s = i % 2 ? 1 : -1,
          r = rand(),
          x = s * (4.56 + 2.2 * r);
        lock(
          [
            [x * 0.52, 18.7, 6.8],
            [x * 0.86, 15.9, 8.16],
            [x, 11.8, 8.91 - 1.6 * r],
            [x + s * (1.15 - r), 7 + 3.4 * r, 8.17 - 1.38 * r],
            [x + 0.42 * s, 1.2 + 6 * r, 7.96],
          ],
          0.029 + 0.083 * rand(),
          0.6,
        );
      }
  }
  if (is(2, 3)) {
    // Ragged sideburns follow the cheek. The moving beard shares the jaw pivot.
    for (const s of [-1, 1])
      for (let i = 0; i < (low ? 10 : 25); i++) {
        const t = i / (low ? 10 : 25),
          x = s * (4.19 + t * 3.67) * width;
        const z = 7.15 - 6.2 * t * t;
        const sweep = rand() - 0.5,
          end = rand();
        const curl = 0.63 * sweep;
        lock(
          [
            [x * 0.92, 5.6 + t * 3, z - 1.46],
            [x, 4.66 + t * 2 + sweep, z - 0.14],
            [x * 0.94 + curl, 2.1 + t * 1.72, z + 0.12 - 0.54 * sweep],
            [x * 0.79 + curl, -0.32 + 1.36 * end + t * 1.5, z + 0.3 + curl],
          ],
          0.07 + rand() * 0.21,
          0.08,
          is(3),
        );
      }
  }

  if (is(7)) {
    loft(
      head,
      pants,
      base,
      [
        [13.8, 9.3, 10.7, -1],
        [14.6, 9.39, 10.7, -1],
        [18.1, 9.29, 10.56, -1],
        [20.6, 7.6, 9.1, -1],
        [22.8, 4.9, 5.9, -1],
        [23.1, 0],
      ],
      42,
      0.97,
      (p, j, a) => [(7.5 + 0.43 * sin(a)) / 10, 0.46 - 0.059 * j, 0.91, 3],
    );
    loft(
      head,
      hide,
      base,
      [
        [13.21, 9.41, 10.79, -1],
        [13.93, 9.5, 10.89, -1],
      ],
      36,
    );
    oval(head, top, at(0, 13.98, 10.8), 8.65, 0.66, 6.3, 21);
    box(head, hide, at(0, 17.4, 9.4), 3.49, 1.95, 0.49, 0.42);
    box(head, pants, at(0, 17.4, 9.81), 2.72, 1.46, 0.21, 0.17);
  }
  if (is(2)) {
    const skullPart = part;
    part = parts[0];
    loft(
      neck,
      [0x7a6244, cloth],
      base,
      [
        [-8, 10, 10],
        [-6, 11, 11],
        [-3, 10.4, 10],
        [-2, 10.7, 10.4],
        [0, 9.6, 9.8],
        [1, 8.3, 8.85],
        [1, 6.4, 6],
      ],
      34,
      0.9,
      (p, j, a) => {
        p.y += 0.64 * sin(3 * a + j * 0.61) - 1.5 * cos(a);
        return [(0.5 + 2 + 0.226 * sin(a)) / 5, 0.18 - 0.023 * j, 0.97, 2];
      },
    );
    part = skullPart;
  }
  if (is(4)) {
    oval(head, rubber, at(0, 4.8, 9.72), 5.81, 4.35, 3.84, 18);
    for (const s of [-1, 1]) {
      oval(head, hide, at(4.68 * s, 3.03, 10.9), 2.73, 2.73, 2.36, 14);
      oval(head, dull, at(5.25 * s, 3.07, 12.41), 2.24, 2.24, 1.37, 14);
      for (let j = 0; j < 4; j++) box(head, black, at(s * 5.25, 1.95 + j * 0.68, 13.61), 1.34, 0.15, 0.13, 0.09);
    }
  }
  finishParts(parts);
  return { parts, guides };
}

export function finishParts(parts) {
  for (const p of parts) {
    if (p.pos.length / 3 >= 65536) throw Error("Section exceeds 16-bit vertex limit: " + p.name);
    const geometry = new BufferGeometry()
      .setAttribute("position", new Float32BufferAttribute(p.pos, 3))
      .setIndex(p.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    p.bounds = geometry.boundingBox;
    p.normal = geometry.getAttribute("normal").array.slice();
    const positions = geometry.getAttribute("position");
    for (const [name, displacements] of p.shapes) {
      positions.array.set(p.pos);
      for (const [i, d] of displacements) for (let k = 0; k < 3; k++) positions.array[i * 3 + k] += d[k];
      geometry.computeVertexNormals();
      const normals = geometry.getAttribute("normal").array;
      const changes = new Map();
      for (let j = 0; j < normals.length; j += 3) {
        const x = normals[j] - p.normal[j],
          y = normals[j + 1] - p.normal[j + 1],
          z = normals[j + 2] - p.normal[j + 2];
        if (Math.max(abs(x), abs(y), abs(z)) > 0.009) changes.set(j / 3, [x, y, z]);
      }
      p.shapes.set(name, { displacements, changes });
    }
  }
}
