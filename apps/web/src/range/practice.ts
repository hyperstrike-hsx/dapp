import * as T from "three";
import type { Cue } from "./cues";
import type { RangeMapId } from "./mapList";

// Launch height, depth down the open aisle, lateral span and transit time.
// Each layout stays in front of the trading stations and below the trusses.
const flights: Record<RangeMapId, [string, number, number, number, number]> = {
  foundry: ["CAST OFF", 3.1, -2.4, 3.8, 1.66],
  courtyard: ["SUN ARC", 4.4, -3.3, 4, 1.92],
  reactor: ["CROSS CURRENT", 2.4, -2.6, 4.2, 1.37],
  piazza: ["BELL TOWER", 4.2, -4.2, 2.7, 1.81],
  rooftop: ["SKYLINE", 3.9, -4.1, 4, 1.48],
  metro: ["EXPRESS", 1.82, -2.3, 4.3, 1.19],
  docks: ["SKIPPER", 2.1, -3.9, 3.64, 1.39],
  hangar: ["LIFTOFF", 4.65, -2.9, 3.1, 2.03],
  bazaar: ["CROSS TRADE", 2.8, -1.9, 3.6, 1.26],
  outpost: ["WHITEOUT", 3.7, -4.3, 3.6, 1.8],
  yard: ["SHUNT", 2.25, -3.1, 4.4, 1.29],
  vault: ["DEADBOLT", 2.2, -4.5, 2.5, 1.31],
  canal: ["SKIPPING STONES", 2.05, -2.8, 4.15, 1.52],
  ruin: ["HIGH PASS", 4.35, -3.1, 3.6, 1.6],
  glasshouse: ["CANOPY", 4.25, -1.9, 3.1, 1.8],
  dam: ["OVERFLOW", 3.9, -3.5, 4.2, 1.77],
  cinema: ["CUTAWAY", 3.1, -2.1, 3.3, 1.53],
  office: ["CLOSING BELL", 2.3, -1.9, 3, 1.28],
};

export function practice(scene: T.Scene, id: RangeMapId, cue: Cue, report: (value: string | null) => void) {
  const [name, height, depth, span, duration] = flights[id];
  const rim = new T.MeshStandardMaterial({
    color: 0xff5818,
    emissive: 0xfd4403,
    emissiveIntensity: 1.55,
    roughness: 0.7,
  });
  const disk = new T.Mesh(new T.CylinderGeometry(0.201, 0.217, 0.078, 32).rotateX(Math.PI / 2), rim);
  const bull = new T.Mesh(
    new T.RingGeometry(0.105, 0.157, 36),
    new T.MeshBasicMaterial({ color: 0x1b1416, side: T.DoubleSide }),
  );
  bull.position.z = 0.04;
  disk.add(bull);
  disk.name = "Practice clay";
  disk.userData.walkThrough = true;
  disk.visible = false;
  scene.add(disk);
  let live = false,
    score = 0,
    round = 0,
    time = 0,
    hold = 0,
    last = "";
  const show = (value: string) => {
    if (last !== value) report(value || null);
    last = value;
  };
  const display = () => show(name + "   /   " + round + " OF 8   ·   " + score + " HITS");
  function stop() {
    live = disk.visible = false;
    hold = 0;
    show("");
  }
  return {
    disk,
    active: () => live,
    label: () => (live ? "STOP PRACTICE" : "START 8 CLAYS  ·  " + name),
    use() {
      if (live) {
        stop();
        return;
      }
      live = true;
      score = round = hold = 0;
      time = -3;
      cue("relayClack");
    },
    hit() {
      if (!disk.visible) return false;
      disk.visible = false;
      score++;
      display();
      cue("potClink", disk.position, { pitch: 1.32 });
      return true;
    },
    stop,
    update(dt: number) {
      if (!live) {
        if (hold > 0 && (hold -= dt) <= 0) show("");
        return;
      }
      time += dt;
      if (round === 0 && time < 0) {
        show("FACE DOWNRANGE   /   " + Math.ceil(-time));
        return;
      }
      const speed = duration * (1 - 0.038 * Math.max(0, round - 1));
      if (!round || time >= speed + 0.48) {
        if (round === 8) {
          live = disk.visible = false;
          hold = 4;
          show(name + "   /   " + score + " OF 8 HIT");
          cue("bellToll", null, { gain: 0.45 });
          return;
        }
        round++;
        time = 0;
        disk.visible = true;
        display();
        cue("actuator", null, { gain: 0.63, pitch: 1 + round * 0.03 });
      }
      const u = time / speed;
      if (u >= 1) disk.visible = false;
      if (!disk.visible) return;
      const side = round % 3 === 0 || round % 4 === 0 ? -1 : 1;
      const arc = 4 * u * (1 - u);
      disk.position.set(
        (2 * u - 1) * span * side,
        0.62 + (height - 0.62) * arc * (0.83 + 0.17 * Math.cos(round * 2.7)),
        depth + 0.57 * Math.sin(round * 3.4) - u * 0.64,
      );
      disk.rotation.set(-0.42 + 0.7 * u, 0.4 * side * (0.5 - u), time * 5);
    },
  };
}
