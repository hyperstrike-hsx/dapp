import { builtForm } from "../sections";
import * as T from "three";
import { apparatus } from "../apparatus";
import type { SetDress } from "./expedition";
import { bellPull } from "./switches";

// The casting swings about two gudgeons. The clapper hangs from a
// separate pivot under the crown, with the rope tied through its eye.
export function cathedralBell({ kit, control }: SetDress) {
  const brass = 0xf2bd59,
    iron = 0x34282b,
    bronze = 0xb36a2c;
  const frame = apparatus(kit.scene, "Bell corbels", -7, 5.3, 0);
  for (const d of [-1, 1]) {
    frame.box(0x643423, -1.23, 4.52, d * 0.87, 3.05, 0.23, 0.23, 0.032);
    frame.box(0x643423, -1.5, 3.94, d * 0.87, 2.14, 0.16, 0.16, 0.025, 0.5);
    for (const x of [-2, -1, -0.28, 0.21]) {
      frame.box(iron, x, 4.52, d * 0.87, 0.083, 0.253, 0.25, 0.016);
      frame.barrel(brass, x, 4.52, d, 0.034, 0.041);
    }
    frame.barrel(iron, 0, 4.36, d * 0.87, 0.147, 0.31);
    frame.barrel(brass, 0, 4.36, d * 1.03, 0.095, 0.07);
  }
  frame.box(0x653021, -2.16, 3.53, 0, 0.24, 0.253, 2.14, 0.032);
  frame.box(0x653021, -2.16, 4.55, 0, 0.24, 0.253, 2.14, 0.032);
  frame.finish();
  const casting = apparatus(kit.scene, "Catedral • campana", -7, 5.3, 0);
  casting.root.position.y = 4.36;
  casting.barrel(iron, 0, 0, 0, 0.072, 1.81);
  casting.box(0x653021, 0, 0, 0, 0.26, 0.23, 1.32, 0.035);
  for (const z of [-0.42, -0.19, 0, 0.19, 0.42]) {
    casting.box(iron, 0, 0, z, 0.29, 0.26, 0.062, 0.025);
    if (Math.abs(z) < 0.25) casting.ring(brass, 0, -0.183, z, 0.116, 0.033);
  }
  // Continuous interior, thick rolled sound bow, concave waist and shoulder.
  const profile = [
    [0, 0.94],
    [0.195, 0.94],
    [0.264, 0.914],
    [0.307, 0.87],
    [0.325, 0.79],
    [0.338, 0.652],
    [0.355, 0.51],
    [0.38, 0.38],
    [0.416, 0.27],
    [0.495, 0.151],
    [0.555, 0.074],
    [0.579, 0.018],
    [0.588, 0.001],
    [0.657, 0],
    [0.688, 0.029],
    [0.69, 0.06],
    [0.676, 0.084],
    [0.585, 0.127],
    [0.527, 0.194],
    [0.481, 0.274],
    [0.451, 0.366],
    [0.414, 0.535],
    [0.391, 0.733],
    [0.38, 0.858],
    [0.362, 0.915],
    [0.326, 0.969],
    [0.278, 1.001],
    [0.196, 1.029],
    [0, 1.035],
  ];
  casting.part(
    builtForm("cathedral/casting", [profile], () =>
      new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 64),
    ),
    bronze,
    0,
    -1.32,
    0,
  );
  for (const [h, r, t] of [
    [0.055, 0.687, 0.012],
    [0.153, 0.564, 0.015],
    [0.204, 0.526, 0.011],
    [0.707, 0.397, 0.009],
    [0.753, 0.392, 0.012],
    [0.871, 0.382, 0.018],
    [1.023, 0.203, 0.016],
  ])
    casting.ring(brass, 0, h - 1.32, 0, r, t, true);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    casting.part(
      new T.OctahedronGeometry(1).scale(0.035, i % 3 ? 0.06 : 0.12, 0.042),
      brass,
      0.41 * Math.sin(a),
      -0.77,
      0.41 * Math.cos(a),
    );
  }
  const body = casting.finish();
  body.material.metalness = 0.73;
  body.material.roughness = 0.287;
  const striker = apparatus(kit.scene, "Clapper", -7, 5.3, 0);
  striker.root.position.y = 3.995;
  striker.barrel(iron, 0, -0.53, 0, 0.039, 1.08, true);
  striker.part(new T.SphereGeometry(0.122, 20, 12), bronze, 0, -0.868, 0);
  striker.ring(brass, 0, -1.072, 0, 0.068, 0.018);
  striker.finish();
  const rope = bellPull(kit);
  const tie = kit.place(
    new T.Mesh(
      kit.track(new T.CylinderGeometry(0.026, 0.026, 1, 10)),
      kit.track(new T.MeshStandardMaterial({ color: 0xb78d57 })),
    ),
    -7,
    2.68,
    5.3,
    false,
  );
  const up = new T.Vector3(0, 1, 0),
    point = new T.Vector3(),
    hand = new T.Vector3();
  let elapsed = 20,
    last = 0;
  const action = control(
    rope,
    ["PULL BELL ROPE", "PULL BELL ROPE"],
    "bellToll",
    () => {
      elapsed = 0;
    },
  );
  for (const obj of [casting.root, striker.root, tie])
    obj.traverse((o) => {
      o.userData.rangeAction = action;
    });
  tie.userData.infrastructure = true;
  kit.updates.push((now) => {
    elapsed += Math.max(0, Math.min(0.08, (now - last) * 0.001));
    last = now;
    const power = Math.exp(-0.86 * elapsed),
      swing = 0.56 * power * Math.sin(5.5 * elapsed);
    casting.root.rotation.z = swing;
    striker.root.position.x = -7 + 0.365 * Math.sin(swing);
    striker.root.position.y = 4.36 - 0.365 * Math.cos(swing);
    striker.root.rotation.z = swing - 0.405 * power * Math.sin(6.7 * elapsed);
    rope.root.position.y =
      -0.24 *
      Math.exp(-4.7 * elapsed) *
      Math.sin(Math.min(Math.PI, elapsed * 6));
    hand.set(-7, 2.41 + rope.root.position.y, 5.3);
    point
      .set(0, -1.12, 0)
      .applyQuaternion(striker.root.quaternion)
      .add(striker.root.position);
    tie.position.lerpVectors(point, hand, 0.5);
    tie.scale.y = point.distanceTo(hand);
    tie.quaternion.setFromUnitVectors(up, point.sub(hand).normalize());
  });
}
