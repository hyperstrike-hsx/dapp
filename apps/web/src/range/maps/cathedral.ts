import { joinery } from "../joinery";
import { cathedralBell } from "./bell";
import { winch } from "./switches";
import { nave, leaded } from "./nave";
import * as T from "three";
import type { SetDress } from "./expedition";
import type { Light } from "./underground";
import { beforeRemoval } from "../breakables";

export function cathedral(s: SetDress, light: Light, loader: T.TextureLoader) {
  const { kit, mat, photo, box, put, control } = s;
  const stone = photo("sandstone_cracks", 0x9c9284),
    shadow = photo("choir_ashlar", 0x655b67),
    ivory = photo("sandstone_cracks", 0xe7d2ab),
    gold = mat(0xe4ae4f, 0.22, 0.67);
  const rose = kit.track(loader.load("/environment/rose.webp"));
  rose.colorSpace = T.SRGBColorSpace;
  rose.anisotropy = 8;
  const glass = kit.track(
    new T.MeshStandardMaterial({
      map: rose,
      emissiveMap: rose,
      bumpMap: rose,
      bumpScale: -0.012,
      emissive: 0xffffff,
      emissiveIntensity: 3.2,
      roughness: 0.115,
      metalness: 0.18,
      envMapIntensity: 2,
      side: T.DoubleSide,
    }),
  );
  leaded(glass);
  const tau = 2 * Math.PI;
  const bundled = joinery("cluster", 1.12, 13, 1.12, 3);
  const column = new T.CylinderGeometry(1, 1, 1, 20);
  const torus = new T.TorusGeometry(1, 0.052, 9, 80);
  const base = new T.CylinderGeometry(0.87, 1, 1, 12);
  const oct = new T.OctahedronGeometry(1);
  const arch = (w: number, h: number, r: number) => {
    const curve = new T.QuadraticBezierCurve3(
      new T.Vector3(-w, 0, 0),
      new T.Vector3(-w * 0.98, h * 0.63, 0),
      new T.Vector3(0, h, 0),
    );
    return new T.TubeGeometry(curve, 20, r, 9, false);
  };
  const transverse = arch(9.33, 8, 0.27),
    rib = arch(9.89, 8, 0.129),
    lancet = arch(2.6, 4, 0.19);
  const daylight = nave(s, loader, stone, ivory, gold, shadow);
  // Twisted gilt shafts, chased collars and the rays of the monstrance.
  const vine = new T.TubeGeometry(
    new T.CatmullRomCurve3(
      Array.from({ length: 65 }, (_, j) => {
        const a = (j * tau) / 16;
        return new T.Vector3(
          0.26 * Math.cos(a),
          (j * 3.14) / 64,
          0.26 * Math.sin(a),
        );
      }),
    ),
    96,
    0.053,
    6,
  );
  const bole = new T.CylinderGeometry(0.231, 0.269, 3.2, 14).translate(
    0,
    1.6,
    0,
  );
  const enamel = mat(0x75142b, 0.24, 0.31);
  const giltRib = arch(9.03, 7.89, 0.072);
  const ray = new T.ConeGeometry(0.152, 1, 5);
  const wheels: {
    position: [number, number, number];
    rotation: [number, number, number];
  }[] = [];
  let roseIntact = true;
  for (const z of [-31, 10.48]) {
    const d = z < 0 ? 1 : -1;
    const facade = new T.Shape();
    facade.moveTo(-11.5, -0.1);
    facade.lineTo(11.5, -0.1);
    facade.lineTo(11.5, 22.9);
    facade.lineTo(-11.5, 22.9);
    facade.closePath();
    const aperture = new T.Path();
    aperture.absarc(0, 13, 5.77, 0, tau, true);
    facade.holes.push(aperture);
    put(
      new T.ExtrudeGeometry(facade, {
        depth: 0.44,
        bevelEnabled: false,
        curveSegments: 48,
      }),
      shadow,
      [0, 0, z - 0.22],
    );
    // Deep skyline with slate mansards and cypress silhouettes beyond each oculus.
    const slate = mat(0x385065),
      leaves = mat(0x345943),
      roof = new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4),
      tree = new T.SphereGeometry(1, 10, 8);
    const sky = kit.track(
      new T.ShaderMaterial({
        vertexShader:
          "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
        fragmentShader: `varying vec2 v;
        float mist(vec2 p){vec2 i=floor(p),u=fract(p);u*=u*(3.-2.*u);
          vec4 n=fract(sin(dot(i,vec2(71.,37.))+vec4(0.,71.,37.,108.))*1835.);
          return mix(mix(n.x,n.y,u.x),mix(n.z,n.w,u.x),u.y);}
        void main(){
          float glow=length((v-vec2(.49,.69))*vec2(1.67,1.));
          vec2 uv=v*vec2(12.,24.);
          float cloud=.61*mist(uv)+.24*mist(uv*2.7)+.15*mist(uv*6.4);
          vec3 sky=mix(vec3(3.9,2.38,1.1),vec3(.18,.48,1.22),smoothstep(.32,.79,v.y));
          sky=mix(sky,vec3(3.4,2.86,2.59),smoothstep(.48,.75,cloud)*.76);
          gl_FragColor=vec4(sky+vec3(5.,2.8,1.2)*exp(-25.*glow),1.);
        }`,
        side: T.DoubleSide,
      }),
    );
    put(new T.PlaneGeometry(150, 90), sky, [0, 26, z - d * 49]);
    const drum = new T.CylinderGeometry(1, 1, 1, 16),
      spire = new T.ConeGeometry(1, 1, 12);
    const patina = mat(0x397477, 0.5, 0.21);
    for (const side of [-1, 1]) {
      const x = side * 5.7,
        top = side === d ? 23 : 18,
        at = z - d * 16;
      box(stone, x, top * 0.5, at, 4.2, top, 4.2);
      for (const lift of [-5, -4.65, -0.2, 0])
        box(ivory, x, top + lift, at, 4.58, 0.22, 4.58);
      for (const u of [-1, 0, 1])
        box(slate, x + u, top - 2.36, at + 2.12 * d, 0.59, 3.54, 0.12);
      put(drum, ivory, [x, top + 0.62, at], [1.97, 1.21, 1.97]);
      put(spire, patina, [x, top + 4.4, at], [2.43, 6.6, 2.43]);
      put(drum, gold, [x, top + 7.86, at], [0.07, 1.62, 0.07]);
      box(gold, x, top + 8.23, at, 0.94, 0.096, 0.096);
    }
    for (let i = 0; i < 36; i++) {
      const x = ((i % 18) - 8.5) * 3.95,
        h = (i < 18 ? 11 : 15) + 6 * s.rand(),
        at = z - d * (i < 18 ? 19 : 31);
      box(ivory, x, h / 2, at, 3.8, h, 4);
      put(roof, slate, [x, h + 1.6, at], [3, 3.3, 3]);
      box(stone, x + 1, h + 1.1, at, 0.52, 3, 0.6);
      for (const dx of [-1, 0, 1])
        box(slate, x + dx, h - 1.42, at + d * 2.02, 0.52, 1.54, 0.12);
      if (i < 18) {
        const tz = z - d * (7 + s.rand() * 6);
        for (let j = 0; j < 5; j++)
          put(
            tree,
            leaves,
            [x + 1.3 * Math.sin(j), 9 + s.rand() * 4, tz + Math.cos(j)],
            [1.54, 2.2 + s.rand() * 1.8, 1.4],
          );
      }
    }
    const disk = kit.instances(
      kit.track(new T.CircleGeometry(5.83, 96)),
      glass,
      [
        {
          position: [0, 13, z + 0.29 * d],
          rotation: [0, z < 0 ? 0 : Math.PI, 0],
        },
      ],
      true,
      false,
    );
    disk.name = "Great rose";
    if (z < 0)
      beforeRemoval.set(disk, () => {
        roseIntact = false;
      });
    kit.targets.push({ parts: [disk], kind: "pane" });
    for (let i = 0; i < 80; i++) {
      const a = (i * tau) / 80,
        h = i % 5 === 0 ? 1.31 : i % 2 ? 0.63 : 0.94;
      put(
        ray,
        gold,
        [
          (7 + h / 2) * Math.cos(a),
          13 + (7 + h / 2) * Math.sin(a),
          z + d * 0.58,
        ],
        [1, h, 1],
        [0, 0, a - Math.PI / 2],
      );
    }
    for (const r of [6.08, 6.53, 6.95])
      put(torus, r === 6.53 ? gold : ivory, [0, 13, z + d * 0.34], [r, r, r]);
    for (let j = 0; j < 32; j++) {
      const a = (j * tau) / 32;
      put(
        oct,
        gold,
        [Math.cos(a) * 6.54, 13 + Math.sin(a) * 6.54, z + d * 0.79],
        [0.23, 0.42, 0.3],
        [0, 0, a - Math.PI / 2],
      );
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const height = 7 + Math.sin(i * 0.39) * 5;
        put(
          column,
          gold,
          [side * (7.19 + i * 0.29), height / 2, z + d * 0.56],
          [0.115, height, 0.115],
        );
      }
  }
  box(shadow, 0, 21.5, -10, 24, 0.34, 43);
  for (let i = 0; i < 8; i++) {
    const z = 10 - i * 5.8;
    for (const side of [-1, 1]) {
      const x = side * 9.33;
      put(
        transverse,
        ivory,
        [0, 13, z],
        [1, 1, 1],
        [0, side > 0 ? Math.PI : 0, 0],
      );
      for (const dz of [-1, 1])
        if ((dz < 0 && i !== 7) || (dz > 0 && i !== 0))
          put(
            rib,
            stone,
            [0, 13, z + dz * 2.9],
            [1, 1, 1],
            [0, (side > 0 ? Math.PI : 0) + side * dz * 0.302, 0],
          );
      put(giltRib, gold, [0, 13, z], [1, 1, 1], [0, side > 0 ? Math.PI : 0, 0]);
      const shaft = x - side * 0.62;
      for (const y of [1, 4.48, 8.69]) {
        put(bole, enamel, [shaft, y, z], [1, 1, 1]);
        for (let k = 0; k < 3; k++)
          put(vine, gold, [shaft, y, z], [1, 1, 1], [0, (tau * k) / 3, 0]);
      }
      put(column, gold, [shaft, 8.17, z], [0.32, 1.05, 0.32]);
      for (const y of [1.04, 4.17, 4.55, 7.6, 8.7, 11.86, 12.86]) {
        put(base, gold, [shaft, y, z], [0.395, 0.16, 0.395]);
        for (let j = -2; j <= 2; j++)
          put(
            oct,
            enamel,
            [
              shaft - side * 0.37 * Math.cos(j * 0.57),
              y,
              z + 0.37 * Math.sin(j * 0.57),
            ],
            [0.055, 0.084, 0.055],
          );
      }
      put(bundled, stone, [x, 6.5, z]);
      for (let k = 0; k < 8; k++) {
        const a = (k * tau) / 8;
        put(
          column,
          ivory,
          [x + 0.55 * Math.sin(a), 6.5, z + 0.55 * Math.cos(a)],
          [0.108, 13, 0.108],
        );
      }
      for (const y of [0.34, 0.83, 4.32, 11.96, 12.41, 12.93]) {
        const r = y === 4.32 ? 0.72 : 0.88;
        put(
          base,
          y === 4.32 || y === 12.41 ? gold : stone,
          [x, y, z],
          [r, y === 0.34 ? 0.68 : 0.32, r],
        );
      }
      if (i === 7) continue;
      const mid = z - 2.9;
      box(shadow, side * 10.24, 10.6, mid, 0.46, 21.2, 5.86);
      for (const f of [-1, 1]) {
        put(
          lancet,
          ivory,
          [side * 9.59, 12, mid],
          [1, 1, 1],
          [0, (f * Math.PI) / 2, 0],
        );
      }
      wheels.push({
        position: [side * 9.96, 13.85, mid],
        rotation: [0, (-side * Math.PI) / 2, 0],
      });
      put(
        torus,
        ivory,
        [side * 9.84, 13.85, mid],
        [1.35, 1.35, 1.35],
        [0, Math.PI / 2, 0],
      );
      box(gold, side * 9.87, 8.3, mid, 0.14, 8, 0.14);
    }
    put(oct, gold, [0, 20.72, z], [0.5, 0.87, 0.5]);
  }
  const rosettes = kit.instances(
    kit.track(new T.CircleGeometry(1.32, 36)),
    glass,
    wheels,
    true,
    false,
  );
  rosettes.name = "Aisle roses";
  kit.targets.push({ parts: [rosettes], kind: "pane" });
  const sun = light(0xffcc79, 0, 6, -13, 310, 24);
  const violet = light(0x743aff, -7, 4, 0, 160, 14);
  const red = light(0xf93337, 7, 5, -12, 175, 16);
  cathedralBell(s);
  let chant = true,
    lit = true;
  control(
    winch(kit),
    ["DRAW SUN BLINDS", "RAISE SUN BLINDS"],
    "ropeClank",
    (v) => (chant = !v),
  );
  const wax = mat(0xffdfae),
    fire = mat(0xffcb49);
  fire.emissive.setHex(0xff7c12);
  const candles = Array.from({ length: 48 }, (_, i) => ({
    position: [
      (i % 2 ? 1 : -1) * 8.68,
      0.78,
      -28 + Math.floor(i / 2) * 1.48,
    ] as [number, number, number],
  }));
  const lathe = (profile: number[][]) =>
    kit.track(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        16,
      ),
    );
  const stand = kit.instances(
    lathe([
      [0, -0.78],
      [0.19, -0.78],
      [0.19, -0.737],
      [0.122, -0.7],
      [0.09, -0.67],
      [0.13, -0.65],
      [0.07, -0.56],
      [0.041, -0.34],
      [0.043, 0.12],
      [0.08, 0.16],
      [0.056, 0.21],
      [0.056, 0.29],
      [0.16, 0.36],
      [0.16, 0.39],
      [0, 0.39],
    ]),
    gold,
    candles,
    true,
    false,
  );
  const thread = kit.instances(
    kit.track(
      new T.CylinderGeometry(0.004, 0.006, 0.035, 6).translate(0, 0.794, 0),
    ),
    mat(0x311a0f),
    candles,
    false,
    false,
  );
  const row = kit.instances(
    lathe([
      [0, 0.385],
      [0.094, 0.385],
      [0.09, 0.764],
      [0.084, 0.782],
      [0.064, 0.78],
      [0.04, 0.768],
      [0, 0.778],
    ]),
    wax,
    candles,
    true,
    false,
  );
  control(
    row,
    ["DOUSE VOTIVES", "LIGHT VOTIVES"],
    "chimeTinkle",
    (v) => (lit = !v),
  );
  stand.userData.rangeAction = row.userData.rangeAction;
  const flicker = { value: 0 };
  fire.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = flicker;
    shader.vertexShader =
      "uniform float seconds;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    float phase=seconds*7.+instanceMatrix[3].z*2.7+instanceMatrix[3].x;
    float height=max(0.,position.y-.793);
    transformed.y+=height*.135*sin(phase*1.63);
    transformed.x+=height*height*2.4*sin(phase);`,
      );
  };
  const flames = kit.instances(
    lathe([
      [0, 0.788],
      [0.019, 0.795],
      [0.026, 0.826],
      [0.02, 0.85],
      [0, 0.915],
    ]),
    fire,
    candles,
    false,
    false,
  );
  // Attach the flames to the same live slots as their supports.
  flames.userData.infrastructure = true;
  // Aim at the burning wick or at the votive. Both refer to the
  // same live instance and use the same swap-on-removal callback.
  const testFlame = flames.raycast.bind(flames);
  flames.raycast = (caster, hits) => {
    if (!flames.visible) return;
    const start = hits.length;
    testFlame(caster, hits);
    for (let i = start; i < hits.length; i++) hits[i].object = row;
  };
  kit.shootable.push(flames);
  beforeRemoval.set(row, (index) => {
    const matrix = new T.Matrix4();
    flames.getMatrixAt(flames.count - 1, matrix);
    flames.setMatrixAt(index, matrix);
    flames.count--;
    flames.instanceMatrix.needsUpdate = true;
  });
  kit.targets.push({ parts: [row, stand, thread], kind: "ceramic" });
  kit.updates.push((now) => {
    flames.visible = lit;
    flicker.value = now * 0.001;
    fire.emissiveIntensity = 3.1 + 0.36 * Math.sin(now * 0.013);
    const amount = (daylight.value +=
      ((chant ? 1 : 0.03) - daylight.value) * 0.057);
    sun.intensity = (roseIntact ? 310 : 68) * amount;

    glass.emissiveIntensity = 0.68 + 2.55 * amount;
    violet.intensity = lit ? 28 + (132 * flames.count) / candles.length : 28;
    red.intensity = lit ? 33 + (142 * flames.count) / candles.length : 33;
  });
}
