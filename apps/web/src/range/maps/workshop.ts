import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { canvasTexture, projectUv, type RangeEnvironment, type RangeOptions } from "../kit";
import { timber, paintedSteel, pbrMaterial, disposePbr } from "../pbr";
import { touchControls } from "../touch";
import { reflector } from "../practical";
import type { RangeSound } from "../sound";
import type { CueName } from "../cues";
import type { RangeMapId } from "../mapList";

type Machine = "flywheel" | "fan" | "orrery" | "projector" | "radar" | "turntable";
type Finish = "leaf" | "wood" | "paint" | "metal" | "matte" | "lamp";
type Point = [number, number, number];
type Design = [Machine, number, number, string];
const designs: Record<RangeMapId, Design> = {
  foundry: ["flywheel", 0x9a3e21, 0xffbc73, "CASTING SHOP"],
  courtyard: ["orrery", 0x1a665f, 0xffd489, "MERIDIAN"],
  reactor: ["fan", 0x16627a, 0x88faff, "INTAKE  03"],
  piazza: ["turntable", 0x29544b, 0xffca82, "CAFFÈ  ROMA"],
  rooftop: ["radar", 0x482949, 0xff91b7, "UPLINK  05"],
  metro: ["fan", 0x206559, 0xafffec, "PLATFORM  B"],
  docks: ["radar", 0xbf5c26, 0xffb564, "PORT  RADIO"],
  hangar: ["fan", 0x375369, 0xffdaae, "AIR  SERVICE"],
  bazaar: ["orrery", 0x8d362c, 0xffb458, "CELESTIAL"],
  outpost: ["radar", 0x97392d, 0xffc583, "BASE  CAMP"],
  yard: ["flywheel", 0xb6611f, 0xff9539, "SWITCH  11"],
  vault: ["orrery", 0x183f39, 0xffdd94, "RESERVE"],
  canal: ["turntable", 0x215369, 0xffc889, "RADIO  13"],
  ruin: ["orrery", 0x415748, 0xfac26d, "EXPEDITION"],
  glasshouse: ["fan", 0x28654a, 0xffdda7, "NURSERY"],
  dam: ["flywheel", 0x246079, 0x9cdbff, "PUMP  HOUSE"],
  cinema: ["projector", 0x89302a, 0xffbc63, "PROJECTION"],
  atoll:["radar",0x157c87,0xffdb9c,"REEF  WATCH"],
  hospital:["fan",0xbfcfcc,0xff4141,"ISOLATION"],
  jungle:["flywheel",0x596331,0xffb550,"TRẠM  21"],
  matsuri:["turntable",0x931c12,0xffc377,"FESTIVAL"],
  eclipse:["orrery",0x153950,0x6feaff,"KEPLER"],
  cathedral:["orrery",0x422f32,0xffb652,"CELESTIAL"],
  office: ["turntable", 0x192f44, 0xffb487, "AFTER  HOURS"],
};
const PI = Math.PI,
  turn = PI * 2;
const brass = 0xd49b53,
  chrome = 0xc4caca,
  iron = 0x323838,
  ebony = 0x171b1e,
  porcelain = 0xf5ebca;
const vec = (p: Point) => new T.Vector3(...p);

// One batch per finish and per moving pivot. Keep plate edges, screws,
// wire guards and flexible conduits without drawing every piece separately.
class Assembly {
  root = new T.Group();
  batches = new Map<Finish, T.BufferGeometry[]>();
  constructor(parent: T.Object3D, at: Point = [0, 0, 0]) {
    parent.add(this.root);
    this.root.position.set(...at);
  }
  add(f: Finish, color: number, geometry: T.BufferGeometry, at: Point = [0, 0, 0], rotation: Point = [0, 0, 0]) {
    geometry
      .rotateX(rotation[0])
      .rotateY(rotation[1])
      .rotateZ(rotation[2])
      .translate(...at);
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    if (geo !== geometry) geometry.dispose();
    if (f === "paint" || f === "wood") projectUv(geo, f === "paint" ? 0.78 : 1.55);
    if (f === "wood") {
      // Run the grain along the longest edge of each piece of stock.
      geo.computeBoundingBox();
      const size = geo.boundingBox!.getSize(new T.Vector3()),
        uv = geo.attributes.uv;
      if (size.x > size.y) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
    }
    if (!geo.hasAttribute("color")) {
      const colors = new Float32Array(geo.attributes.position.count * 3),
        c = new T.Color(color);
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    }
    if (!this.batches.has(f)) this.batches.set(f, []);
    this.batches.get(f)!.push(geo);
  }
  box(f: Finish, c: number, p: Point, d: Point, r = 0, rotation?: Point) {
    this.add(f, c, r ? new RoundedBoxGeometry(...d, 1, r) : new T.BoxGeometry(...d), p, rotation);
  }
  rod(f: Finish, c: number, a: Point, b: Point, r: number, n = 12, top = r) {
    const from = vec(a),
      to = vec(b),
      axis = to.clone().sub(from);
    const g = new T.CylinderGeometry(top, r, axis.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()));
    this.add(f, c, g, from.lerp(to, 0.5).toArray());
  }
  ring(c: number, p: Point, r: number, w: number, rot: Point = [0, 0, 0], f: Finish = "metal") {
    this.add(f, c, new T.TorusGeometry(r, w, 6, 36), p, rot);
  }
  hose(c: number, points: Point[], w: number, f: Finish = "matte") {
    this.add(f, c, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vec)), 24, w, 7, false));
  }
  ball(c: number, p: Point, r: number, f: Finish = "metal") {
    this.add(f, c, new T.SphereGeometry(r, 20, 12), p);
  }
  finish(materials: Record<Finish, T.Material>, range: RangeEnvironment) {
    for (const [f, list] of this.batches) {
      const mesh = new T.Mesh(mergeGeometries(list), materials[f]);
      mesh.name = this.root.name + " · " + f;
      mesh.userData.followMarks = true;
      if (f === "leaf") mesh.userData.walkThrough = true;
      mesh.castShadow = f !== "lamp";
      mesh.receiveShadow = true;
      this.root.add(mesh);
      range.shootable.push(mesh);
      list.forEach((g) => g.dispose());
    }
    this.batches.clear();
  }
}

export type RoomAction = { label: () => string; use: () => void; adjust?: (step: number) => void };
export type Workshop = {
  listen: (eye: T.Camera, active: boolean) => void;
  lowLight: () => boolean;
  focus: (ray: T.Raycaster) => RoomAction | null;
};

// Both controls are physical parts of the scene. The generous envelopes let
// a touch player aim between spokes, or through the gaps in a lamp guard.
export function pickControl(ray: T.Ray, controls: { box: T.Box3; action: RoomAction }[], reach = 3.25) {
  const point = new T.Vector3();
  let best: RoomAction | null = null;
  for (const { box, action } of controls) {
    if (!ray.intersectBox(box, point)) continue;
    const distance = point.distanceTo(ray.origin);
    if (distance <= reach) {
      reach = distance;
      best = action;
    }
  }
  return best;
}

