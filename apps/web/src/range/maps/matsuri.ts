import * as T from "three";
import { canvasTexture } from "../kit";
import { createWind } from "../wind";
import { createLife } from "../life";
import { createTrees } from "../trees";
import type { SetDress } from "./expedition";
import { distant, type HorizonLight, type Hardware } from "./horizons";

function valley(s: SetDress) {
  const { rand } = s;
  const sky = distant(
    s,
    new T.SphereGeometry(360, 56, 36),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
      fragmentShader: `varying vec3 v;void main(){
 vec3 n=normalize(v);
 float h=max(n.y,0.);
 vec3 col=mix(vec3(1.7,.74,.36),vec3(.62,.19,.28),smoothstep(.0,.41,h));
 col=mix(col,vec3(.075,.067,.25),smoothstep(.25,.85,h));
 float d=distance(n,normalize(vec3(-.44,.29,-1.)));
 col+=vec3(1.,.54,.21)*(.27/(.15+d*5.)+5.*(1.-smoothstep(.089,.093,d)));
 gl_FragColor=vec4(col,1.);}`,
    }),
    0,
    0,
    -10,
  );
  sky.renderOrder = -10;
  for (let layer = 0; layer < 4; layer++) {
    const r = 64 + layer * 42,
      g = new T.CylinderGeometry(r, r, 1, 224, 10, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)),
        f = layer * 4;
      const high =
        0.13 +
        layer * 0.046 +
        0.061 * Math.cos(8 * a + f) +
        0.04 * Math.sin(17 * a + f) +
        0.017 * Math.cos(43 * a) +
        0.014 * Math.sin(a * 84);
      const h = p.getY(i) + 0.5;
      const erode =
        1 +
        0.034 * Math.sin(a * 22 + h * 3 + f) +
        0.018 * Math.cos(a * 68 + h * 6);
      p.setXYZ(
        i,
        p.getX(i) * erode,
        h * (high * r + 35) - 35,
        p.getZ(i) * erode,
      );
    }
    g.computeVertexNormals();
    const m = new T.MeshStandardMaterial({
      color: [0x302336, 0x624065, 0x946074, 0xbd7f79][layer],
      emissive: [0x120c22, 0x28152c, 0x582e38, 0x7d4835][layer],
      side: T.BackSide,
      fog: false,
      flatShading: true,
    });
    distant(s, g, m, 0, -4, -10);
  }
  // The blossom sprays are opaque cutouts so overlapping branches sort by depth.
  const map = s.kit.track(
    canvasTexture(512, 512, (c) => {
      for (let i = 0; i < 1010; i++) {
        const theta = rand() * 6.28,
          r = rand() ** 0.52 * 225 * (0.78 + 0.21 * Math.cos(theta * 5));
        const x = 256 + Math.cos(theta) * r,
          y = 256 + Math.sin(theta) * r;
        const lum = 69 + rand() * 23 - (14 * y) / 512;
        c.fillStyle = "hsl(" + (335 + rand() * 18) + ",89%," + lum + "%)";
        const w = 3 + rand() * 10;
        for (let j = 0; j < 5; j++) {
          const a = j * 1.257 + theta;
          c.beginPath();
          c.ellipse(
            x + w * 0.6 * Math.cos(a),
            y + w * 0.6 * Math.sin(a),
            w * 0.67,
            w * 0.39,
            a,
            0,
            6.284,
          );
          c.fill();
        }
        c.fillStyle = "#ffd489";
        c.fillRect(x - 1, y - 1, 3, 3);
      }
    }),
  );
  const blossom = s.kit.track(
    new T.MeshStandardMaterial({
      map,
      side: T.DoubleSide,
      alphaTest: 0.47,
      roughness: 0.93,
      emissiveMap: map,
      emissive: 0x843d57,
    }),
  );
  const spray = new T.PlaneGeometry(1, 1, 4, 4);
  const corners = spray.attributes.position;
  for (let i=0;i<corners.count;i++){
    const u=corners.getX(i),v=corners.getY(i);
    corners.setZ(i,.19-.48*(u*u+v*v)+.025*Math.sin(i*9.81));
  }
  spray.computeVertexNormals();
  const bark = s.photo("weathered_brown_planks", 0x3e201b);
  const twig = new T.CylinderGeometry(0.42, 0.91, 1, 7);
  function branch(a: T.Vector3, b: T.Vector3, w: number) {
    const dir = b.clone().sub(a);
    const rot = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.clone().normalize(),
      ),
    );
    s.put(
      twig,
      bark,
      a.clone().lerp(b, 0.5).toArray(),
      [w, dir.length() + 0.085, w],
      [rot.x, rot.y, rot.z],
    );
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const z = 8 - i * 6.8 + rand() * 2,
        x = (11.65 + rand() * 1.8) * side;
      const fork = new T.Vector3(x - side * 0.95, 2.4 + rand() * 1.1, z);
      branch(new T.Vector3(x, -0.3, z), fork, 0.68);
      for (let b = 0; b < 6; b++) {
        const a = rand() * 6.28;
        const mid = fork
          .clone()
          .add(
            new T.Vector3(
              Math.cos(a) * 2.1 - side * 0.78,
              1.55 + rand() * 1.95,
              Math.sin(a) * 2.8,
            ),
          );
        branch(fork, mid, 0.28);
        for (let k = 0; k < 4; k++) {
          const angle = a + rand() * 2 - 1;
          const tip = mid
            .clone()
            .add(
              new T.Vector3(
                Math.cos(angle) * 1.8,
                rand() * 1.96 + 0.38,
                Math.sin(angle) * 1.86,
              ),
            );
          branch(mid, tip, 0.123);
          for (let j = 0; j < 3; j++) {
            const width = 2.36 + rand() * 1.37;
            s.put(
              spray,
              blossom,
              [
                tip.x + rand() - 0.5,
                tip.y + 0.3 * rand(),
                tip.z + rand() - 0.5,
              ],
              [width, width * 0.82, 1],
              [rand() * 2, angle + j * 1.04, rand() * 3],
            );
          }
        }
      }
    }
}

