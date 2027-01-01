import { createTrees } from "../trees";
import { createWind } from "../wind";
import * as section from "../sections";
import { exterior } from "./exteriors";
import { cathedralSky } from "./cathedralSky";
import { masonry } from "../masonry";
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
  cathedralSky(s);
  const grove = createTrees(kit, {
    seed: 277, wind: createWind({heading: 1.4, strength: .22, gustiness: .5}),
    sun: new T.Vector3(-.2,.43,.98).normalize(),
  });
  kit.track(grove);
  for (const kind of ["plane","spruce","cypress"] as const) {
    const row = kind==="plane" ? 0 : kind==="spruce" ? 1 : 2;
    grove.place(kind, Array.from({length: 21}, (_,i) => ({
      at: i<13 ? [(i-6)*4.7+row, 0, 17+row*3+Math.sin(i*8)] as T.Vector3Tuple
        : [-17-row*3,0,(i-13)*6-34+row] as T.Vector3Tuple,
      scale: 1.25+.46*Math.cos(i*13.9+row)+row*.28, yaw: i*2.39,
    })), {detail:"mid", shadow:false, hit:false});
  }
  // Keep the outside in daylight even though the nave is in deep shade.
  // Recover the face normal after projection so slate ribs and snow gullies
  // catch raking light without a second shadow pass or a normal buffer.
  const town = kit.track(new T.MeshBasicMaterial({map:stone.map,fog:false}));
  town.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 vistaPosition;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvistaPosition=(modelMatrix*vec4(position,1.)).xyz;"
    );
    shader.fragmentShader = "varying vec3 vistaPosition;\n" + shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      vec3 stoneGrain = texture2D(map,vMapUv).rgb;
      vec3 facet = normalize(cross(dFdx(vistaPosition),dFdy(vistaPosition)));
      float hills = smoothstep(18.,24.,vistaPosition.z);
      float sun = max(dot(facet,normalize(vec3(-.84,.48,.32-hills*.6))),0.);
      diffuseColor.rgb *= (.68 + stoneGrain * 1.15) *
        (vec3(.69,.75,.93) + vec3(1.7,1.14,.69)*sun);
      `
    ).replace("#include <color_fragment>",`
      #include <color_fragment>
      float air = smoothstep(14.,84.,distance(cameraPosition,vistaPosition));
      diffuseColor.rgb += mix(vec3(.09,.15,.23),vec3(.37,.19,.26),hills)*air;
    `);
  };
  exterior(kit,loader.manager,"cathedral-vista",undefined,{CathedralVista:town});
  const frontWall = masonry("rose", 3),
    sideWall = masonry("aisle", 3);
  let roseIntact = true;
  for (const z of [-31, 10.48]) {
    const d = z < 0 ? 1 : -1;
    put(frontWall, shadow, [0, -0.1, z]);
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
      put(
        sideWall,
        shadow,
        [side * 10.24, 0, mid],
        [1, 1, 1],
        [0, Math.PI / 2, 0],
      );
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
      section.lathe(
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