export function workshop(
  id: RangeMapId,
  range: RangeEnvironment,
  options: RangeOptions,
  sound?: RangeSound,
  drill?: RoomAction,
): Workshop {
  const { scene, quality, cue, renderer } = options;
  const [kind, enamel, lightColor, title] = designs[id];
  const high = quality === "HIGH",
    classic = kind === "orrery" || kind === "turntable" || kind === "projector";
  const tint = new T.Color(enamel);
  const wood = timber(4, [0.065, 0.032, 0.016], [0.313, 0.156, 0.061], 0, 81, high ? 512 : 256);
  const coat = paintedSteel(4, [tint.r, tint.g, tint.b], 91, 0.23, 256);
  const lamp = new T.MeshStandardMaterial({
    vertexColors: true,
    emissive: lightColor,
    emissiveIntensity: 3.1,
    roughness: 0.27,
  });
  const materials = {
    leaf: new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.58 }),
    wood: pbrMaterial(wood, { vertexColors: true, metalness: 0 }),
    paint: pbrMaterial(coat, { vertexColors: true }),
    metal: new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.83, roughness: 0.268, envMapIntensity: 1.33 }),
    matte: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64 }),
    lamp,
  };
  materials.wood.userData.impact = "wood";
  const builds: Assembly[] = [];
  function make(name: string, parent: T.Object3D, at?: Point) {
    const a = new Assembly(parent, at);
    a.root.name = name;
    builds.push(a);
    return a;
  }
  const stand = make(title, scene, [-3.29, 0, 3.05]);
  stand.root.rotation.y = 0.48;
  const machine = make(kind, stand.root, [0.265, 0.93, 0]);
  const arm = make("Task light", stand.root, [-0.67, 0.93, -0.19]);
  const trim = classic ? brass : chrome;
  const white = 0xffffff;
  // Cabinet, hardwood butcher block, inset pulls, runners and a loaded shelf.
  for (const x of [-0.76, 0.76])
    for (const z of [-0.325, 0.325]) {
      stand.box(classic ? "wood" : "paint", white, [x, 0.459, z], [0.075, 0.84, 0.075], 0.009);
      stand.rod("metal", iron, [x, 0.005, z], [x, 0.066, z], 0.05);
      stand.rod("metal", trim, [x, 0.06, z], [x, 0.091, z], 0.041);
      stand.box("metal", trim, [x, 0.739, z], [0.08, 0.04, 0.081], 0.005);
    }
  for (const y of [0.18, 0.87]) stand.box("wood", white, [0, y, 0], [1.68, 0.076, 0.811], 0.014);
  stand.box("metal", iron, [0, 0.918, 0], [1.69, 0.022, 0.82], 0.009);
  for (const x of [-0.38, 0.38]) {
    stand.box("paint", white, [x, 0.708, 0], [0.73, 0.227, 0.68], 0.014);
    stand.box(classic ? "wood" : "paint", white, [x, 0.71, 0.355], [0.702, 0.186, 0.038], 0.01);
    for (const dx of [-0.111, 0.111]) stand.rod("metal", trim, [x + dx, 0.71, 0.373], [x + dx, 0.71, 0.42], 0.014);
    stand.rod("metal", trim, [x - 0.123, 0.71, 0.42], [x + 0.123, 0.71, 0.42], 0.014);
    for (const dx of [-0.31, 0.31]) stand.rod("metal", trim, [x + dx, 0.71, 0.375], [x + dx, 0.71, 0.381], 0.011, 6);
  }
  for (let i = 0; i < 8; i++) {
    const x = -0.66 + i * 0.088,
      h = 0.22 + 0.035 * (i % 4);
    if (classic) {
      stand.box(
        "matte",
        [0x783c28, 0x314341, 0x342e2a, 0x565e4a][i % 4],
        [x, 0.22 + h / 2, 0.055],
        [0.081, h, 0.44],
        0.008,
      );
      for (const y of [0.25, 0.25 + h * 0.58]) stand.box("metal", brass, [x, y, 0.276], [0.073, 0.008, 0.003]);
    } else if (i % 2 === 0) {
      stand.rod("paint", white, [x, 0.22, 0.11], [x, 0.22 + h, 0.11], 0.083, 18);
      for (const y of [0.23, 0.21 + h]) stand.rod("metal", chrome, [x, y, 0.11], [x, y + 0.012, 0.11], 0.088, 18);
      stand.rod("matte", ebony, [x, 0.22 + h, 0.11], [x, 0.255 + h, 0.11], 0.042);
    }
  }
  stand.box("wood", white, [0.421, 0.337, 0], [0.58, 0.22, 0.52], 0.01);
  for (const x of [0.21, 0.625]) stand.box("metal", iron, [x, 0.337, 0], [0.031, 0.235, 0.532], 0.005);
  stand.box("metal", trim, [0.42, 0.34, 0.266], [0.133, 0.064, 0.013], 0.006);
  const plate = canvasTexture(768, 128, (c) => {
    c.fillStyle = "#202721";
    c.fillRect(0, 0, 768, 128);
    c.strokeStyle = "#dcc398";
    c.lineWidth = 4;
    c.strokeRect(7, 7, 754, 114);
    c.textAlign = "center";
    c.fillStyle = "#f1dfbf";
    c.font = "bold 60px monospace";
    c.fillText(title, 384, 84);
    for (const x of [30, 738]) {
      c.beginPath();
      c.arc(x, 64, 7, 0, turn);
      c.fill();
    }
  });
  const sign = new T.Mesh(
    new T.PlaneGeometry(0.53, 0.088),
    new T.MeshStandardMaterial({ map: plate, roughness: 0.41, metalness: 0.38 }),
  );
  sign.position.set(0, 0.866, 0.416);
  stand.root.add(sign);

  // Articulated drafting light. Three pivots, paired steel links, coiled
  // return springs, an actual rolled shade and a recessed opal diffuser.
  arm.rod("metal", iron, [0, 0, 0], [0, 0.05, 0], 0.156, 28, 0.125);
  arm.rod("paint", white, [0, 0.05, 0], [0, 0.18, 0], 0.047);
  const joints: Point[] = [
    [0, 0.16, 0],
    [-0.17, 0.71, 0],
    [0.012, 1.18, 0],
  ];
  for (let i = 0; i < 3; i++) {
    const [x, y] = joints[i];
    arm.rod("metal", iron, [x, y, -0.066], [x, y, 0.066], 0.061, 20);
    arm.rod("metal", trim, [x, y, 0.066], [x, y, 0.087], 0.032, 8);
    if (i === 2) break;
    const [u, v] = joints[i + 1];
    for (const z of [-0.044, 0.044]) arm.rod("paint", white, [x, y, z], [u, v, z], 0.021, 10);
    if (high) {
      const points = [];
      for (let j = 0; j <= 96; j++) {
        const t = 0.15 + j / 145;
        points.push(
          new T.Vector3(
            x + (u - x) * t + 0.012 * Math.sin(j),
            y + (v - y) * t + 0.01 * Math.cos(j),
            0.073 + 0.01 * Math.cos(j),
          ),
        );
      }
      arm.add("metal", trim, new T.TubeGeometry(new T.CatmullRomCurve3(points), 96, 0.003, 4));
    }
  }
  arm.hose(
    ebony,
    [
      [0.012, 1.19, 0],
      [-0.14, 1.11, -0.05],
      [-0.22, 0.72, -0.06],
      [-0.12, 0.06, -0.07],
      [-0.08, -0.03, -0.25],
      [0.5, -0.74, -0.25],
    ],
    0.009,
  );
  const shade = make("Reflector", arm.root, [0.012, 1.18, 0]);
  shade.root.rotation.z = 0.42;
  shade.rod("metal", iron, [0, -0.074, 0], [0, 0.027, 0], 0.058, 20);
  const profile = [
    [0.047, -0.045],
    [0.075, -0.075],
    [0.088, -0.142],
    [0.18, -0.226],
    [0.187, -0.247],
    [0.179, -0.25],
    [0.165, -0.23],
    [0.075, -0.153],
    [0.06, -0.087],
    [0.04, -0.06],
  ];
  shade.add(
    "paint",
    white,
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      36,
    ),
  );
  shade.ring(trim, [0, -0.246, 0], 0.182, 0.007, [PI / 2, 0, 0]);
  shade.rod("lamp", porcelain, [0, -0.236, 0], [0, -0.204, 0], 0.167, 32, 0.14);
  const spot = reflector(lightColor, 6.8, 4.6, 0.98, high);
  spot.name = "Bench reflector";
  spot.position.set(0, -0.265, 0);
  spot.target.position.set(0.29, -1.15, 0.22);
  shade.root.add(spot, spot.target);
  const motor = buildMechanism(kind, machine, make, high);
  // Rimmed stoneware, hand tools and loose fasteners give a familiar scale.
  stand.add(
    "matte",
    classic ? porcelain : 0x427177,
    new T.LatheGeometry(
      [
        [0, 0],
        [0.064, 0],
        [0.077, 0.149],
        [0.077, 0.161],
        [0.07, 0.161],
        [0.063, 0.028],
        [0, 0.028],
      ].map(([r, y]) => new T.Vector2(r, y)),
      24,
    ),
    [-0.528, 0.93, 0.188],
  );
  stand.ring(classic ? porcelain : 0x427177, [-0.61, 1.012, 0.188], 0.045, 0.011, [0, 0, 0], "matte");
  stand.rod("matte", 0x251408, [-0.528, 1.042, 0.188], [-0.528, 1.05, 0.188], 0.068, 24);
  for (let i = 0; i < 3; i++) {
    const x = -0.39 + i * 0.067;
    stand.rod("matte", classic ? 0x9c5328 : 0xb3421f, [x, 0.945, 0.32], [x + 0.036, 0.945, 0.23], 0.014);
    stand.rod("metal", trim, [x + 0.036, 0.945, 0.23], [x + 0.079, 0.945, 0.12], 0.005);
    stand.ring(trim, [0.61 + i * 0.05, 0.939, 0.26 + 0.035 * (i % 2)], 0.016, 0.005, [PI / 2, 0, 0]);
  }
  // The range breaker is on the cabinet fascia, below the two independent controls.
  let night = false;
  stand.box("matte", ebony, [0, 0.573, 0.43], [0.34, 0.21, 0.083], 0.014);
  stand.box("metal", trim, [0, 0.573, 0.476], [0.129, 0.18, 0.018], 0.007);
  for (const x of [-0.119, 0.119])
    for (const y of [0.499, 0.647]) stand.rod("metal", chrome, [x, y, 0.457], [x, y, 0.48], 0.012, 8);
  const breaker = make("Range breaker", stand.root, [0, 0.573, 0.502]);
  breaker.box("matte", iron, [0, 0, 0], [0.107, 0.153, 0.053], 0.011);
  breaker.box("lamp", 0xffffe8, [0, 0.043, 0.027], [0.062, 0.013, 0.004]);
  breaker.root.rotation.x = 0.33;
  if (drill) {
    // Orange target symbol and a recessed pushbutton on the right drawer.
    stand.box("matte", ebony, [0.43, 0.699, 0.459], [0.319, 0.198, 0.039], 0.011);
    stand.rod("metal", trim, [0.43, 0.7, 0.473], [0.43, 0.7, 0.49], 0.078, 24);
    stand.rod("matte", 0xff5d13, [0.43, 0.7, 0.488], [0.43, 0.7, 0.521], 0.064, 24);
    stand.ring(ebony, [0.43, 0.7, 0.524], 0.039, 0.009, [0, 0, 0], "matte");
  }
  const side = buildSide(id, make, options, range);
  const sideInverse = side.inverse;
  if (side.vent) materials.leaf.dispose();
  for (const build of builds) build.finish(materials, range);
  stand.root.updateMatrixWorld(true);
  let on = true,
    power = 1,
    moving = false,
    velocity = 0,
    last = 0;
  let nextShadow = 0,
    refreshSun = false;

  let playback: ReturnType<typeof spatialLoop> | undefined;
  const source = stand.root.localToWorld(new T.Vector3(0.2, 1.22, 0));
  const controls = [
    {
      box: new T.Box3(new T.Vector3(-0.74, 0.13, -0.39), new T.Vector3(0.74, 0.92, 0.46)),
      action: {
        label: () =>
          night
            ? "RESTORE RANGE LIGHTS"
            : touchControls()
              ? "LOW-LIGHT PRACTICE"
              : "LOW-LIGHT PRACTICE  ·  L  FLASHLIGHT",
        use: () => {
          night = !night;
          breaker.root.rotation.x = night ? -0.33 : 0.33;
          cue?.("relayClack", source);
          cue?.(night ? "tubeFlicker" : "actuator", source, { gain: 0.63 });
        },
      },
    },
    {
      box: new T.Box3(new T.Vector3(-0.92, 0.93, -0.41), new T.Vector3(-0.29, 2.21, 0.16)),
      action: {
        label: () => (on ? "SWITCH LAMP OFF" : "SWITCH LAMP ON"),
        use: () => {
          on = !on;
          cue?.("relayClack", source);
        },
      },
    },
    {
      box: new T.Box3(new T.Vector3(-0.275, 0.93, -0.36), new T.Vector3(0.79, motor.top, 0.36)),
      action: {
        label: () => motor.labels[moving ? 1 : 0],
        use: () => {
          moving = !moving;
          cue?.(moving ? motor.sound : "relayClack", source);
          if (moving && sound && !playback) {
            try {
              playback = kind === "turntable" ? record(sound, source) : machinery(sound, source, kind);
            } catch {
              /* The controls still work without Web Audio. */
            }
          } else if (!moving && kind === "turntable") {
            playback?.stop();
            playback = undefined;
          }
        },
      },
    },
  ];
  if (drill)
    controls.push({
      box: new T.Box3(new T.Vector3(0.232, 0.529, 0.368), new T.Vector3(0.677, 0.865, 0.562)),
      action: drill,
    });
  for (const root of [stand.root, machine.root, arm.root]) root.userData.fracture = true;
  // The cabinet supports both mechanisms and the challenge switch. Hits on
  // its drawers cannot remove the whole worktop or lock the player out.
  stand.root.userData.fixed = true;
  arm.root.userData.hazard = machine.root.userData.hazard = "electric";
  arm.root.userData.strength = 38;
  arm.root.userData.onBreak = () => {
    on = false;
    shade.root.rotation.z = -0.22;
    refreshSun = true;
  };
  machine.root.userData.onBreak = () => {
    moving = false;
    velocity = 0;
    motor.output?.(0);
    playback?.stop();
    playback = undefined;
    refreshSun = true;
    // Leave the pedestal bolted down. The moving assembly jams on its
    // own pivot rather than taking the cabinet or neighbouring lamp with it.
    const jam: Record<Machine, [string, "x" | "y" | "z", number]> = {
      flywheel: ["Flywheel", "y", .14],
      fan: ["Wire guard", "x", .31],
      radar: ["Parabolic dish", "x", .67],
      turntable: ["Tone arm", "y", -.58],
      orrery: ["Ecliptic", "z", -.44],
      projector: ["Film reel", "y", .21],
    };
    const [part, axis, amount] = jam[kind];
    const damaged = machine.root.getObjectByName(part);
    if (damaged) damaged.rotation[axis] += amount;
  };
  const inverse = stand.root.matrixWorld.clone().invert(),
    local = new T.Ray();
  const previous = range.update;
  range.update = (now) => {
    previous(now);
    const dt = last ? Math.min(0.075, Math.max(0, (now - last) / 1000)) : 0;
    last = now;
    side.vent?.tick(dt);
    power = T.MathUtils.damp(power, on ? 1 : 0, 19, dt);
    spot.intensity = power * 6.8;
    lamp.emissiveIntensity = power * 3.1;
    velocity = T.MathUtils.damp(velocity, moving ? 1 : 0, moving ? 3.4 : 2.2, dt);
    motor.output?.(velocity);
    const running = velocity > 0.001;
    if (!moving && !running && playback) {
      playback.stop();
      playback = undefined;
    }
    if (running) {
      motor.advance(dt * velocity);
      refreshSun = true;
      // The room sun normally bakes just once. Refresh only the close
      // reflector while the machine turns and once more as it stops.
      if (high && now > nextShadow && power > 0.01) {
        spot.shadow.needsUpdate = true;
        renderer.shadowMap.needsUpdate = true;
        nextShadow = now + 100;
      }
    } else if (refreshSun) {
      spot.shadow.needsUpdate = true;
      range.sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      refreshSun = false;
    }
  };
  const dispose = range.dispose;
  range.dispose = () => {
    playback?.stop();
    spot.shadow.dispose();
    plate.dispose();
    disposePbr(wood);
    disposePbr(coat);
    dispose();
  };
  const across = side.action ? [{ box: side.box, action: side.action }] : [];
  return {
    lowLight: () => night,
    listen(eye, active) {
      playback?.listen(eye, active, kind === "turntable" ? 1 : velocity);
    },
    focus(ray) {
      local.copy(ray.ray).applyMatrix4(inverse);
      const action = stand.root.userData.broken ? null : pickControl(local, controls);
      if (action === controls[1].action && arm.root.userData.failed) return null;
      if (action === controls[2].action && machine.root.userData.failed) return null;
      if (action) return action;
      local.copy(ray.ray).applyMatrix4(sideInverse);
      return side.root.userData.failed ? null : pickControl(local, across);
    },
  };
}

