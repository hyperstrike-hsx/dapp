import * as T from "three";
import { apparatus } from "../apparatus";
import type { Kit } from "../kit";

type Point = [number, number, number];
type Section = [number, number, number, number]; // station, half beam, baseline, sheer
const cream = 0xfff1cf,
  orange = 0xff4315,
  black = 0x141b25,
  chrome = 0xc6d4da,
  teal = 0x007884,
  timber = 0x9e4923,
  blue = 0x123251;
const { sin, cos, PI } = Math;

// Join matched stations instead of stretching a primitive. All craft face -Z.
function loft(rows: Section[], hull = false) {
  const vertices: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const profile = hull
    ? [
        [0, 0],
        [0.67, 0.24],
        [0.91, 0.54],
        [1, 1],
        [-1, 1],
        [-0.91, 0.54],
        [-0.67, 0.24],
      ]
    : Array.from({ length: 20 }, (_, i) => [
        cos((i * PI) / 10),
        0.5 + 0.5 * sin((i * PI) / 10),
      ]);
  const n = profile.length;
  rows.forEach(([z, r, y, h], i) => {
    profile.forEach(([x, v], j) => {
      vertices.push(x * r, y + (h - y) * v, z);
      uv.push(j / n, i / rows.length);
      const a = i * n + j,
        b = i * n + ((j + 1) % n);
      if (i) indices.push(a - n, b - n, b, b, a, a - n);
    });
  });
  const last = n * (rows.length - 1);
  for (let i = 2; i < n; i++)
    indices.push(0, i, i - 1, last, last + i - 1, last + i);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function vessel(kit: Kit, name: string, voice: string) {
  const a = apparatus(kit.scene, name, 0, 0, 0);
  a.root.userData.motor = voice;
  a.root.rotation.order = "YXZ";
  kit.probeHidden.push(a.root);
  function rail(c: number, r: number, ...nodes: Point[]) {
    const curve = new T.CatmullRomCurve3(nodes.map((p) => new T.Vector3(...p)));
    a.part(
      new T.TubeGeometry(
        curve,
        nodes.length === 2 ? 1 : nodes.length * 3,
        r,
        6,
      ),
      c,
      0,
      0,
      0,
    );
  }
  function hull(rows: Section[], c: number, piping: number) {
    const curve = new T.CatmullRomCurve3(
      rows.map(([z, w, y]) => new T.Vector3(w, y, z)),
    );
    const top = new T.CatmullRomCurve3(
      rows.map(([z, , y, h]) => new T.Vector3(h, y, z)),
    );
    const sections: Section[] = Array.from({ length: 41 }, (_, i) => {
      const p = curve.getPoint(i / 40);
      return [p.z, p.x, p.y, top.getPoint(i / 40).x];
    });
    a.part(loft(sections, true), c, 0, 0, 0);
    for (const d of [-1, 1]) {
      const sheer = sections.map(([z, w, , h]): Point => [d * w, h, z]);
      rail(piping, 0.048, ...sheer);
      for (const depth of [0.19, 0.27, 0.39]) {
        rail(
          depth === 0.27 ? chrome : piping,
          0.013,
          ...sections.map(
            ([z, w, y, h]): Point => [
              d * w * (1 - depth * 0.19),
              h - depth * (h - y),
              z,
            ],
          ),
        );
      }
      for (const i of [13, 26, 36]) {
        const [x, y, z] = sheer[i];
        rail(chrome, 0.019, [x * 0.86, y + 0.037, z], [x * 0.86, y + 0.12, z]);
        a.barrel(chrome, x * 0.86, y + 0.115, z, 0.021, 0.23);
      }
      rail(
        cream,
        0.026,
        ...sheer.map(([x, y, z]): Point => [x * 0.98, y - 0.105, z]),
      );
    }
  }
  function end() {
    const body = a.finish();
    kit.track(body.geometry);
    kit.track(body.material);
    body.material.metalness = 0.22;
    body.material.userData.grain = "enamel";
    if (voice !== "floatplane")
      body.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 paintPos;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n paintPos=position;",
          );
        shader.fragmentShader =
          "varying vec3 paintPos;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            `
        #include <color_fragment>
        float tide=1.-smoothstep(-.05,.23,paintPos.y+.016*sin(paintPos.z*41.));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.29,.48,.42),tide*.79);
      `,
          );
      };
  }
  return { ...a, rail, hull, end };
}

function launch(kit: Kit) {
  const { root, part, rail, box, hull, end, barrel } = vessel(
    kit,
    "Reef patrol • cutter 09",
    "outboard",
  );
  hull(
    [
      [-3.72, 0.025, 0.51, 1.04],
      [-3.21, 0.56, -0.06, 0.87],
      [-2.55, 0.93, -0.33, 0.75],
      [-1.53, 1.12, -0.49, 0.64],
      [1.3, 1.09, -0.47, 0.56],
      [3, 0.94, -0.39, 0.53],
    ],
    orange,
    black,
  );
  box(cream, 0, 0.607, 0.01, 1.88, 0.17, 4.59, 0.07);
  box(cream, 0, 0.84, -0.13, 1.7, 0.45, 2.4, 0.1);
  part(
    new T.BoxGeometry(1.51, 0.91, 1.72).rotateX(0.21),
    0x143948,
    0,
    1.42,
    -0.19,
  );
  box(cream, 0, 1.905, -0.19, 1.91, 0.144, 2.37, 0.07);
  box(orange, 0, 1.994, -0.19, 1.78, 0.05, 2.21, 0.02);
  for (const d of [-1, 1]) {
    for (const z of [-1.04, -0.24, 0.66])
      rail(
        cream,
        0.046,
        [d * 0.76, 0.95, z - 0.115],
        [d * 0.76, 1.9, z + 0.098],
      );
    rail(chrome, 0.022, [d * 0.77, 0.98, 0.18], [d * 0.77, 1.92, 0.37]);
    rail(
      chrome,
      0.029,
      [0, 1.35, -3.65],
      [d * 0.82, 1.19, -2.61],
      [d * 1.03, 1.03, -1.62],
      [d * 1.04, 0.94, 1.64],
      [d * 0.94, 0.88, 2.8],
    );
    for (const [x, z] of [
      [0.82, -2.61],
      [1.03, -1.62],
      [1.04, 0.2],
      [1, 1.7],
      [0.94, 2.8],
    ])
      rail(chrome, 0.022, [d * x, 0.55, z], [d * x, 1 - z * 0.058, z]);
    for (const z of [-0.82, 1.4]) {
      rail(timber, 0.012, [d * 1.05, 0.94, z], [d * 1.15, 0.42, z]);
      barrel(cream, d * 1.14, 0.42, z, 0.115, 0.39, true);
      barrel(blue, d * 1.14, 0.54, z, 0.12, 0.048, true);
    }
    const x = d * 0.41;
    box(black, x, 0.34, 3.3, 0.57, 0.97, 0.67, 0.21);
    box(chrome, x, 0.65, 3.3, 0.58, 0.055, 0.68, 0.024);
    box(black, x, -0.32, 3.32, 0.15, 0.78, 0.42, 0.055);
    box(
      d > 0 ? 0x38ff91 : 0xff3123,
      d * 0.84,
      2.05,
      0.5,
      0.12,
      0.105,
      0.23,
      0.05,
    );
    for (let i = 0; i < 5; i++)
      box(black, d * 0.814, 1.03, 0.96 - i * 0.095, 0.104, 0.077, 0.037);
  }
  for (const d of [-1, 1]) {
    for (const z of [1.01, 1.81, 2.58]) {
      rail(chrome, 0.018, [d * 0.93, 0.65, z], [d * 1.02, 0.92, z]);
      part(
        new T.SphereGeometry(1, 14, 12).scale(0.114, 0.27, 0.114),
        cream,
        d * 1.074,
        0.44,
        z,
      );
      rail(black, 0.012, [d * 1.074, 0.68, z], [d * 1.02, 0.93, z]);
    }
    rail(chrome, 0.022, [d * 1.02, 0.92, 1.01], [d * 1.02, 0.92, 2.58]);
    for (let i = 0; i < 9; i++)
      box(
        timber,
        d * (0.05 + 0.102 * i),
        0.71,
        1.77,
        0.096,
        0.039,
        1.36,
        0.009,
      );
  }
  rail(cream, 0.04, [0, 0.86, -1.18], [0, 1.93, -0.987]);
  barrel(chrome, 0, 2.39, 0.29, 0.034, 0.93, true);
  box(cream, 0, 2.49, 0.29, 0.83, 0.116, 0.24, 0.05);
  barrel(orange, 0, 2.88, 0.29, 0.067, 0.153, true);
  part(new T.TorusGeometry(0.261, 0.076, 8, 24), orange, 0, 1.385, 0.805);
  for (const d of [-1, 1])
    for (const a of [-1, 1])
      box(
        cream,
        d * 0.184,
        1.385 + a * 0.184,
        0.814,
        0.175,
        0.1,
        0.152,
        0.025,
        -a * d * 0.8,
      );
  end();
  return root;
}

function floatplane(kit: Kit) {
  const { root, part, rail, box, barrel, end } = vessel(
    kit,
    "Pelican • floatplane",
    "floatplane",
  );
  part(
    loft([
      [-4.12, 0.51, -0.47, 0.52],
      [-3.62, 0.65, -0.66, 0.61],
      [-2.34, 0.73, -0.71, 0.7],
      [-1.66, 0.79, -0.76, 1.01],
      [0.39, 0.762, -0.71, 0.97],
      [1.5, 0.57, -0.52, 0.83],
      [3.64, 0.265, -0.07, 0.59],
      [5.01, 0.066, 0.24, 0.52],
    ]),
    cream,
    0,
    0,
    0,
  );
  barrel(orange, 0, 0.01, -3.997, 0.607, 0.57);
  barrel(black, 0, 0.01, -4.29, 0.484, 0.06);
  part(new T.ConeGeometry(0.255, 0.42, 18), chrome, 0, 0.01, -4.52, -PI / 2);
  part(
    new T.SphereGeometry(1, 20, 12).scale(0.756, 0.68, 1.05),
    blue,
    0,
    0.44,
    -1.245,
  );
  for (const d of [-1, 1]) {
    rail(cream, 0.054, [d * 0.61, 0.35, -1.98], [d * 0.49, 1, -1.46]);
    rail(
      orange,
      0.085,
      [d * 0.618, -0.18, -3.75],
      [d * 0.778, -0.139, -1.36],
      [d * 0.738, -0.1, 0.43],
      [d * 0.394, 0.1, 2.72],
      [d * 0.115, 0.33, 4.64],
    );
    for (const z of [-0.87, -0.16, 0.52, 1.2]) {
      box(
        blue,
        d * (0.756 - Math.max(z, 0) * 0.112),
        0.346,
        z,
        0.104,
        0.54,
        0.562,
        0.051,
      );
    }
    for (const z of [-1.46, 0.83]) {
      rail(chrome, 0.056, [d * 0.481, -0.481, z], [d * 1.31, -1.57, z]);
      rail(black, 0.039, [-1.31, -1.56, z], [1.31, -1.56, z]);
      rail(black, 0.03, [d * 0.37, -0.53, z], [-d * 1.31, -1.56, z]);
      rail(
        cream,
        0.068,
        [d * 0.624, -0.397, -0.33],
        [d * 4.4, 1.06, z * 0.6 - 0.4],
      );
    }
    part(
      loft(
        [
          [-4.1, 0.022, 0.1, 0.38],
          [-3.47, 0.283, -0.14, 0.23],
          [-1.41, 0.335, -0.34, 0.174],
          [0.35, 0.323, -0.37, 0.15],
          [0.39, 0.32, -0.21, 0.149],
          [2.91, 0.172, 0.022, 0.104],
        ],
        true,
      ),
      chrome,
      d * 1.31,
      -1.68,
      0,
    );
    rail(
      orange,
      0.047,
      [d * 1.55, -1.62, -3.56],
      [d * 1.645, -1.69, -1.41],
      [d * 1.63, -1.7, 0.62],
      [d * 1.48, -1.62, 2.79],
    );
  }
  for (const [span, z, y, w] of [
    [7.1, -0.787, 1.055, 1],
    [2.45, 4.28, 0.45, 0.54],
  ]) {
    const wing = (a: number, b: number) =>
      loft(
        [a, b].map((x) => [
          x,
          w * (1.12 - (0.33 * Math.abs(x)) / span),
          -0.12 * w,
          0.138 * w,
        ]),
      ).rotateY(PI / 2);
    part(wing(-span * 0.81, span * 0.81), orange, 0, y, z);
    for (const d of [-1, 1])
      for (const [a, b, c] of [
        [0.81, 0.865, cream],
        [0.865, 0.9, blue],
        [0.9, 1, orange],
      ]) {
        part(
          wing(d > 0 ? a * span : -b * span, d > 0 ? b * span : -a * span),
          c,
          0,
          y,
          z,
        );
      }
  }
  const fin = new T.Shape();
  fin.moveTo(3.13, 0.478);
  fin.lineTo(4.21, 2.227);
  fin.quadraticCurveTo(4.8, 2.45, 4.92, 2.05);
  fin.lineTo(5, 0.37);
  part(
    new T.ExtrudeGeometry(fin, {
      depth: 0.107,
      bevelThickness: 0.033,
      bevelSize: 0.038,
      bevelSegments: 2,
    }),
    orange,
    0.054,
    0,
    0,
    0,
    -PI / 2,
  );
  for (const d of [-1, 1])
    rail(cream, 0.085, [d * 0.094, 1.1, 3.52], [d * 0.094, 1.51, 4.923]);
  end();
  const prop = new T.Group();
  root.add(prop);
  prop.position.z = -4.395;
  const disc = new T.Mesh(
    kit.track(new T.CircleGeometry(1.285, 40)),
    kit.track(
      new T.MeshBasicMaterial({
        color: 0x39463d,
        transparent: true,
        opacity: 0.14,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  prop.add(disc);
  const blade = kit.track(
      new T.SphereGeometry(1, 8, 6).scale(0.084, 0.623, 0.025),
    ),
    paint = kit.track(
      new T.MeshBasicMaterial({
        color: 0x352812,
        transparent: true,
        opacity: 0.39,
        depthWrite: false,
      }),
    );
  for (let j = 0; j < 3; j++) {
    const a = (2 * PI * j) / 3,
      b = new T.Mesh(blade, paint);
    b.position.set(-sin(a) * 0.67, cos(a) * 0.67, 0.01);
    b.rotation.z = a;
    prop.add(b);
  }
  return { root, prop };
}

function outrigger(kit: Kit) {
  const { root, part, hull, rail, box, end } = vessel(
    kit,
    "Lateen • double outrigger",
    "rigging",
  );
  hull(
    [
      [-4.45, 0.02, 0.2, 0.91],
      [-3.04, 0.48, -0.29, 0.56],
      [-1.2, 0.72, -0.34, 0.48],
      [1.91, 0.682, -0.34, 0.45],
      [3.5, 0.34, -0.03, 0.642],
      [3.87, 0.06, 0.36, 0.83],
    ],
    teal,
    timber,
  );
  for (const d of [-1, 1]) {
    part(
      loft([
        [-3.37, 0.012, 0.08, 0.31],
        [-2, 0.15, -0.14, 0.18],
        [2.3, 0.143, -0.126, 0.165],
        [3, 0.054, 0.04, 0.211],
      ]),
      cream,
      d * 1.91,
      0,
      0,
    );
    for (const z of [-1.8, 1.65]) {
      rail(
        timber,
        0.073,
        [0, 0.576, z],
        [d * 1.3, 0.44, z],
        [d * 1.91, 0.13, z],
      );
      for (let j = -1; j < 2; j++)
        box(cream, d * 0.65, 0.511, z + j * 0.052, 0.18, 0.174, 0.028);
    }
    rail(black, 0.014, [d * 1.72, 0.31, 1.65], [0, 5.61, -0.87]);
    rail(black, 0.014, [d * 0.4, 0.47, -3.15], [0, 5.61, -0.87]);
  }
  for (let i = 0; i < 9; i++)
    box(timber, 0, 0.532, -1.66 + i * 0.43, 1.08, 0.04, 0.071);
  rail(timber, 0.076, [0, 0.29, -0.87], [0, 6.26, -0.87]);
  rail(timber, 0.039, [0, 1.02, -3.36], [0, 7.44, 0.22]);
  const sail = kit.track(new T.PlaneGeometry(1, 1, 24, 24)),
    p = sail.attributes.position;
  const tint = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
  const color = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const u = (i % 25) / 24,
      v = 1 - Math.floor(i / 25) / 24;
    const seam = Math.sin(6 * Math.PI * u);
    p.setXYZ(
      i,
      (0.76 * sin(PI * u) + 0.059 * seam * seam) * (1 - v),
      1.02 + 6.42 * v + 0.52 * u * (1 - v),
      0.22 * v + (6.94 * u - 3.36) * (1 - v),
    );
    color.set(
      v > 0.83 || v < 0.09 || u < 0.05
        ? orange
        : v < 0.145 || v > 0.75
          ? teal
          : cream,
    );
    tint.setXYZ(i, color.r, color.g, color.b);
  }
  sail.setAttribute("color", tint);
  sail.computeVertexNormals();
  const cloth = kit.track(
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.83,
    }),
  );
  const canvas = new T.Mesh(sail, cloth);
  root.add(canvas);
  rail(black, 0.012, [0, 1.54, 3.58], [0, 0.69, 3.53]);
  end();
  return { root, canvas };
}

export function lagoonFleet(kit: Kit) {
  const boat = launch(kit),
    plane = floatplane(kit),
    sail = outrigger(kit);
  // A pair of surface ribbons records the hull's path through turns.
  const trail = kit.track(new T.PlaneGeometry(1, 1, 5, 39));
  const attr = trail.attributes.position;
  const foam = kit.track(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { power: { value: 0 }, clock: { value: 0 } },
      vertexShader: `varying vec2 v;void main(){v=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v; uniform float clock,power;
      void main(){
        float x=abs(v.x-.5)*2.,y=1.-v.y;
        float foam=sin(x*60.+y*49.+clock*3.)*sin(y*144.-clock*4.-x*21.);
        float spray=exp(-pow(abs(x-.76+.08*foam)*5.,2.))+.55*(1.-x);
        gl_FragColor=vec4(.8,.98,1.,power*spray*(1.-y)*(.47+.25*foam));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  const wake = kit.place(new T.Mesh(trail, foam), 0, 0, 0, false);
  wake.userData.infrastructure = true;
  wake.frustumCulled = false;
  wake.renderOrder = 4;
  let last = 0,
    course = 1.35;
  return (t: number, speed: number, flight: number) => {
    const dt = last ? Math.min(0.1, t - last) : 0;
    last = t;
    const remaining = (Math.PI - course + Math.PI * 2) % (Math.PI * 2);
    const throttle = speed + (1 - speed) * Math.min(1, remaining * 3);
    course =
      (course +
        Math.min(dt * 0.315 * throttle, speed < 0.04 ? remaining : Infinity)) %
      (Math.PI * 2);
    const a = course;
    const bow = Math.atan2(7 * sin(a), 17 * cos(a));
    const swell = (x: number, z: number) =>
      0.884 +
      0.066 * sin(x * 1.64 + t * 1.84 + z * 0.24) +
      0.027 * sin(z * 1.6 - x * 0.81 + t * 2.2);
    const x = 21 + 7 * cos(a),
      z = -8 - 17 * sin(a);
    boat.position.set(x, swell(x, z), z);
    boat.rotation.set(
      0.035 * sin(t * 2.88) + 0.033 * throttle,
      bow,
      0.044 * sin(t * 2.08) - 0.1 * throttle,
    );
    boat.userData.throttle = throttle;
    foam.uniforms.power.value = throttle;
    foam.uniforms.clock.value = t;
    for (let i = 0; i < 40; i++) {
      const b = a - i * 0.018,
        heading = Math.atan2(7 * sin(b), 17 * cos(b));
      for (let j = 0; j < 6; j++) {
        const w = (j / 5 - 0.5) * (1.95 + i * 0.134);
        const px = 21 + 7 * cos(b) + w * cos(heading) + 1.2 * sin(heading),
          pz = -8 - 17 * sin(b) - w * sin(heading) + 1.2 * cos(heading);
        attr.setXYZ(i * 6 + j, px, 0.03 + swell(px, pz), pz);
      }
    }
    attr.needsUpdate = true;
    const tack = t * 0.104;
    sail.root.position.set(
      33 + 2.42 * cos(tack),
      0.88 + 0.053 * sin(t * 1.73),
      -5 - 10 * sin(tack),
    );
    sail.root.rotation.set(
      0.021 * sin(t * 1.34),
      Math.atan2(2.42 * sin(tack), 10 * cos(tack)),
      -0.074 + 0.038 * sin(1.61 * t),
    );
    sail.canvas.scale.x = 1 + 0.22 * sin(t * 1.43) + 0.055 * cos(t * 4.51);
    const arc = t * 0.31,
      r = 57 - 25 * flight;
    plane.root.position.set(
      r * cos(arc),
      24 - 13 * flight + 3 * sin(arc),
      -11 - 55 * sin(arc),
    );
    plane.root.rotation.set(
      0.046 * cos(arc),
      Math.atan2(r * sin(arc), 55 * cos(arc)),
      -0.36 - 0.21 * flight + 0.061 * sin(arc * 2),
    );
    plane.prop.rotation.z = t * 72;
  };
}
