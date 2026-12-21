import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Cue } from "./cues";
import type { RangeMapId } from "./mapList";

import {
  lanes,
  hingeY,
  liftHeight,
  laneYaw,
  outline,
  rise,
  resetTime,
  tilt,
  windowSeconds,
} from "../../../../packages/range-drill/index";
import { mintEnabled, startQualification } from "./qualification";
const folded = -Math.PI * 0.5,
  fall = 0.34;

// Printed scoring card follows the actual cut edge. The holes between the
// steel uprights and around the head never count as a hit.
function scoringCard() {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  const geo = new T.ExtrudeGeometry(shape, { depth: 0.021, bevelSegments: 1, bevelSize: 0.004, bevelThickness: 0.003 });
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, 0.5 + position.getX(i), (position.getY(i) - 0.33) / 1.5);
  const paint = new T.MeshStandardMaterial({ roughness: 0.79, metalness: 0.05 });
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 1152;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#ece0bf";
    c.fillRect(0, 0, 768, 1152);
    c.save();
    c.translate(384, 1.83 * 768);
    c.scale(768, -768);
    c.lineJoin = "round";
    c.beginPath();
    for (const [x, y] of outline) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = "#222b30";
    c.fill();
    c.strokeStyle = "#f1e8ce";
    c.lineWidth = 0.066;
    c.stroke();
    c.strokeStyle = "#fb812d";
    c.lineWidth = 0.024;
    c.stroke();
    for (const [x, y, r] of [
      [0, 1.544, 0.073],
      [0, 1.05, 0.275],
      [0, 1.05, 0.205],
      [0, 1.05, 0.124],
    ]) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.strokeStyle = "#f2e7ca";
      c.lineWidth = 0.005;
      c.stroke();
      if (r < 0.13) {
        c.fillStyle = "#ff681e";
        c.fill();
      }
    }
    for (const side of [-1, 1]) {
      c.fillStyle = "#eae0ca";
      c.fillRect(side * 0.35 - 0.018, 1.047, 0.036, 0.006);
      for (let j = 0; j < 4; j++) c.fillRect(side * 0.292 - 0.026, 0.6 + j * 0.019, 0.052, 0.009);
    }
    c.restore();
    c.textAlign = "center";
    c.fillStyle = "#221f19";
    c.font = "900 74px sans-serif";
    c.fillText("A", 384, 625);
    c.fillStyle = "#efe7d1";
    c.font = "bold 23px monospace";
    c.fillText("HS   /   CT–08", 384, 935);
    c.font = "16px monospace";
    c.fillText("QUALIFICATION", 384, 961);
    let seed = 298;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 12500; i++) {
      c.fillStyle = i % 2 ? "#fff1" : "#0002";
      c.fillRect(random() * 768, random() * 1152, 1 + random() * 2, 1 + random() * 2);
    }
    paint.map = new T.CanvasTexture(canvas);
    paint.map.colorSpace = T.SRGBColorSpace;
    paint.map.anisotropy = 4;
    paint.emissiveMap = paint.map;
    paint.emissive.setScalar(0.32);
  }
  return new T.Mesh(geo, paint);
}

// Fold-down steel cassettes with a rubber foot, hinge, anchor bolts and
// diagonal safety markings. Merge the eight foundations into a single draw.
function hardware() {
  const parts: T.BufferGeometry[] = [];
  function piece(g: T.BufferGeometry, hex: number) {
    const color = new T.Color(hex);
    const attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, color.r, color.g, color.b);
    g.setAttribute("color", attr);
    parts.push(g);
  }
  piece(new T.BoxGeometry(0.92, 0.059, 0.43).translate(0, 0.034, 0), 0x171b1b);
  piece(new T.BoxGeometry(0.83, 0.096, 0.32).translate(0, 0.102, 0), 0x4f5655);
  piece(new T.CylinderGeometry(0.062, 0.062, 0.76, 16).rotateZ(Math.PI / 2).translate(0, 0.171, 0), 0x262b2c);
  for (const s of [-1, 1]) {
    piece(new T.BoxGeometry(0.096, 0.14, 0.23).translate(0.336 * s, 0.159, 0), 0x8e958b);
    piece(new T.CylinderGeometry(0.029, 0.029, 0.03, 6).translate(0.336 * s, 0.236, 0), 0x404547);
    for (let i = 0; i < 3; i++)
      piece(
        new T.BoxGeometry(0.039, 0.08, 0.008).rotateZ(-0.43).translate(s * (0.19 + 0.069 * i), 0.101, 0.161),
        0xe59429,
      );
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return new T.InstancedMesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.54, roughness: 0.56 }),
    lanes.length,
  );
}