type Make = (name: string, parent: T.Object3D, at: Point) => Assembly;
type Motor = {
  top: number;
  labels: [string, string];
  sound: CueName;
  advance: (dt: number) => void;
  output?: (speed: number) => void;
};
function buildMechanism(kind: Machine, base: Assembly, make: Make, high: boolean): Motor {
  const c = 0xffffff,
    root = base.root;
  const foot = (w: number, d: number) => {
    base.box("metal", iron, [0, 0.037, 0], [w, 0.073, d], 0.021);
    base.box("paint", c, [0, 0.085, 0], [w - 0.044, 0.063, d - 0.04], 0.012);
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const u = x * (w / 2 - 0.06),
          v = z * (d / 2 - 0.055);
        base.rod("metal", chrome, [u, 0.11, v], [u, 0.13, v], 0.019, 6);
      }
  };
  if (kind === "flywheel") {
    foot(0.968, 0.51);
    base.box("paint", c, [-0.16, 0.283, 0], [0.174, 0.34, 0.17], 0.023);
    base.rod("metal", iron, [-0.16, 0.433, -0.165], [-0.16, 0.433, 0.237], 0.044, 24);
    const wheel = make("Flywheel", root, [-0.16, 0.433, 0.146]);
    for (const z of [-0.038, 0.038]) wheel.ring(chrome, [0, 0, z], 0.28, 0.018);
    wheel.ring(iron, [0, 0, 0], 0.272, 0.045);
    wheel.rod("metal", brass, [0, 0, -0.06], [0, 0, 0.065], 0.076, 20);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4,
        x = Math.cos(a),
        y = Math.sin(a);
      wheel.rod("paint", c, [x * 0.055, y * 0.055, 0], [x * 0.265, y * 0.265, 0], 0.024, 8, 0.014);
      wheel.rod("metal", chrome, [x * 0.055, y * 0.055, 0.064], [x * 0.055, y * 0.055, 0.076], 0.01, 6);
    }
    const link = make("Connecting rod", root, [0, 0, 0.232]);
    link.rod("metal", chrome, [0, 0, 0], [0.39, 0, 0], 0.017, 10, 0.011);
    link.rod("metal", brass, [0, 0, -0.069], [0, 0, 0.038], 0.038, 16);
    const piston = make("Piston", root, [0, 0.433, 0.232]);
    piston.rod("metal", brass, [0, 0, -0.025], [0, 0, 0.025], 0.035);
    piston.rod("metal", chrome, [0, 0, 0], [0.164, 0, 0], 0.017);
    base.box("paint", c, [0.362, 0.22, 0.174], [0.125, 0.25, 0.161], 0.02);
    base.rod("paint", c, [0.302, 0.433, 0.203], [0.521, 0.433, 0.203], 0.098, 24);
    for (let i = 0; i < 7; i++) {
      const x = 0.322 + i * 0.029;
      base.rod("metal", i % 3 ? iron : brass, [x, 0.433, 0.203], [x + 0.009, 0.433, 0.203], 0.112, 20);
    }
    base.rod("metal", iron, [0.274, 0.112, -0.094], [0.274, 0.64, -0.094], 0.123, 28);
    for (const y of [0.15, 0.51, 0.628])
      base.rod("metal", brass, [0.274, y, -0.094], [0.274, y + 0.026, -0.094], 0.132, 28);
    base.hose(
      brass,
      [
        [0.274, 0.64, -0.094],
        [0.274, 0.742, -0.094],
        [0.453, 0.742, -0.094],
        [0.465, 0.63, 0.183],
        [0.465, 0.51, 0.203],
      ],
      0.018,
      "metal",
    );
    base.rod("metal", brass, [0.274, 0.582, 0], [0.274, 0.582, 0.066], 0.091, 28);
    base.rod("matte", porcelain, [0.274, 0.582, 0.067], [0.274, 0.582, 0.07], 0.082, 28);
    for (let i = 0; i < 19; i++) {
      const a = (i - 9) * 0.22;
      base.rod(
        "matte",
        i > 15 ? 0x9c1913 : ebony,
        [0.274 + 0.062 * Math.sin(a), 0.582 + 0.062 * Math.cos(a), 0.072],
        [0.274 + 0.078 * Math.sin(a), 0.582 + 0.078 * Math.cos(a), 0.072],
        0.0025,
        5,
      );
    }
    const needle = make("Manometer", root, [0.274, 0.582, 0.074]);
    needle.rod("matte", 0x911b10, [0, 0, 0], [0, 0.067, 0], 0.006, 6, 0.001);
    let angle = 0;
    return {
      top: 1.72,
      sound: "generatorCough",
      labels: ["START PUMP", "STOP PUMP"],
      advance(dt) {
        angle = (angle + dt * 6.4) % turn;
        wheel.root.rotation.z = angle;
        const x = -0.16 + 0.099 * Math.cos(angle),
          y = 0.099 * Math.sin(angle);
        link.root.position.set(x, 0.433 + y, 0.232);
        link.root.rotation.z = -Math.asin(y / 0.39);
        piston.root.position.x = x + Math.sqrt(0.39 ** 2 - y ** 2);
        needle.root.rotation.z = 0.51 * Math.sin(angle - 0.3) - 0.47;
      },
    };
  }
  if (kind === "fan") {
    foot(0.489, 0.426);
    base.rod("paint", c, [0, 0.101, 0], [0, 0.562, 0], 0.082, 20, 0.054);
    base.rod("metal", chrome, [0, 0.215, 0], [0, 0.443, 0], 0.063, 20);
    const cage = make("Wire guard", root, [0, 0.57, 0]);
    cage.rod("paint", c, [0, 0, -0.24], [0, 0, 0.033], 0.132, 24);
    cage.ring(brass, [0, 0, -0.187], 0.131, 0.009);
    for (const z of [-0.04, 0.105]) cage.ring(iron, [0, 0, z], 0.4, 0.013);
    for (let i = 1; i <= 5; i++) cage.ring(chrome, [0, 0, 0.191 - i * 0.012], 0.066 * i, 0.004);
    for (let i = 0; i < (high ? 28 : 16); i++) {
      const a = (turn * i) / (high ? 28 : 16),
        x = Math.sin(a),
        y = Math.cos(a);
      cage.rod("metal", iron, [0, 0, 0.201], [x * 0.398, y * 0.398, 0.11], 0.0045, 6);
      cage.rod("metal", iron, [x * 0.398, y * 0.398, 0.11], [x * 0.398, y * 0.398, -0.042], 0.0045, 6);
      cage.rod("metal", iron, [0, 0, -0.096], [x * 0.398, y * 0.398, -0.042], 0.0045, 6);
    }
    cage.rod("metal", brass, [0, 0, 0.163], [0, 0, 0.21], 0.073, 24);
    cage.rod("paint", c, [0, 0, 0.21], [0, 0, 0.214], 0.055, 24);
    const rotor = make("Impeller", cage.root, [0, 0, 0.04]);
    for (let i = 0; i < 4; i++) {
      const blade = new T.Shape();
      blade.moveTo(0, 0.026);
      blade.bezierCurveTo(0.075, 0.106, 0.205, 0.251, 0.089, 0.336);
      blade.bezierCurveTo(-0.081, 0.429, -0.163, 0.298, -0.092, 0.186);
      blade.lineTo(-0.034, 0.035);
      blade.closePath();
      const g = new T.ExtrudeGeometry(blade, {
        depth: 0.006,
        bevelThickness: 0.003,
        bevelSize: 0.004,
        bevelSegments: 1,
        curveSegments: 9,
      });
      rotor.add("metal", brass, g.rotateY(0.31).rotateZ((i * PI) / 2));
    }
    let phase = 0;
    return {
      top: 1.92,
      sound: "relayClack",
      labels: ["START FAN", "STOP FAN"],
      advance(dt) {
        phase += dt;
        rotor.root.rotation.z = -phase * 11;
        cage.root.rotation.y = 0.56 * Math.sin(phase * 1.41);
      },
    };
  }
  if (kind === "orrery") {
    foot(0.59, 0.51);
    base.rod("wood", c, [0, 0.095, 0], [0, 0.183, 0], 0.219, 32, 0.186);
    base.rod("metal", brass, [0, 0.18, 0], [0, 0.562, 0], 0.043, 20, 0.018);
    for (const y of [0.138, 0.179]) base.ring(brass, [0, y, 0], 0.199, 0.012, [PI / 2, 0, 0]);
    const axis = make("Ecliptic", root, [0, 0.56, 0]);
    axis.root.rotation.z = -0.31;
    axis.ring(brass, [0, 0, 0], 0.421, 0.016);
    axis.ring(brass, [0, 0, 0], 0.404, 0.008, [0, PI / 2, 0]);
    for (let i = 0; i < 60; i++) {
      const a = (turn * i) / 60,
        x = Math.cos(a),
        y = Math.sin(a);
      axis.rod(
        "metal",
        i % 5 ? brass : porcelain,
        [x * 0.418, y * 0.418, 0],
        [x * (i % 5 ? 0.4 : 0.378), y * (i % 5 ? 0.4 : 0.378), 0],
        0.0035,
        5,
      );
    }
    axis.ball(0xfcd373, [0, 0, 0], 0.091);
    const orbits = [0.155, 0.236, 0.307, 0.36].map((r, i) => {
      const orbit = make("Orbit", axis.root, [0, 0, 0]);
      orbit.root.rotation.order = "ZXY";
      orbit.root.rotation.x = 0.24 * i - 0.39;
      orbit.root.rotation.y = i * 1.54;
      orbit.ring(brass, [0, 0, 0], r, 0.005, [PI / 2, 0, 0]);
      orbit.rod("metal", brass, [0, 0, 0], [r, 0, 0], 0.006);
      orbit.ball([0xcf7454, 0x459fa7, 0xcc8957, 0x64826d][i], [r, 0, 0], [0.028, 0.051, 0.035, 0.028][i]);
      if (i === 2) orbit.ring(brass, [r, 0, 0], 0.065, 0.007, [1.22, 0, 0]);
      return orbit;
    });
    return {
      top: 1.94,
      sound: "chimeTinkle",
      labels: ["WIND ORRERY", "BRAKE ORRERY"],
      advance(dt) {
        orbits.forEach((orbit, i) => (orbit.root.rotation.y += (dt * 2.7) / (1 + i * 0.7)));
      },
    };
  }
  if (kind === "radar") {
    foot(0.62, 0.54);
    base.rod("paint", c, [0, 0.11, 0], [0, 0.487, 0], 0.118, 20, 0.064);
    for (const y of [0.16, 0.35, 0.437]) base.rod("metal", chrome, [0, y, 0], [0, y + 0.021, 0], 0.126, 24);
    const pivot = make("Azimuth", root, [0, 0.644, 0]);
    pivot.rod("metal", iron, [0, -0.193, 0], [0, 0, 0], 0.063);
    const dish = make("Parabolic dish", pivot.root, [0, 0, 0]);
    dish.root.rotation.x = -0.48;
    const profile = Array.from({ length: 13 }, (_, i) => new T.Vector2(i * 0.036, 0.00115 * i * i));
    dish.add(
      "paint",
      c,
      new T.LatheGeometry(
        [
          ...profile,
          ...profile
            .slice()
            .reverse()
            .map((v) => new T.Vector2(v.x, v.y - 0.012)),
        ],
        40,
      ),
      [0, 0, 0],
      [PI / 2, 0, 0],
    );
    dish.ring(chrome, [0, 0, 0.16], 0.432, 0.012);
    for (let i = 0; i < 12; i++) {
      const a = (turn * i) / 12,
        x = Math.cos(a),
        y = Math.sin(a);
      dish.rod("metal", iron, [0, 0, -0.061], [x * 0.425, y * 0.425, 0.145], 0.011);
      if (i % 4 === 0) dish.rod("metal", chrome, [x * 0.4, y * 0.4, 0.151], [0, 0, 0.34], 0.008);
    }
    dish.rod("metal", brass, [0, 0, 0.28], [0, 0, 0.374], 0.055, 18);
    dish.rod("paint", c, [0, 0, 0.374], [0, 0, 0.395], 0.047);
    return {
      top: 2.08,
      sound: "radioSquelch",
      labels: ["SCAN FREQUENCIES", "HOLD ANTENNA"],
      advance(dt) {
        pivot.root.rotation.y -= dt * 1.28;
      },
    };
  }
  if (kind === "projector") {
    foot(0.852, 0.47);
    base.box("paint", c, [0, 0.387, 0], [0.62, 0.49, 0.25], 0.045);
    base.box("metal", iron, [0, 0.39, 0.128], [0.541, 0.333, 0.04], 0.016);
    for (let i = 0; i < 12; i++)
      base.box("metal", chrome, [-0.217 + i * 0.028, 0.38, 0.158], [0.012, 0.198, 0.018], 0.004);
    base.rod("metal", iron, [0.264, 0.43, 0], [0.498, 0.43, 0], 0.093, 24);
    for (const x of [0.34, 0.43, 0.488]) base.rod("metal", brass, [x, 0.43, 0], [x + 0.012, 0.43, 0], 0.1);
    const reels = [-0.218, 0.218].map((x) => {
      base.rod("metal", iron, [0, 0.46, 0], [x, 0.78, 0], 0.031);
      const reel = make("Film reel", root, [x, 0.784, 0.074]);
      reel.rod("matte", ebony, [0, 0, -0.025], [0, 0, 0.025], x < 0 ? 0.161 : 0.101, 36);
      for (const z of [-0.032, 0.032]) {
        reel.ring(chrome, [0, 0, z], 0.195, 0.012);
        for (let i = 0; i < 6; i++)
          reel.rod(
            "metal",
            chrome,
            [0, 0, z],
            [0.19 * Math.sin((i * PI) / 3), 0.19 * Math.cos((i * PI) / 3), z],
            0.015,
            7,
          );
      }
      reel.rod("metal", brass, [0, 0, -0.078], [0, 0, 0.066], 0.038);
      return reel;
    });
    const lens = new T.Mesh(
      new T.SphereGeometry(0.082, 20, 12),
      new T.MeshStandardMaterial({
        color: 0x273b42,
        metalness: 0.69,
        roughness: 0.08,
        emissive: 0xffe6bd,
        emissiveIntensity: 0,
      }),
    );
    lens.position.set(0.5, 0.43, 0);
    lens.scale.x = 0.36;
    root.add(lens);
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.39, 0.076, 2.1, 28, 1, true),
      new T.ShaderMaterial({
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: { power: { value: 0 } },
        vertexShader: `varying float distanceAlong;
        void main(){
          distanceAlong=uv.y;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `uniform float power;
        varying float distanceAlong;
        void main(){gl_FragColor=vec4(1.,.72,.38,.115*power*pow(1.-distanceAlong,3.));}`,
      }),
    );
    beam.position.set(1.575, 0.43, 0);
    beam.rotation.z = -PI / 2;
    beam.visible = false;
    root.add(beam);
    return {
      top: 1.94,
      sound: "relayClack",
      labels: ["RUN PROJECTOR", "STOP PROJECTOR"],
      output(speed) {
        const power = speed * (0.92 + 0.08 * Math.sin(24 * reels[0].root.rotation.z));
        lens.material.emissiveIntensity = power * 11;
        beam.visible = power > 0.003;
        beam.material.uniforms.power.value = power;
      },
      advance(dt) {
        reels[0].root.rotation.z -= dt * 3;
        reels[1].root.rotation.z -= dt * 4.8;
      },
    };
  }
  foot(0.966, 0.681);
  base.box("wood", c, [0, 0.158, 0], [0.95, 0.128, 0.655], 0.018);
  base.box("matte", ebony, [0, 0.227, 0], [0.906, 0.015, 0.623], 0.008);
  const disc = make("Vinyl", root, [-0.105, 0.245, 0]);
  disc.rod("metal", chrome, [0, -0.012, 0], [0, 0.017, 0], 0.303, 56);
  disc.rod("matte", ebony, [0, 0.017, 0], [0, 0.025, 0], 0.291, 56);
  for (let i = 0; i < 8; i++) disc.ring(iron, [0, 0.025, 0], 0.126 + 0.019 * i, 0.0015, [PI / 2, 0, 0]);
  disc.rod("matte", 0xa3391b, [0, 0.025, 0], [0, 0.028, 0], 0.11, 36);
  disc.rod("metal", brass, [0, 0.027, 0], [0, 0.05, 0], 0.009);
  for (let i = 0; i < 4; i++)
    disc.box("matte", porcelain, [0, 0.029, 0.035 + 0.012 * i], [0.099 - 0.012 * i, 0.001, 0.005]);
  base.rod("metal", brass, [0.298, 0.229, -0.19], [0.298, 0.29, -0.19], 0.06);
  const pickup = make("Tone arm", root, [0.298, 0.296, -0.19]);
  pickup.hose(
    chrome,
    [
      [0, 0, -0.071],
      [0, 0, 0.13],
      [-0.015, 0, 0.3],
      [-0.056, 0, 0.345],
    ],
    0.011,
    "metal",
  );
  pickup.box("matte", porcelain, [-0.067, -0.007, 0.361], [0.042, 0.039, 0.078], 0.006, [0, -0.49, 0]);
  for (const x of [0.254, 0.37]) base.rod("metal", brass, [x, 0.232, 0.235], [x, 0.268, 0.235], 0.036);
  let progress = 0;
  return {
    output(speed) {
      pickup.root.rotation.y = speed * (-0.53 - 0.08 * Math.sin(progress * 0.42));
    },
    top: 1.28,
    sound: "relayClack",
    labels: ["PLAY RECORD", "STOP RECORD"],
    advance(dt) {
      progress += dt;
      disc.root.rotation.y -= (dt * turn * 5) / 9;
    },
  };
}

// An original, looping electric-piano miniature. Render the plucks once on
// interaction, and feed the same spatial listener, reverb and mute as the map.
function record(sound: RangeSound, position: T.Vector3) {
  const ctx = sound.context(),
    rate = 24000,
    step = 0.31;
  const audio = ctx.createBuffer(1, Math.round(32 * step * rate), rate),
    samples = audio.getChannelData(0);
  function pluck(beat: number, midi: number, gain: number, decay: number) {
    const freq = 440 * 2 ** ((midi - 69) / 12);
    for (let i = 0; i < rate * decay * 5; i++) {
      const t = i / rate,
        p = turn * freq * t;
      samples[(Math.round(beat * step * rate) + i) % samples.length] +=
        gain *
        (1 - Math.exp(-t * 180)) *
        Math.exp(-t / decay) *
        (Math.sin(p) + 0.34 * Math.sin(p * 2.002) + 0.17 * Math.sin(p * 3.01) * Math.exp(-t * 7));
    }
  }
  [
    [41, 57, 60, 64, 67],
    [40, 55, 59, 62, 69],
    [38, 53, 57, 60, 64],
    [43, 55, 59, 64, 65],
  ].forEach(([bass, ...notes], i) => {
    pluck(i * 8, bass, 0.15, 0.55);
    pluck(i * 8 + 5, bass + 7, 0.09, 0.38);
    notes.forEach((n, j) => pluck(i * 8 + 0.1 * j, n, 0.056, 0.61));
    pluck(i * 8 + 3, notes[3] + 12, 0.049, 0.35);
    pluck(i * 8 + 6, notes[1] + 12, 0.047, 0.43);
  });
  return spatialLoop(sound, position, audio);
}

// A complete number of shaft rotations in each buffer. A pressure stroke,
// air passing blades, the projector claw and gear teeth excite different
// resonances. The animation drives playback speed during spin-up and coast.
const motors = {
  flywheel: [6.4, 2, 2, 79, 0.038, 0.034, 0.16],
  fan: [11, 4, 4, 112, 0.017, 0.11, 0.006],
  orrery: [Math.PI, 1, 4, 405, 0.003, 0.005, 0.044],
  projector: [3, 1, 50, 154, 0.017, 0.047, 0.057],
  radar: [1.28, 1, 36, 228, 0.015, 0.016, 0.019],
} as const;

function machinery(sound: RangeSound, position: T.Vector3, kind: keyof typeof motors) {
  const [radiansPerSecond, revolutions, teeth, hz, hum, air, impact] = motors[kind];
  const rate = 24000;
  const length = Math.round((rate * turn * revolutions) / radiansPerSecond);
  const buffer = sound.context().createBuffer(1, length, rate);
  const samples = buffer.getChannelData(0);
  const cycles = Math.round((hz * length) / rate);
  let low = 0,
    mid = 0;
  for (let i = 0; i < length; i++) {
    const u = i / length,
      shaft = u * revolutions,
      phase = turn * cycles * u;
    const white = Math.random() * 2 - 1;
    low += 0.032 * (white - low);
    mid += 0.36 * (white - mid);
    const pulse = (shaft * teeth) % 1,
      age = (pulse * turn) / (teeth * radiansPerSecond);
    const load = 0.78 + 0.22 * Math.cos(turn * shaft);
    const clack = (Math.sin(age * hz * 13) + 0.52 * Math.sin(age * hz * 20.8) + 0.5 * white) * Math.exp(-age * 75);
    samples[i] =
      hum * load * (Math.sin(phase) + 0.35 * Math.sin(2 * phase)) +
      air * (mid - low) * (0.77 + 0.21 * Math.cos(turn * pulse)) +
      impact * load * clack;
  }
  return spatialLoop(sound, position, buffer);
}

function spatialLoop(sound: RangeSound, position: T.Vector3, audio: AudioBuffer) {
  const ctx = sound.context();
  const player = ctx.createBufferSource(),
    speaker = ctx.createPanner(),
    volume = ctx.createGain();
  player.buffer = audio;
  player.loop = true;
  const local = new T.Vector3();
  volume.gain.value = 0;
  speaker.refDistance = 1.6;
  speaker.rolloffFactor = 1.8;
  player.connect(volume).connect(speaker).connect(sound.bus(0.16));
  player.onended = () => {
    player.disconnect();
    volume.disconnect();
    speaker.disconnect();
  };
  player.start();
  return {
    listen(eye: T.Camera, active: boolean, speed: number) {
      // The ambience mixer pans its own cues. Keep the global listener in
      // place and transform this turntable into camera coordinates instead.
      local.copy(position).applyMatrix4(eye.matrixWorldInverse);
      const time = ctx.currentTime;
      speaker.positionX.setTargetAtTime(local.x, time, 0.05);
      speaker.positionY.setTargetAtTime(local.y, time, 0.05);
      speaker.positionZ.setTargetAtTime(local.z, time, 0.05);
      player.playbackRate.setTargetAtTime(Math.max(0.12, speed), time, 0.045);
      volume.gain.setTargetAtTime(active ? Math.sqrt(speed) : 0, time, 0.07);
    },
    stop() {
      volume.gain.setTargetAtTime(0, ctx.currentTime, 0.028);
      player.stop(ctx.currentTime + 0.16);
    },
  };
}

// A second, independent prop across the aisle. Keep the centre clear so
// neither the station signs nor the chart are obscured from the spawn point.
function buildSide(id: RangeMapId, make: Make, options: RangeOptions, range: RangeEnvironment) {
  const planted = [
    "piazza",
    "courtyard",
    "bazaar",
    "glasshouse",
    "office",
    "cinema",
    "ruin",
    "canal",
    "vault",
  ].includes(id);
  const a = make(planted ? "Palm court" : "Air trolley", options.scene, [3.79, 0, 2.52]);
  a.root.rotation.y = -0.51;
  a.root.updateMatrixWorld(true);
  a.root.userData.fracture = !planted;
  if (!planted) a.root.userData.hazard = "pressure";
  const inverse = a.root.matrixWorld.clone().invert();
  const position = a.root.localToWorld(new T.Vector3(0, 1.3, 0));
  const white = 0xffffff;
  if (planted) {
    // The stoneware glaze belongs to the venue.
    const glazes = [
      { color: 0x186761, roughness: 0.19, metalness: 0.08 },
      { color: 0xb85632, roughness: 0.78, metalness: 0 },
      { color: 0xe6d9bb, roughness: 0.3, metalness: 0.19 },
    ];
    const current = ["ruin", "piazza", "courtyard"].includes(id) ? 1 : id === "office" ? 2 : 0;
    const finish = new T.MeshStandardMaterial(glazes[current]);
    const vessels: Point[] = [
      [0, 0, 1],
      [-0.567, 0.234, 0.53],
      [0.48, 0.33, 0.41],
    ];
    for (const [x, z, r] of vessels) {
      const shape = [
        [0.19, 0],
        [0.235, 0.006],
        [0.245, 0.04],
        [0.221, 0.067],
        [0.282, 0.174],
        [0.342, 0.383],
        [0.338, 0.527],
        [0.287, 0.61],
        [0.293, 0.637],
        [0.337, 0.652],
        [0.336, 0.701],
        [0.316, 0.716],
        [0.295, 0.71],
        [0.292, 0.666],
        [0.254, 0.637],
        [0.226, 0.43],
      ];
      const pot = new T.Mesh(
        new T.LatheGeometry(
          shape.map(([w, y]) => new T.Vector2(w * r, y * r)),
          40,
        ),
        finish,
      );
      pot.name = "Glazed ceramic";
      pot.position.set(x, 0, z);
      pot.castShadow = pot.receiveShadow = true;
      const vessel = make("Planter", a.root, [0, 0, 0]);
      vessel.root.userData.fracture = true;
      vessel.root.add(pot);
      range.shootable.push(pot);
      vessel.rod("matte", 0x352819, [x, 0.581 * r, z], [x, 0.63 * r, z], 0.277 * r, 28);
      for (const [y, w] of [
        [0.06, 0.231],
        [0.495, 0.342],
        [0.533, 0.335],
        [0.682, 0.337],
      ])
        vessel.ring(brass, [x, y * r, z], w * r, 0.006 * r, [PI / 2, 0, 0]);
      const foliage = make("Palm fronds", vessel.root, [x, 0.61 * r, z]);
      foliage.root.scale.set(r, r, r);
      for (let i = 0; i < 17; i++) {
        const angle = i * 2.39996,
          lean = 0.24 + 0.66 * (i / 16),
          height = (1.61 - 0.76 * lean) * (0.91 + 0.15 * Math.sin(i * 37));
        const forward = new T.Vector3(Math.sin(angle), 0, Math.cos(angle)),
          side = new T.Vector3(forward.z, 0, -forward.x);
        const point = (t: number) =>
          forward
            .clone()
            .multiplyScalar(0.047 + lean * t * t)
            .setY(height * (1.64 * t - 0.64 * t * t) - lean * 0.62 * t ** 4);
        const spine = Array.from({ length: 10 }, (_, k) => point(k / 9));
        foliage.add("matte", 0x788839, new T.TubeGeometry(new T.CatmullRomCurve3(spine), 10, 0.006, 5));
        const tint = [0x3c7431, 0x679544, 0x2a5530, 0x819747, 0x456636][i % 5];
        for (const s of [-1, 1]) {
          const vertices: number[] = [],
            colors: number[] = [],
            indices: number[] = [];
          // Curved, ribbed leaflets with a dark join, rolled edges and
          // sun-bleached tips. A single smooth strip spans each half leaf.
          const count = options.quality === "HIGH" ? 16 : 12;
          const rows = options.quality === "HIGH" ? 5 : 3;
          const green = new T.Color(tint);
          for (let j = 0; j < count; j++) {
            const t = 0.28 + (j * 0.69) / count;
            const size = 0.239 * Math.sin(((j + 2) * PI) / (count + 3)) ** 0.61;
            const mid = point(t),
              along = point(t + 0.02)
                .sub(mid)
                .normalize();
            const bias = 0.5 + 0.09 * Math.sin(i * 81 + j * 5);
            for (let k = 0; k <= rows; k++) {
              const u = k / rows;
              const center = mid
                .clone()
                .addScaledVector(side, s * size * u)
                .addScaledVector(forward, size * u * (bias + 0.22 * u));
              center.y += size * (0.32 * Math.sin(PI * u) - u * u * (0.74 + 0.32 * lean));
              const width = 0.016 * Math.pow(1 - u, 0.62) * (0.86 + 0.31 * Math.sin(u * PI));
              for (const edge of [-1, 0, 1]) {
                const p = center.clone().addScaledVector(along, width * edge);
                p.y -= width * Math.abs(edge) * 0.41;
                vertices.push(...p.toArray());
                const value = (0.48 + 0.38 * u + 0.17 * t + 0.08 * Math.sin(j + 3 * i)) * (edge === 0 ? 1.19 : 0.81);
                colors.push(green.r * value * (1 + 0.31 * u ** 4), green.g * value, green.b * value);
                if (k > 0 && edge !== -1) {
                  const n = vertices.length / 3 - 1;
                  indices.push(n - 4, n - 3, n - 1, n - 1, n - 3, n);
                }
              }
            }
          }
          const g = new T.BufferGeometry()
            .setIndex(indices)
            .setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
          g.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array((vertices.length / 3) * 2), 2));
          g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
          g.computeVertexNormals();
          foliage.add("leaf", tint, g);
        }
      }
    }
    return {
      root: a.root,
      inverse,
      box: new T.Box3(new T.Vector3(-0.75, 0.02, -0.35), new T.Vector3(0.69, 1.73, 0.54)),
      action: null,
    };
  }
  // Twin pressure vessels, tyre hubs, regulator, relief wheel and hose reel.
  a.box("metal", iron, [0, 0.17, 0], [0.785, 0.073, 0.586], 0.023);
  for (const s of [-1, 1]) {
    const x = 0.18 * s;
    a.rod("matte", ebony, [s * 0.365, 0.182, -0.14], [s * 0.451, 0.182, -0.14], 0.182, 28);
    a.rod("metal", chrome, [s * 0.438, 0.182, -0.14], [s * 0.462, 0.182, -0.14], 0.106, 16);
    a.rod("metal", iron, [s * 0.462, 0.182, -0.14], [s * 0.48, 0.182, -0.14], 0.04, 6);
    a.rod("metal", iron, [s * 0.28, 0.172, -0.216], [s * 0.28, 1.49, -0.216], 0.028);
    a.rod("metal", iron, [s * 0.303, 0.002, 0.2], [s * 0.303, 0.159, 0.2], 0.023);
    const f = s === 1 ? "paint" : "metal";
    a.add(
      f,
      s === 1 ? white : 0x506969,
      new T.LatheGeometry(
        [
          [0.001, 0.208],
          [0.135, 0.208],
          [0.155, 0.245],
          [0.155, 1.203],
          [0.147, 1.26],
          [0.104, 1.324],
          [0.062, 1.344],
          [0.061, 1.404],
          [0.001, 1.404],
        ].map(([r, y]) => new T.Vector2(r, y)),
        28,
      ),
      [x, 0, 0],
    );
    for (const y of [0.29, 1.142, 1.179, 1.35])
      a.ring(y < 1.17 ? chrome : brass, [x, y, 0], y > 1.3 ? 0.062 : 0.155, 0.009, [PI / 2, 0, 0]);
    a.rod("metal", brass, [x, 1.38, 0], [x, 1.524, 0], 0.035, 8);
    a.rod("metal", brass, [x, 1.453, -0.019], [x, 1.453, 0.108], 0.038, 10);
    a.rod("metal", chrome, [x, 1.452, 0.092], [x, 1.452, 0.136], 0.075, 20);
    a.rod("matte", porcelain, [x, 1.452, 0.137], [x, 1.452, 0.142], 0.065, 20);
    a.rod("matte", ebony, [x, 1.452, 0.144], [x + s * 0.031, 1.496, 0.144], 0.005, 6, 0.001);
    a.rod("metal", brass, [x, 1.433, 0], [x + s * 0.173, 1.433, 0], 0.023, 8);
    a.ring(0x9d2918, [x, 1.521, 0], 0.09, 0.012, [PI / 2, 0, 0], "matte");
    for (let i = 0; i < 3; i++)
      a.rod(
        "matte",
        0x9d2918,
        [x, 1.521, 0],
        [x + 0.09 * Math.sin((i * turn) / 3), 1.521, 0.09 * Math.cos((i * turn) / 3)],
        0.009,
      );
  }
  a.hose(
    iron,
    [
      [-0.28, 1.48, -0.216],
      [-0.252, 1.623, -0.245],
      [0, 1.646, -0.245],
      [0.252, 1.623, -0.245],
      [0.28, 1.48, -0.216],
    ],
    0.028,
    "metal",
  );
  a.hose(
    ebony,
    [
      [0.35, 1.432, 0],
      [0.421, 1.373, 0.1],
      [0.35, 0.772, 0.21],
      [0.068, 0.546, 0.253],
      [-0.24, 0.707, 0.218],
      [-0.34, 1.12, 0.1],
    ],
    0.017,
  );
  for (let i = 0; i < 5; i++)
    a.ring(
      i === 2 ? 0xa64625 : ebony,
      [0.016 * i, 0.763, 0.201 + i * 0.019],
      0.301 - i * 0.006,
      0.017,
      [0, 0, 0],
      "matte",
    );
  a.box("metal", chrome, [0, 1.04, 0.227], [0.073, 0.164, 0.155], 0.014);
  const vent = reliefJet(a.root, range);
  a.root.userData.onBreak = () => vent.start();
  return {
    root: a.root,
    inverse,
    box: new T.Box3(new T.Vector3(-0.47, 0.18, -0.21), new T.Vector3(0.47, 1.7, 0.26)),
    vent,
    action: {
      label: () => "VENT AIR LINE",
      use: () => {
        if (!vent.start()) return;
        options.cue?.("valveClunk", position);
        options.cue?.("steamHiss", position, { gain: 0.7 });
      },
    },
  };
}

// A short expanding jet with a fast core and a slower rising plume.
function reliefJet(parent: T.Group, range: RangeEnvironment) {
  const positions = new T.BufferAttribute(new Float32Array(54 * 3), 3);
  const geometry = new T.BufferGeometry().setAttribute("position", positions);
  const mist = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { age: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float age;
      varying float opacity;
      void main(){
        float i=float(gl_VertexID);
        float t=age-i*.009;
        float u=max(t,0.);
        float reach=1.-exp(-3.2*u);
        vec3 p=vec3(-.35-1.42*reach,1.43+.75*u*u+.27*u*sin(i*2.4),.15*reach+.41*u*cos(i*4.3));
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((16.+310.*u)/max(.2,-v.z),1.,185.);
        opacity=step(0.,t)*.21*(1.-smoothstep(.06,.9,t))*(1.-i*.012);
      }`,
      fragmentShader: `
      varying float opacity;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(.76,.88,1.,opacity*(1.-smoothstep(.04,1.,r)));
      }`,
    }),
  );
  mist.visible = false;
  mist.userData.prime = true;
  mist.frustumCulled = false;
  parent.add(mist);
  range.mirrorHidden.push(mist);
  let age = 2;
  return {
    start() {
      if (age < 0.75) return false;
      age = 0;
      return true;
    },
    tick(dt: number) {
      age += dt;
      mist.visible = age < 1.4;
      mist.material.uniforms.age.value = age;
    },
  };
}
