// 100STYLE (Mason, Starke & Komura), CC BY 4.0. See public/models/zombies/credits.html.
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const channels = {
  Pelvis: ["Hips"],
  Spine: ["Chest", "Chest2"],
  Spine1: ["Chest3", "Chest4"],
  Neck: ["Neck"],
  Head: ["Head"],
};
for (const side of ["Left", "Right"]) {
  for (const [bone, source] of Object.entries({
    Clavicle: "Collar",
    UpperArm: "Shoulder",
    Forearm: "Elbow",
    Hand: "Wrist",
    Thigh: "Hip",
    Calf: "Knee",
    Foot: "Ankle",
    Toe0: "Toe",
  }))
    channels[side[0] + " " + bone] = [side + source];
}

export function capturedMotion(g, bind, attribute) {
  const rest = new Map();
  g.skins[0].joints.forEach((node, i) => {
    const matrix = new Matrix4().fromArray(bind, i * 16).invert();
    rest.set(node, {
      q: new Quaternion().setFromRotationMatrix(matrix).normalize(),
      p: new Vector3().setFromMatrixPosition(matrix),
    });
  });
  const locate = (name) => g.nodes.findIndex((n) => n.name === name);
  const root = locate("bip");
  const joints = Object.entries(channels).map(([name, sources]) => {
    const node = locate("bip " + name);
    const parent = g.nodes.findIndex((n) => n.children?.includes(node));
    // Both skeletons are Y-up T poses. The target's legs splay out in bind
    // space while the capture has vertical femurs and shins.
    const { q, p } = rest.get(node);
    const align = new Quaternion();
    if (/Thigh|Calf/.test(name)) {
      const down = rest.get(g.nodes[node].children[0]).p.clone().sub(p).normalize();
      align.setFromUnitVectors(down, new Vector3(0, -1, 0));
    }
    return {
      node,
      parent,
      sources,
      q: align.multiply(q),
      offset: p.clone().sub(rest.get(parent).p).applyQuaternion(rest.get(parent).q.clone().invert()),
    };
  });
  for (const [name, take] of Object.entries({ walk: "FW", run: "FR", alert: "ID" })) {
    const { names, frames, rows } = JSON.parse(gunzipSync(readFileSync(new URL(take + ".json.gz", import.meta.url))));
    const radians = Math.PI / 180;
    const start = rows[0],
      end = rows[frames];
    const heading = take === "ID" ? 8 * radians : Math.atan2(end[0] - start[0], end[2] - start[2]);
    const facing = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -heading);
    const parentRotation = new Quaternion().fromArray(g.nodes[locate("rig_CharRoot")].rotation).invert();
    const poses = rows.map((row, i) => {
      const x = row[0] - start[0] - ((end[0] - start[0]) * i) / frames;
      const z = row[2] - start[2] - ((end[2] - start[2]) * i) / frames;
      const p = new Vector3(x, row[1] - 98, z).applyQuaternion(facing).multiplyScalar(0.86);
      const rotations = names.map((_, j) => {
        const k = 3 + j * 3;
        return new Quaternion().setFromEuler(
          new Euler(row[k + 1] * radians, row[k] * radians, row[k + 2] * radians, "YXZ"),
        );
      });
      const world = new Map([[root, { delta: new Quaternion(), ...rest.get(root) }]]);
      const local = joints.map((j) => {
        const parent = world.get(j.parent);
        const delta = j.parent === root ? facing.clone() : parent.delta.clone();
        for (const src of j.sources) delta.multiply(rotations[names.indexOf(src)]);
        const q = delta.clone().multiply(j.q);
        world.set(j.node, { q, delta, p: j.offset.clone().applyQuaternion(parent.q).add(parent.p) });
        return parent.q.clone().invert().multiply(q).normalize();
      });
      // Lengthen the sagittal stride to match game speeds without speeding
      // up the performer's arm swing. Counter-rotate the ankle so its sole
      // keeps the captured orientation. Use the resulting pose for clearance.
      if (take !== "ID")
        for (const side of ["L", "R"]) {
          const index = (bone) => joints.findIndex((j) => j.node === locate("bip " + side + " " + bone));
          const hip = index("Thigh"),
            shin = index("Calf"),
            foot = index("Foot"),
            toe = index("Toe0");
          const joint = (i) => world.get(joints[i].node);
          const swing = (joint(foot).p.z - joint(hip).p.z + 5) * (take === "FR" ? -0.009 : -0.007);
          const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), swing);
          for (const i of [shin, foot, toe]) joint(i).p.sub(joint(hip).p).applyQuaternion(turn).add(joint(hip).p);
          joint(hip).q.premultiply(turn);
          joint(shin).q.premultiply(turn);
          for (const i of [hip, foot]) local[i].copy(world.get(joints[i].parent).q).invert().multiply(joint(i).q);
          joint(toe).p.copy(joints[toe].offset).applyQuaternion(joint(foot).q).add(joint(foot).p);
        }
      // Keep the captured hip bob. Limit ground penetration using the ankle
      // and ball of each target foot, with a little clearance for the sole.
      const floor = Math.min(
        ...["L", "R"].flatMap((side) =>
          ["Foot", "Toe0"].map((bone, k) => world.get(locate("bip " + side + " " + bone)).p.y - (k ? 1.4 : 8.6)),
        ),
      );
      p.y = Math.max(-floor, p.y - (take === "FR" ? 5 : 4));
      return { p, local };
    });
    const center = poses
      .slice(0, frames)
      .reduce((sum, f) => sum.add(f.p), new Vector3())
      .divideScalar(frames);
    center.y = 0;
    // Crossfade overlapping handles, then close with the exact first key.
    const keys = [];
    for (let i = 0; i < frames; i += 2) {
      const a = poses[i],
        b = poses[i + frames];
      const t = Math.min(1, i / 12),
        u = t * t * (3 - 2 * t);
      const p = (b ? b.p.clone().lerp(a.p, u) : a.p.clone())
        .sub(center)
        .add(rest.get(root).p)
        .applyQuaternion(parentRotation);
      const local = a.local.map((q, j) => (b ? b.local[j].clone().slerp(q, u) : q));
      keys.push({ p, local, time: i / 60 });
    }
    keys.push({ ...keys[0], time: frames / 60 });
    const input = attribute(
      Float32Array.from(keys, (k) => k.time),
      "SCALAR",
      5126,
      1,
      { min: [0], max: [Math.fround(frames / 60)] },
    );
    const clip = { name, channels: [], samplers: [], extras: { source: "100STYLE/Zombie_" + take } };
    function track(node, path, values) {
      const rotation = path === "rotation";
      const output = attribute(Float32Array.from(values), rotation ? "VEC4" : "VEC3", 5126, rotation ? 4 : 3);
      clip.channels.push({ target: { node, path }, sampler: clip.samplers.length });
      clip.samplers.push({ input, output });
    }
    track(
      root,
      "translation",
      keys.flatMap((k) => k.p.toArray()),
    );
    joints.forEach(({ node }, j) =>
      track(
        node,
        "rotation",
        keys.flatMap((k) => k.local[j].toArray()),
      ),
    );
    g.animations.push(clip);
  }
}