export function practice(
  scene: T.Scene,
  id: RangeMapId,
  cue: Cue,
  report: (value: string | null) => void,
  reward: (id: RangeMapId) => string,
  eye?: T.Camera,
) {
  const rack = new T.Group(),
    bases = hardware(),
    card = scoringCard();
  rack.name = "Qualification range";
  rack.userData.walkThrough = true;
  const steel = new T.MeshStandardMaterial({ color: 0x606966, metalness: 0.64, roughness: 0.47 });
  const legs = mergeGeometries(
    [-0.175, 0.175].map((x) => new T.BoxGeometry(0.043, 0.58, 0.033).translate(x, 0.288, -0.021)),
  );
  const piston = new T.CylinderGeometry(0.048, 0.048, 1, 12).translate(0, 0.5, 0);
  const carriage = new T.CylinderGeometry(0.062, 0.062, 0.52, 12).rotateZ(Math.PI / 2);
  const pivots = lanes.map(([x, z], i) => {
    const stand = new T.Group();
    stand.position.set(x, 0, z);
    stand.rotation.y = laneYaw(i);
    stand.updateMatrix();
    bases.setMatrixAt(i, stand.matrix);
    const pivot = new T.Group();
    const rod = new T.Mesh(piston, steel);
    const axle = new T.Mesh(carriage, steel);
    rod.position.y = hingeY;
    stand.add(rod, axle);
    function extend(height: number) {
      rod.visible = axle.visible = height > 0;
      rod.scale.y = Math.max(0.001, height);
      axle.position.y = pivot.position.y = hingeY + height;
    }
    extend(0);
    pivot.rotation.x = folded;
    const target = card.clone();
    target.name = "Silhouette " + (i + 1);
    pivot.add(target, new T.Mesh(legs, steel));
    stand.add(pivot);
    rack.add(stand);
    return { stand, pivot, target, extend, lane: i };
  });
  // This line appears only during qualification. Keep its central section
  // open, with diagonal marks at both ends visible from the switch.
  const tape = [new T.BoxGeometry(2.6, 0.005, 0.054).translate(0, 0.015, 3.8)];
  for (const side of [-1, 1]) {
    tape.push(new T.BoxGeometry(0.046, 0.005, 0.86).translate(1.3 * side, 0.015, 4.23));
    for (let i = 0; i < 5; i++)
      tape.push(
        new T.BoxGeometry(0.068, 0.005, 0.24).rotateY(-side * 0.48).translate((0.52 + i * 0.15) * side, 0.015, 3.98),
      );
  }
  const line = new T.Mesh(mergeGeometries(tape), new T.MeshBasicMaterial({ color: 0xff9d32 }));
  tape.forEach((g) => g.dispose());
  rack.add(bases, line);
  rack.visible = false;
  scene.add(rack);
  const order = lanes.map((_, i) => i);
  const forward = new T.Vector3(),
    position = new T.Vector3();
  let attempt: ReturnType<typeof startQualification> = null;
  let current = pivots[0],
    live = false,
    score = 0,
    round = 0,
    time = 0,
    hold = 0,
    last = "",
    armed = false,
    closing = false,
    down = 0,
    extension = 0,
    angle = 0;
  const show = (value: string) => {
    if (last !== value) report(value || null);
    last = value;
  };
  const display = (status: string) => show("QUALIFICATION   ·   " + score + "/8   ·   " + status);
  function stop() {
    attempt = null;
    live = rack.visible = armed = false;
    hold = down = 0;
    current.pivot.rotation.x = folded;
    current.extend(0);
    show("");
  }
  function lower() {
    armed = false;
    extension = current.pivot.position.y - hingeY;
    angle = current.pivot.rotation.x;
    down = fall;
    time = 0;
    closing = true;
  }
  function present() {
    if (attempt) {
      const lane = attempt.takeLane();
      const index = lane === undefined ? -1 : order.indexOf(lane, round);
      if (index < 0) attempt = null;
      else [order[index], order[round]] = [order[round], order[index]];
    }
    current = pivots[order[round++]];
    time = 0;
    closing = false;
    current.pivot.rotation.x = folded;
    display("TARGET " + round);
    cue("actuator", current.stand.position, { gain: 0.72, pitch: 1.04 });
  }
  return {
    rack,
    target: () => (armed ? current.target : null),
    active: () => live,
    // Predicted upright bullseye for the direction cue while the steel is rising.
    sightPoint(out: T.Vector3) {
      if (!live || !round || closing) return false;
      const [x, z, travel] = lanes[current.lane];
      out.set(x, hingeY + travel + 1.05, z);
      return true;
    },
    label: () => (live ? "STOP DRILL" : "START 8-TARGET DRILL"),
    use() {
      if (live) {
        stop();
        return;
      }
      stop();
      // Start on a near lane and alternate across the field when possible.
      // Keep every lane unique and reshuffle on retries.
      const remaining = lanes.map((_, i) => i);
      for (let i = 0; i < order.length; i++) {
        const prev = i ? lanes[order[i - 1]][0] : 0;
        const pool = remaining.filter((n) => (!i ? n < 3 : Math.abs(lanes[n][0] - prev) > 2));
        const choices = pool.length ? pool : remaining;
        const chosen = choices[Math.floor(Math.random() * choices.length)];
        order[i] = chosen;
        remaining.splice(remaining.indexOf(chosen), 1);
      }
      rack.visible = live = true;
      score = round = 0;
      time = -3;
      cue("relayClack");
    },
    hit(ray?: T.Ray) {
      if (!armed) return false;
      const pending =
        ray &&
        attempt?.hit({
          lane: order[round - 1],
          time,
          origin: ray.origin.toArray(),
          direction: ray.direction.toArray(),
        });
      lower();
      score++;
      current.target.getWorldPosition(position);
      position.y += 1;
      cue("hammerClank", position, { gain: 0.76, pitch: 1.24 });
      if (score === 8) {
        live = false;
        hold = 6;
        const result = reward(id);
        const run = attempt;
        display(result);
        if (mintEnabled) {
          void Promise.resolve(pending).then((qualified) => {
            if (hold > 0 && attempt === run && score === 8)
              display(result + (qualified ? "   ·   MINT IN BRIEFING" : "   ·   LOCAL ONLY"));
          });
        }
      } else display("HIT");
      return true;
    },
    stop,
    update(dt: number) {
      if (down > 0) {
        down = Math.max(0, down - dt);
        const u = 1 - down / fall;
        current.pivot.rotation.x = T.MathUtils.lerp(angle, folded, u * u);
        current.extend(extension * (1 - u * u * (3 - 2 * u)));
        if (!down) cue("relayClack", current.stand.position, { gain: 0.45 });
      }
      if (!live) {
        if (hold > 0 && (hold -= dt) <= 0) stop();
        return;
      }
      if (!round && eye) {
        const { x, z } = eye.position;
        const prompt =
          Math.abs(x) > 1.3
            ? "MOVE TO THE CENTER LANE"
            : z < 3.8
              ? "STEP BACK BEHIND THE ORANGE LINE"
              : eye.getWorldDirection(forward).z > -0.84
                ? "FACE DOWNRANGE"
                : "";
        if (prompt) {
          attempt = null;
          time = -3;
          show("8 TARGETS   ·   " + prompt);
          return;
        }
      }
      if (!round && time === -3 && !attempt) attempt = startQualification(id);
      time += dt;
      if (!round) {
        if (time < 0) {
          show("HIT ALL 8   ·   READY   /   " + Math.ceil(-time));
          return;
        }
        present();
        return;
      }
      if (closing) {
        if (time < resetTime) return;
        if (round === 8) {
          live = false;
          hold = 4;
          display("TRY AGAIN");
          return;
        }
        present();
        return;
      }
      const u = Math.min(1, time / rise);
      current.pivot.rotation.x = tilt(time);
      current.extend(liftHeight(current.lane, time));
      armed = u >= 0.44;
      if (time >= windowSeconds(round)) {
        attempt = null;
        lower();
        display("MISS");
      }
    },
    dispose() {
      hold = 0;
      card.material.map?.dispose();
      bases.dispose();
    },
  };
}
