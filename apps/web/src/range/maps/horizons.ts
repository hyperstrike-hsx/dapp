import * as T from "three";
import { type Kit, type RangeOptions } from "../kit";
import { scenery, type SetDress } from "./expedition";
import { mounts } from "./fieldworks";
import { createProps } from "../props";
import { apparatus } from "../apparatus";
import { festival } from "./matsuri";
import { orbital } from "./eclipse";
import type { CueName } from "../cues";

export function buildHorizon(options: RangeOptions, kit: Kit, space: boolean) {
  const s = scenery(kit, space ? "eclipse" : "matsuri", space ? 8204 : 7121, options.cue);
  const metals = kit.metals();
  const floor = s.photo(
    space ? "metal_plate" : "cobblestone_floor_04",
    space ? 0x688394 : 0xb39c93,
    space ? 9 : 13,
  );
  floor.roughness = space ? 0.46 : 0.73;
  floor.metalness = space ? 0.68 : 0.05;
  floor.normalScale.setScalar(space ? 0.54 : 0.86);
  const reflection = kit.floor(
    floor,
    { width: 20.9, depth: 42, z: -10.3 },
    {
      lane: new T.Color(space ? 0x9de8ff : 0xeadabc),
      edge: new T.Color(space ? 0xff932d : 0xc23618),
      wet: space ? -0.14 : -0.09,
      markings: space ? 0.54 : 0,
    },
    kit.high,
  );
  const sun = kit.sunLight({
    color: space ? 0xb7e6ff : 0xffeddb,
    intensity: space ? 2.45 : 3.18,
    toSun: new T.Vector3(
      space ? 0.58 : -0.58,
      space ? 0.85 : 0.56,
      -0.88,
    ).normalize(),
    extent: 27,
  });
  const hemi = new T.HemisphereLight(
    space ? 0xaacfff : 0xd3ddff,
    space ? 0x556089 : 0x875151,
    space ? 0.71 : 1.24,
  );
  kit.scene.add(hemi);
  const fills: T.PointLight[] = [];
  function fill(
    c: number,
    x: number,
    y: number,
    z: number,
    power: number,
    reach: number,
  ) {
    const l = new T.PointLight(c, power, reach, 2);
    l.position.set(x, y, z);
    kit.scene.add(l);
    fills.push(l);
    return l;
  }
  const hardware = (
    key: string,
    side: number,
    z: number,
    sound: CueName,
    labels: [string, string],
    change: (on: boolean) => void,
  ) => {
    const x = side * 8.46;
    const device = apparatus(kit.scene, key, x, z, (-side * Math.PI) / 2);
    const frame = space ? 0x19334a : 0x5c2011,
      trim = space ? 0xbbd8e2 : 0xde9d45;
    device.box(frame, 0, 0.13, 0, 0.87, 0.26, 0.68, 0.045);
    device.box(trim, 0, 0.28, 0, 0.72, 0.07, 0.53, 0.012);
    device.box(frame, 0, 0.76, 0, 0.51, 1.02, 0.37, 0.036);
    device.box(trim, 0, 1.34, 0, 0.77, 0.71, 0.46, 0.05);
    device.box(frame, 0, 1.34, 0.234, 0.72, 0.65, 0.085, 0.028);
    for (const d of [-1, 1]) {
      device.box(trim, d * 0.189, 0.77, 0.19, 0.018, 0.8, 0.013);
      for (const h of [1.08, 1.59])
        device.barrel(trim, d * 0.3, h, 0.28, 0.018, 0.022);
    }
    device.ring(trim, 0, 1.24, 0.281, 0.128, 0.018);
    device.barrel(space ? 0x15bddb : 0xc22c13, 0, 1.24, 0.302, 0.109, 0.083);
    kit.track(
      device.display(0, 1.51, 0.28, 0.57, 0.157, (c) => {
        c.fillStyle = space ? "#082138" : "#5f1516";
        c.fillRect(0, 0, 768, 224);
        c.fillStyle = space ? "#95efff" : "#ffdc8c";
        c.textAlign = "center";
        c.font = "bold 100px monospace";
        c.fillText(key, 384, 145, 708);
      }),
    );
    s.control(device, labels, sound, change);
  };
  const effects = space
    ? orbital(s, fill, hardware)
    : festival(s, fill, hardware, options, reflection);
  mounts(s, !space, false, !space, !space);
  s.flush();
  const props = createProps(kit, { seed: 232 });
  props.place("crateSmall", [
    { position: [-8, 0, -6.32] },
    { position: [-8, 0, -7.2] },
    { position: [8.4, 0, -13.7] },
  ]);
  props.place("cartonSmall", [
    { position: [-7.3, 0, -6.15] },
    { position: [-7.2, 0, -6.78] },
  ]);
  if (space)
    props.place(
      "drum",
      [{ position: [7.8, 0, -14.5] }, { position: [8.53, 0, -14.64] }],
      { tint: 0xe3751b },
    );
  kit.motes({
    count: space ? 270 : 550,
    x: 10,
    y: [0.15, 7],
    z: [-30, 10],
    color: space ? 0x91ceff : 0xffbf6c,
    size: 0.017,
    opacity: 0.27,
  });
  const furnace = kit.furnace({ ...metals, duct: metals.brushed });
  const fog = space ? 0x153156 : 0xcb8091;
  return {
    ...kit.finish({
      furnace,
      materials: metals,
      sun,
      fills,
      reflection,
      sunlitAt: () => (space ? 0.35 : 0.7),
      look: {
        sky: null,
        skyIntensity: 1,
        skyRotation: 0,
        background: fog,
        fog,
        fogDensity: space ? 0.005 : 0.009,
        haze: new T.Color(space ? 0x324682 : 0xffb779).multiplyScalar(
          space ? 0.095 : 0.16,
        ),
        hazeDensity: space ? 0.006 : 0.009,
        hazeCeiling: 16,
        hazeFade: 9,
        environmentIntensity: space ? 0.68 : 0.59,
        exposure: space ? 1.09 : 1.04,
        far: space ? 2100 : 520,
      },
    }),
    ...effects,
  };
}
export function observatory(o: RangeOptions, k: Kit) {
  return buildHorizon(o, k, true);
}
export function shrine(o: RangeOptions, k: Kit) {
  return buildHorizon(o, k, false);
}
export type HorizonLight = (
  color: number,
  x: number,
  y: number,
  z: number,
  power: number,
  reach: number,
) => T.PointLight;
export type Hardware = (
  key: string,
  side: number,
  z: number,
  sound: CueName,
  labels: [string, string],
  change: (on: boolean) => void,
) => void;
export function distant(
  s: SetDress,
  g: T.BufferGeometry,
  m: T.Material,
  x: number,
  y: number,
  z: number,
) {
  const o = new T.Mesh(s.kit.track(g), s.kit.track(m));
  o.position.set(x, y, z);
  o.userData.walkThrough = o.userData.infrastructure = true;
  s.kit.scene.add(o);
  return o;
}
