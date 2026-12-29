import { lagoonFleet } from "./fleet";
import { feedPail, radio, signalFlare, scythe } from "./switches";
import * as T from "three";
import type { SetDress } from "./expedition";
import { reef } from "./reef";
import type { Cue } from "../cues";

export function tideLife(s: SetDress, cue?: Cue) {
  const { kit, control } = s;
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
