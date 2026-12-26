import { lagoonFleet } from "./fleet";
import { feedPail, radio, signalFlare, scythe } from "./switches";
import * as T from "three";
import { canvasTexture } from "../kit";
import type { SetDress } from "./expedition";
import { reef } from "./reef";
import type { Cue } from "../cues";

export function tideLife(s: SetDress, cue?: Cue) {
  const { kit, mat, control, rand } = s;
  const shoal = reef(kit, cue);
  let race = true,
    signal = false;

  const { flare, lamp } = signalFlare(kit);
  control(
    feedPail(kit),
    ["SCATTER REEF FEED", "STOP FEEDING"],
    "potClink",
    shoal.feed,
  );
  control(
    radio(kit),
    ["RADIO THE SKIFF", "SEND SKIFF OUT"],
    "hornFar",
    (v) => (race = !v),
  );
  control(
    flare,
    ["SIGNAL PILOT", "EXTINGUISH BEACON"],
    "radioSquelch",
    (v) => (signal = v),
  );
  // The ray swims down the shallow channel. A travelling wave propagates
  // from the shoulders to each wing tip independently of the turn.
  const ray = new T.Group();
  kit.scene.add(ray);
  ray.userData.animal = true;
  const coat = kit.track(
    canvasTexture(512, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 512, 512);
      g.addColorStop(0, "#436470");
      g.addColorStop(0.52, "#0a1e2b");
      g.addColorStop(1, "#164759");
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 650; i++) {
        c.fillStyle = i % 4 ? "#78bed0" : "#effff3";
        c.beginPath();
        c.arc(rand() * 512, rand() * 512, 0.6 + 3 * rand(), 0, Math.PI * 2);
        c.fill();
      }
    }),
  );
  const blue = mat(0xffffff, 0.34);
  blue.map = coat;
  blue.side = T.DoubleSide;
  const fin = new T.PlaneGeometry(1, 1, 44, 12);
  const p = fin.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      v = p.getY(i),
      a = Math.abs(u);
    p.setXYZ(
      i,
      u * 1.07,
      0.145 * (1 - a) * (1 - 4 * v * v),
      v * (1.12 - 0.99 * a) + a * 0.18,
    );
  }
  const rest = Float32Array.from(p.array);
  fin.computeVertexNormals();
  function add(
    parent: T.Group,
    g: T.BufferGeometry,
    m: T.Material,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const o = new T.Mesh(kit.track(g), m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  add(ray, fin, blue);
  const black = mat(0x062237);
  for (const side of [-1, 1]) {
    add(
      ray,
      new T.SphereGeometry(0.052, 10, 7),
      black,
      side * 0.195,
      0.08,
      -0.32,
    );
    add(
      ray,
      new T.ConeGeometry(0.072, 0.31, 12).rotateX(-1.9),
      blue,
      side * 0.17,
      0.01,
      -0.52,
    );
  }
  add(
    ray,
    new T.ConeGeometry(0.024, 1.08, 9).rotateX(Math.PI / 2),
    black,
    0,
    0,
    0.98,
  );
  const fleet = lagoonFleet(kit);
  let speed = 0,
    flight = 0;
  kit.updates.push((now) => {
    const t = now * 0.001;

    speed += ((race ? 1 : 0) - speed) * 0.021;
    flight += ((signal ? 1 : 0) - flight) * 0.018;
    lamp.color
      .setHex(0xff6310)
      .multiplyScalar(signal ? 6 + 4 * Math.sin(t * 7) : 0.66);
    const a = t * 0.44;
    ray.position.set(
      6.88 + 1.23 * Math.cos(a),
      0.44 + 0.046 * Math.sin(t * 2),
      1 + 3.45 * Math.sin(a),
    );
    ray.rotation.y = Math.atan2(1.23 * Math.sin(a), -3.45 * Math.cos(a));
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(rest[3 * i]);
      p.setY(
        i,
        rest[3 * i + 1] + 0.207 * x * Math.sin(3 * t - x * 3 + rest[3 * i + 2]),
      );
    }
    p.needsUpdate = true;
    fin.computeVertexNormals();
    shoal.update(t);
    fleet(t, speed, flight);
  });
  return shoal.alarm;
}

export function jungleCamp(s: SetDress) {
  const { kit, control, mat, box } = s;
  const field = { gust: 1, clear: 0 };
  let wind = false,
    path = false,
    beacon = false;
  control(
    scythe(kit),
    ["CUT A PATH", "RESTORE GRASS"],
    "ropeClank",
    (v) => (path = v),
  );
  const iron = mat(0x21342c, 0.48, 0.56),
    paint = mat(0xff7135);
  const fan = new T.Group();
  fan.position.set(-7.88, 1.92, 5.25);
  kit.scene.add(fan);
  box(iron, -7.95, 1, 5.25, 0.12, 2, 0.12);
  const hood = kit.place(
    new T.Mesh(kit.track(new T.TorusGeometry(0.68, 0.056, 8, 36)), iron),
    -7.9,
    1.92,
    5.25,
  );
  hood.rotation.y = Math.PI / 2;
  const motor = control(
    fan,
    ["START WIND FAN", "STOP WIND FAN"],
    "generatorCough",
    (v) => (wind = v),
  );
  hood.userData.rangeAction = motor;
  const hub = kit.place(
    new T.Mesh(
      kit.track(
        new T.CylinderGeometry(0.145, 0.145, 0.38, 16).rotateZ(Math.PI / 2),
      ),
      iron,
    ),
    -7.9,
    1.92,
    5.25,
  );
  hub.userData.rangeAction = motor;
  hub.userData.infrastructure =
    hood.userData.infrastructure =
    fan.userData.infrastructure =
      true;
  const blade = kit.track(
    new T.BoxGeometry(0.061, 0.63, 0.17).translate(0, 0.31, 0),
  );
  for (let i = 0; i < 6; i++) {
    const m = new T.Mesh(blade, iron);
    m.rotation.x = (i * Math.PI) / 3;
    fan.add(m);
  }
  const torches = kit.instances(
    kit.track(new T.CylinderGeometry(0.117, 0.088, 0.39, 12)),
    paint,
    Array.from({ length: 10 }, (_, i) => ({
      position: [i % 2 ? 7.04 : -7.04, 2.14, 1 - 2.6 * i],
    })),
    false,
    false,
  );
  torches.userData.infrastructure = true;
  control(
    torches,
    ["LIGHT TRAIL BEACONS", "DARKEN TRAIL"],
    "relayClack",
    (v) => (beacon = v),
  );
  for (let i = 0; i < 10; i++) {
    const x = i % 2 ? 7.04 : -7.04,
      z = 1 - 2.6 * i;
    box(iron, x, 1, z, 0.078, 2, 0.078);
    box(iron, x, 2.36, z, 0.25, 0.06, 0.25);
  }
  kit.updates.push(() => {
    field.gust += ((wind ? 2.45 : 1) - field.gust) * 0.03;
    field.clear += ((path ? 1 : 0) - field.clear) * 0.04;
    fan.rotation.x += (field.gust - 1) * 0.18;
    paint.emissive.setHex(0xff590b);
    paint.emissiveIntensity = beacon ? 4 : 0;
  });
  return field;
}