// Sweep a concave tiled hip roof. Shared corners curl up towards the ridge ends.
function eaves() {
  const g = new T.PlaneGeometry(1, 1, 24, 24),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2,
      z = p.getY(i) * 2;
    const d = Math.max(Math.abs(x), Math.abs(z));
    p.setXYZ(i, x, (1 - d) ** 2 * 0.68 + 0.21 * (x * z) ** 4, z);
  }
  g.computeVertexNormals();
  return g;
}
export function festival(
  s: SetDress,
  fill: HorizonLight,
  device: Hardware,
  options: import("../kit").RangeOptions,
) {
  const { kit, mat, put, box, rand } = s;
  valley(s);
  const red = mat(0xc13213, 0.37),
    gold = mat(0xffbf55, 0.3, 0.67),
    coal = mat(0x171421, 0.55, 0.24);
  const timber = s.photo("lacquered_cherry_wood", 0x903626),
    stone = s.photo("sandstone_cracks", 0x817573);
  const tile = s.photo("corrugated_iron_02", 0x25354b, 14);
  tile.side = T.DoubleSide;
  const bronze = mat(0x9a7046, 0.37, 0.65);
  const newBeam = new T.BoxGeometry(),
    roof = eaves(),
    shaft = new T.CylinderGeometry(0.96, 1, 1, 18);
  const cylinder = (
    m: T.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) => put(shaft, m, [x, y, z], [r, h, r]);
  const paper = kit.track(
    new T.MeshStandardMaterial({
      color: 0xff7833,
      emissive: 0xff4510,
      emissiveIntensity: 2.6,
      roughness: 0.87,
    }),
  );
  const silk = kit.track(
    new T.MeshStandardMaterial({
      color: 0xffdfa1,
      emissive: 0xffaf46,
      emissiveIntensity: 2,
    }),
  );
  const bulb = new T.SphereGeometry(1, 14, 10);
  const rib = new T.TorusGeometry(1, 0.023, 4, 16).rotateX(1.571);
  function lantern(x: number, y: number, z: number, r: number, warm: boolean) {
    put(bulb, warm ? paper : silk, [x, y, z], [r, r * 1.34, r]);
    for (const d of [-1, 1]) {
      cylinder(coal, x, y + d * r * 1.26, z, 0.47 * r, 0.23 * r);
      cylinder(gold, x, y + d * r * 1.11, z, 0.58 * r, 0.079 * r);
    }
    for (let i = -3; i <= 3; i++) {
      const rad = r * Math.sqrt(1 - (i * 0.22) ** 2);
      put(rib, bronze, [x, y + i * 0.295 * r, z], [rad, r, rad]);
    }
    cylinder(red, x, y - r * 1.75, z, r * 0.075, r * 0.83);
  }
  // Retaining walls, vermilion rails and spaced stone lantern plinths.
  for (const d of [-1, 1]) {
    box(stone, 10.36 * d, -1.27, -10, 0.7, 3.8, 42);
    for (const y of [0.72, 1.22]) box(red, 10.24 * d, y, -10, 0.18, 0.16, 42);
    for (let z = 10; z >= -31; z -= 2.5) {
      cylinder(coal, d * 10.24, 0.96, z, 0.145, 1.24);
      cylinder(gold, d * 10.24, 1.62, z, 0.17, 0.1);
    }
    for (const z of [1, -9, -18, -26]) {
      box(stone, d * 8.46, 0.22, z, 0.83, 0.44, 0.83);
      cylinder(stone, d * 8.46, 0.74, z, 0.22, 0.77);
      box(stone, d * 8.46, 1.18, z, 0.74, 0.17, 0.74);
      box(silk, d * 8.46, 1.54, z, 0.45, 0.58, 0.45);
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          box(coal, d * 8.46 + a * 0.24, 1.54, z + b * 0.24, 0.06, 0.65, 0.06);
      put(roof, coal, [d * 8.46, 1.82, z], [0.64, 0.72, 0.64]);
      cylinder(gold, d * 8.46, 2.34, z, 0.081, 0.21);
    }
  }
  for (const z of [8.8, -3.78, -15.8, -27.9]) {
    for (const d of [-1, 1]) {
      const x = 8.95 * d;
      cylinder(red, x, 4.27, z, 0.446, 8.48);
      cylinder(coal, x, 0.82, z, 0.51, 1.64);
      for (const y of [1.64, 6.86, 8.17]) cylinder(gold, x, y, z, 0.49, 0.115);
      box(coal, x, 8.38, z, 1.34, 0.33, 1.35);
    }
    box(red, 0, 6.67, z, 20.5, 0.44, 0.61);
    box(red, 0, 8.51, z, 21, 0.58, 1.06);
    box(coal, 0, 8.92, z, 21.4, 0.33, 1.37);
    for (const d of [-1, 1]) {
      put(
        newBeam,
        coal,
        [d * 11.35, 9.17, z],
        [2, 0.36, 1.37],
        [0, 0, d * 0.27],
      );
      put(
        newBeam,
        gold,
        [d * 11.28, 8.92, z],
        [2, 0.09, 1.38],
        [0, 0, d * 0.27],
      );
    }
    box(gold, 0, 7.54, z, 1.64, 1.95, 0.49);
    box(coal, 0, 7.54, z + 0.26, 1.49, 1.8, 0.12);
    for (let i = 0; i < 6; i++)
      put(
        newBeam,
        gold,
        [0, 7.54, z + 0.34],
        [0.035, 1.29, 0.05],
        [0, 0, i * 0.524],
      );
    for (let i = -7; i <= 7; i++) {
      const x = i * 1.055,
        y = 5.03 + 0.013 * i * i;
      cylinder(coal, x, (6.48 + y) / 2, z, 0.018, 6.48 - y);
      lantern(x, y, z, 0.29, i % 3 !== 0);
    }
  }
  for (const [x, z, k] of [
    [12, -49, 1.42],
    [-24, -27, 0.94],
    [26, 5, 0.79],
    [-24, 22, 0.95],
  ]) {
    box(stone, x, 1.6, z, 12 * k, 3.2, 12 * k);
    for (let i = 0; i < 5; i++) {
      const y = 3.2 + i * 3.1 * k,
        r = (6.3 - i * 0.64) * k;
      box(timber, x, y + 1.4 * k, z, 1.38 * r, 2.8 * k, 1.38 * r);
      for (const d of [-1, 1]) {
        box(silk, x, y + 1.25 * k, z + d * 0.7 * r, 1.16 * r, 1.29 * k, 0.083);
        box(silk, x + d * 0.7 * r, y + 1.25 * k, z, 0.083, 1.29 * k, 1.16 * r);
        for (let j = -5; j <= 5; j++) {
          box(
            red,
            x + j * 0.122 * r,
            y + 1.31 * k,
            z + d * 0.72 * r,
            0.13 * k,
            2.32 * k,
            0.14 * k,
          );
          box(
            red,
            x + d * 0.72 * r,
            y + 1.31 * k,
            z + j * 0.122 * r,
            0.14 * k,
            2.32 * k,
            0.13 * k,
          );
        }
      }
      put(roof, tile, [x, y + 2.42 * k, z], [r, 3.36 * k, r]);
      for (const d of [-1, 1])
        box(gold, x, y + 2.4 * k, z + d * r, r * 1.84, 0.086 * k, 0.1);
    }
    cylinder(gold, x, 3.2 + 18.19 * k, z, 0.079 * k, 5.5 * k);
    for (let j = 0; j < 10; j++)
      cylinder(
        bronze,
        x,
        3.2 + (17.95 + j * 0.23) * k,
        z,
        k * (0.61 - j * 0.046),
        0.094 * k,
      );
  }
  const wind = createWind({ heading: 1.3, strength: 0.26, gustiness: 0.48 });
  kit.updates.push(wind.update);
  const trees = createTrees(kit, { seed: 306, wind, sun: new T.Vector3(-.58,.56,-.88).normalize() });
  trees.place(
    "spruce",
    Array.from({ length: 44 }, (_, i) => ({
      at: [(i % 2 ? -1 : 1) * (16 + rand() * 19), -2, 14 - rand() * 64],
      scale: 0.68 + rand() * 1.04,
      variant: i % 2,
      detail: "far" as const,
    })),
    { hit: false },
  );
  const life = createLife(kit, options, { wind, seed: 173 });
  life.soaring("swift", {
    centre: [0, 0, -13],
    radius: 19,
    height: 11,
    count: 7,
  });
  life.insects(
    [
      [-7, 1, 2],
      [7, 1, -7],
      [-7, 1, -16],
    ],
    { kind: "fireflies", count: 11, radius: 2.8, color: 0xffbf54 },
  );
  const points = new Float32Array(400 * 3);
  for (let i = 0; i < points.length; i += 3) {
    points[i] = rand() * 20 - 10;
    points[i + 1] = rand() * 9;
    points[i + 2] = rand() * 42 - 31;
  }
  const g = kit.track(new T.BufferGeometry());
  g.setAttribute("position", new T.BufferAttribute(points, 3));
  const petals = new T.Points(
    g,
    kit.track(
      new T.ShaderMaterial({
        uniforms: { t: { value: 0 }, gust: { value: 0 } },
        vertexShader: `uniform float t,gust; varying float phase;
 void main(){phase=position.z*7.+t*2.; vec3 p=position;p.y=mod(p.y-t*.48,9.);
 p.x+=sin(phase*.4)*.88+gust*2.7;
 p.z+=cos(t*.5+position.y);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 gl_PointSize=clamp(35./gl_Position.w,1.,15.);}`,
        fragmentShader: `varying float phase;void main(){vec2 p=gl_PointCoord-.5;
 float d=length(vec2(p.x,p.y*(1.4+sin(phase)*.6)+p.x*.54));
 if(d>.45)discard;gl_FragColor=vec4(1.,.39+.22*sin(phase),.44,1.);}`,
      }),
    ),
  );
  kit.scene.add(petals);
  let lit = true,
    gust = false,
    ring = -100,
    last = 0;
  const lamps = [
    fill(0xff631e, 5, 4, -3.8, 38, 10),
    fill(0xff882f, -5, 4, -3.8, 42, 10),
    fill(0xff8234, 0, 4, -15.8, 68, 13),
  ];
  const bell = distant(
    s,
    new T.LatheGeometry(
      [
        [0.64, 0],
        [0.64, 0.09],
        [0.57, 0.14],
        [0.52, 0.68],
        [0.46, 0.87],
        [0.31, 0.96],
        [0, 1],
      ].map(([x, y]) => new T.Vector2(x, y)),
      28,
    ),
    bronze,
    -7.95,
    2.01,
    4.3,
  );
  for (const x of [-8.84, -7.06]) box(timber, x, 1.7, 4.3, 0.17, 3.4, 0.22);
  box(coal, -7.95, 3.36, 4.3, 2.23, 0.21, 0.42);
  cylinder(gold, -7.95, 3.1, 4.3, 0.08, 0.42);
  s.control(bell, ["RING TEMPLE BELL", "RING TEMPLE BELL"], "bellToll", () => {
    ring = last;
    life.startle(bell.position, 1);
  });
  device(
    "LANTERNS",
    1,
    5.2,
    "relayClack",
    ["DIM LANTERNS", "LIGHT LANTERNS"],
    (on) => (lit = !on),
  );
  device(
    "BLOSSOM",
    -1,
    -1.5,
    "leafRustle",
    ["RELEASE PETALS", "CALM THE WIND"],
    (on) => (gust = on),
  );
  kit.updates.push((now) => {
    const t = now * 0.001,
      dt = Math.min(0.09, t - last);
    last = t;
    const u = petals.material.uniforms;
    u.t.value += dt * (gust ? 3.5 : 1);
    u.gust.value = T.MathUtils.damp(u.gust.value, +gust, 2, dt);
    bell.rotation.z =
      0.12 * Math.sin(9 * (t - ring)) * Math.exp(-1.6 * (t - ring));
    paper.emissiveIntensity = T.MathUtils.damp(
      paper.emissiveIntensity,
      lit ? 2.65 : 0.07,
      4,
      dt,
    );
    silk.emissiveIntensity = paper.emissiveIntensity * 0.75;
    for (const l of lamps) l.intensity = paper.emissiveIntensity * 17;
  });
  return {
    startle: life.startle,
    struck: (obj: T.Object3D, at: T.Vector3) => life.struck(obj, at),
  };
}
