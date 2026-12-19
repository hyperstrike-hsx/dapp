import { infectedPhysics } from "./infectedPhysics";
import * as THREE from "three";
import type { ZombieModel } from "./zombieModels";
import type { ZombieKind } from "./hordeRules";

type Phase = "free" | "rising" | "chasing" | "attacking" | "dying" | "dead";
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;

// A separate pose layer. Save the unmodified mixer pose before applying the
// offsets. Three can skip writes to a track at rest or during a frozen death.
export function infectedMotion(model: ZombieModel) {
  const bone = model.bone;
  const torso = bone("bip Spine1"),
    spine = bone("bip Spine"),
    head = bone("bip Head"),
    jaw = bone("bip jaw");
  const sides = ["L", "R"].map((s) => ({
    clavicle: bone("bip " + s + " Clavicle"),
    arm: bone("bip " + s + " UpperArm"),
    elbow: bone("bip " + s + " Forearm"),
    hip: bone("bip " + s + " Thigh"),
    knee: bone("bip " + s + " Calf"),
    hand: bone("bip " + s + " Hand"),
    fingers: bone("bip " + s + " Finger1"),
    tips: bone("bip " + s + " Finger11"),
  }));
  const bases = [torso, spine, head, jaw, ...sides.flatMap((s) => Object.values(s))].map((joint) => ({
    joint,
    rotation: joint.quaternion.clone(),
  }));
  // Resolve named GLB correctives once. A bare arm or a covered scalp can
  // omit any channels it does not use without affecting the other variants.
  const driver = (part: string, key: string) => {
    const mesh = model.pieces.get(part)!;
    const target = mesh.morphTargetDictionary?.[key];
    return (value: number) => {
      if (target !== undefined) mesh.morphTargetInfluences![target] = value;
    };
  };
  const squint = driver("head", "squint"),
    snarl = driver("head", "snarl"),
    grimace = driver("head", "grimace");
  const breath = driver("trunk", "breath");
  const physics = infectedPhysics(model.pieces.get("trunk")!);
  const cloth = sides.map((s, i) => {
    const side = i ? "R" : "L";
    return {
      pull: driver("trunk", "reach" + side),
      bicep: driver("trunk", "elbow" + side),
      forearm: driver("arm" + i, "elbow"),
      thigh: driver("trunk", "knee" + side),
      calf: driver("leg" + i, "knee"),
    };
  });
  const restJaw = jaw.quaternion.clone();
  const feet = sides.map((side, i) => ({
    ...side,
    ankle: bone("bip " + (i ? "R" : "L") + " Foot"),
    pin: new THREE.Vector3(),
    load: 0,
    lastZ: 0,
    planted: false,
    trail: new THREE.Quaternion(),
  }));
  const hipAt = new THREE.Vector3(),
    kneeAt = new THREE.Vector3(),
    ankleAt = new THREE.Vector3(),
    goal = new THREE.Vector3();
  const axis = new THREE.Vector3(),
    pole = new THREE.Vector3(),
    solvedKnee = new THREE.Vector3();
  let stance = 0,
    chase = 0,
    focus = 0,
    turn = 0;
  let attackArm = 0,
    attackCount = 0;
  let attack: "rake" | "grab" | "hammer" | "bite" = "rake";
  let previousYaw = 0,
    first = true;
  // Rotate a joint in its parent's frame to move a child toward a world goal.
  function pointAt(joint: THREE.Bone, start: THREE.Vector3, end: THREE.Vector3, target: THREE.Vector3) {
    joint.parent!.getWorldQuaternion(frame).invert();
    armLine.subVectors(end, start).normalize().applyQuaternion(frame);
    aim.subVectors(target, start).normalize().applyQuaternion(frame);
    joint.quaternion.premultiply(rotate.setFromUnitVectors(armLine, aim));
  }
  // Pin a loaded foot briefly and solve the thigh and shin as a two-link
  // chain. The original knee defines the bend plane, including during a limp.
  function plantFoot(f: (typeof feet)[number], dt: number, weight: number, ground: number, scale: number) {
    ankleAt.setFromMatrixPosition(f.ankle.matrixWorld);
    const y = (ankleAt.y - ground) / scale;
    const z = local.copy(ankleAt).applyMatrix4(inverse).z;
    const contact = y < 0.119 && z <= f.lastZ + 0.003 && weight > 0.5 && dt < 0.1;
    f.lastZ = z;
    if (contact && !f.planted) {
      f.pin.copy(ankleAt);
      f.pin.y = ground + 0.101 * scale;
    }
    f.planted = contact;
    f.load = THREE.MathUtils.damp(f.load, contact ? 1 : 0, contact ? 31 : 23, dt);
    if (f.load < 0.015 || weight < 0.01) return;
    hipAt.setFromMatrixPosition(f.hip.matrixWorld);
    kneeAt.setFromMatrixPosition(f.knee.matrixWorld);
    goal
      .subVectors(f.pin, ankleAt)
      .clampLength(0, 0.085 * scale)
      .multiplyScalar(f.load * weight)
      .add(ankleAt);
    const upper = hipAt.distanceTo(kneeAt),
      lower = kneeAt.distanceTo(ankleAt);
    axis.subVectors(goal, hipAt);
    const reach = clamp(axis.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.0001);
    axis.normalize();
    const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
    pole.subVectors(kneeAt, hipAt);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    solvedKnee
      .copy(hipAt)
      .addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along)));
    pointAt(f.hip, hipAt, kneeAt, solvedKnee);
    f.hip.updateWorldMatrix(false, true);
    ankleAt.setFromMatrixPosition(f.ankle.matrixWorld);
    pointAt(f.knee, solvedKnee, ankleAt, goal);
  }
  // Settle individual links onto the range floor after the hips buckle.
  // Rotate about the parent joint so a ground contact preserves bone length.
  const linkStart = new THREE.Vector3(),
    linkEnd = new THREE.Vector3();
  function settle(joint: THREE.Bone, child: THREE.Bone, height: number, amount: number, bias = 0) {
    if (amount <= 0) return;
    linkStart.setFromMatrixPosition(joint.matrixWorld);
    linkEnd.setFromMatrixPosition(child.matrixWorld);
    goal.copy(linkEnd);
    goal.y = THREE.MathUtils.lerp(linkEnd.y, height, amount);
    if (bias) {
      aim.set(bias, 0, 0).applyQuaternion(model.object.parent?.quaternion ?? neutral);
      goal.addScaledVector(aim, amount);
    }
    pointAt(joint, linkStart, linkEnd, goal);
    joint.updateWorldMatrix(false, true);
  }
  const shots = Array.from({ length: 4 }, () => ({ age: 1, pitch: 0, yaw: 0, roll: 0, zone: "", side: 0, force: 0 }));
  let cursor = 0,
    time = 0,
    phaseSeed = 0,
    injury = -1,
    laid = false;
  const point = new THREE.Vector3(),
    local = new THREE.Vector3(),
    inverse = new THREE.Matrix4();
  const skeleton = model.pieces.get("trunk")!.skeleton;
  const aim = new THREE.Vector3(),
    armLine = new THREE.Vector3(),
    rotate = new THREE.Quaternion(),
    frame = new THREE.Quaternion(),
    neutral = new THREE.Quaternion();
  const restore = () => {
    if (laid) for (const { joint, rotation } of bases) joint.quaternion.copy(rotation);
    laid = false;
  };
  return {
    restore,
    settleClothing(dt: number) {
      model.surface.update(dt);
      physics.update(dt);
    },
    reset(quirk: number, kind: ZombieKind) {
      restore();
      cursor = attackCount = 0;
      attack = "rake";
      physics.reset();
      first = true;
      stance = chase = focus = turn = 0;
      for (const f of feet) {
        f.load = 0;
        f.planted = false;
        f.lastZ = 0;
      }
      for (const mesh of model.pieces.values()) mesh.morphTargetInfluences?.fill(0);
      time = 0;
      phaseSeed = quirk * 6.28;
      injury = -1;
      for (const shot of shots) shot.age = 1;
      model.surface.reset();
      model.surface.eyes.setRGB(
        ...((kind === "walker" ? [2.65, 1.63, 0.37] : kind === "runner" ? [4.2, 0.83, 0.09] : [4.8, 0.15, 0.035]) as [
          number,
          number,
          number,
        ]),
      );
      for (const piece of model.pieces.values()) piece.visible = true;
    },
    beginAttack(left: boolean, kind: ZombieKind) {
      attackArm = left ? 0 : 1;
      const style = (Math.floor(phaseSeed * 2) + attackCount++) % 3;
      const bite = !model.pieces.get("arm0")!.visible && !model.pieces.get("arm1")!.visible;
      attack = bite
        ? "bite"
        : kind === "brute"
          ? "hammer"
          : kind === "runner"
            ? "grab"
            : style === 0
              ? "hammer"
              : style === 1
                ? "rake"
                : "grab";
    },
    // Convert the impact to bind coordinates with the same joint that owns
    // the proxy. The fragment program compares this to pre-skin positions.
    impact(
      joint: THREE.Bone,
      zone: string,
      side: number,
      world: THREE.Vector3,
      dir: THREE.Vector3,
      facing: number,
      power: number,
    ) {
      const index = skeleton.bones.indexOf(joint);
      if (index >= 0) {
        inverse.multiplyMatrices(joint.matrixWorld, skeleton.boneInverses[index]).invert();
        point.copy(world).applyMatrix4(inverse);
        model.surface.mark(point, clamp(4.5 + power * 0.055, 5, 10));
      }
      if (zone === "leg") injury = side;
      const s = shots[cursor++ % shots.length];
      const lateral = dir.x * Math.cos(facing) - dir.z * Math.sin(facing);
      const longitudinal = dir.x * Math.sin(facing) + dir.z * Math.cos(facing);
      const offset = local.copy(world).sub(torso.getWorldPosition(point));
      const lever = clamp(4 * (offset.x * Math.cos(facing) - offset.z * Math.sin(facing)), -1, 1);
      s.age = 0;
      s.zone = zone;
      s.side = side;
      s.force = clamp(0.24 + power / 72, 0.35, 1.34);
      s.pitch = longitudinal * s.force;
      s.roll = -lateral * s.force;
      s.yaw = (lateral * 0.3 - lever * longitudinal) * s.force;
    },
    apply(dt: number, phase: Phase, timer: number, kind: ZombieKind, fall: number, distance = 3, bearing = 0) {
      for (const { joint, rotation } of bases) rotation.copy(joint.quaternion);
      laid = true;
      time += dt;
      const step = time * (kind === "runner" ? 9.4 : 5.1) + phaseSeed;

      const lunge = phase === "attacking" ? Math.exp(-((timer - 0.33) ** 2) / 0.024) : 0;
      const alive = phase !== "dying" && phase !== "dead";
      let flinch = 0;
      if (phase === "chasing" || phase === "attacking" || phase === "rising") {
        // Local X runs up the spine. Local Z folds the body forward.
        const heave = phase === "rising" ? 1 - smooth(timer, 0.6, 1.32) : 0;

        const actor = model.object.parent;
        const yaw = actor?.rotation.y ?? 0;
        const angle = yaw - previousYaw;
        const yawRate = first ? 0 : Math.atan2(Math.sin(angle), Math.cos(angle)) / Math.max(dt, 0.001);
        turn = THREE.MathUtils.damp(turn, clamp(yawRate, -3, 3), 9, dt);
        previousYaw = yaw;
        const chasing = phase === "chasing";
        chase = THREE.MathUtils.damp(chase, chasing ? 1 : 0, chasing ? 11 : 21, dt);
        focus = THREE.MathUtils.damp(focus, (1 - smooth(distance, 1.3, 5.6)) * (chasing ? 1 : 0), 8, dt);
        model.object.updateWorldMatrix(true, true);
        const scale = actor?.scale.y ?? 1;
        if (actor) inverse.copy(actor.matrixWorld).invert();
        else inverse.identity();
        const ground = actor?.position.y ?? 0;
        const stride =
          local.setFromMatrixPosition(feet[0].ankle.matrixWorld).applyMatrix4(inverse).z -
          point.setFromMatrixPosition(feet[1].ankle.matrixWorld).applyMatrix4(inverse).z;
        stance = THREE.MathUtils.damp(stance, clamp(stride * 2, -1, 1), 16, dt);
        const gait = chase;
        const tired = injury >= 0 ? 0.1 : 0;
        const stumble = Math.pow(Math.max(0, Math.sin(time * 1.76 + phaseSeed)), 9) * gait;
        const lead = Math.sin(phaseSeed) > 0.05 ? 1 : -1;
        const coil = phase === "attacking" ? Math.exp(-((timer - 0.16) ** 2) / 0.008) : 0;
        // Preserve the same contact time for each strike, but vary the arc,
        // counterweight and recovery. The lost-arm case leads with the jaw.
        const arc = phase === "attacking" ? smooth(timer, 0.045, 0.23) * (1 - smooth(timer, 0.4, 0.73)) : 0;
        const through = smooth(timer, 0.21, 0.53),
          bias = attackArm === 0 ? 1 : -1;
        const hammer = attack === "hammer",
          grab = attack === "grab",
          bite = attack === "bite";
        torso.rotateX(arc * bias * (grab ? -0.11 : hammer ? 0.12 : 0.19) * (1 - 2 * through));
        spine.rotateZ(arc * (bite ? 0.28 : grab ? 0.085 : hammer ? -0.081 : 0));
        head.rotateZ(arc * (bite ? -0.24 : hammer ? 0.077 : 0));
        spine.rotateZ(0.18 * heave + 0.105 * lunge - 0.066 * coil + 0.072 * stumble + tired + 0.035 * gait);
        torso.rotateX(0.092 * stance * gait + 0.044 * turn + 0.06 * heave);
        torso.rotateY(0.044 * lead * gait + 0.038 * stance * gait + 0.05 * stumble * lead);
        head.rotateX(clamp(bearing, -0.55, 0.55) * 0.76 - 0.041 * turn + 0.054 * Math.sin(0.51 * step));
        head.rotateY(0.064 * Math.cos(step * 0.43) - 0.08 * lead * stumble);
        head.rotateZ(-0.046 * stance * gait - 0.145 * lunge + 0.034 * coil);
        // Preserve the clip timing with a restrained jaw range. The lower
        // teeth now follow the mandible fully instead of stretching the lip.
        jaw.quaternion.slerp(restJaw, 0.66);
        jaw.rotateZ(0.044 + 0.034 * Math.sin(step * 0.85) + 0.156 * lunge);
        // The source walk has a very pronounced fixed head tilt. Partially
        // right the skull towards world up as the infected catches sight of us.
        head.parent!.getWorldQuaternion(frame).invert();
        aim.set(0, 1, 0).applyQuaternion(frame);
        armLine.set(1, 0, 0).applyQuaternion(head.quaternion);
        rotate.setFromUnitVectors(armLine, aim).slerp(neutral, 0.45 + 0.26 * Math.cos(phaseSeed));
        head.quaternion.premultiply(rotate);
        model.object.updateWorldMatrix(true, true);
        for (let i = 0; i < 2; i++) {
          const side = feet[i],
            sign = i === 0 ? 1 : -1;
          const { arm, hand, elbow, clavicle } = side;
          const leading = lead === sign;
          const reach = focus * (leading ? 1 : 0.48) + gait * (leading ? 0.19 : 0.035);
          // Keep the source arm swing. A shoulder reaches only as the target
          // comes within a few strides. The weak arm trails and counterbalances.
          clavicle.rotateY(sign * (reach * 0.12 + turn * 0.026));
          clavicle.rotateZ(-sign * (0.09 * reach + 0.046 * stance * gait));
          clavicle.updateWorldMatrix(false, true);
          if (gait > 0.001) {
            arm.parent!.getWorldQuaternion(frame).invert();
            armLine
              .setFromMatrixPosition(hand.matrixWorld)
              .sub(point.setFromMatrixPosition(arm.matrixWorld))
              .normalize()
              .applyQuaternion(frame);
            aim
              .set(0.22 * sign + 0.07 * turn, leading ? -0.09 + 0.3 * focus : -0.86 + 0.84 * focus, 1)
              .normalize()
              .applyQuaternion(actor?.quaternion ?? neutral)
              .applyQuaternion(frame);
            rotate.setFromUnitVectors(armLine, aim).slerp(neutral, 1 - clamp(0.19 * gait + 0.54 * reach, 0, 0.79));
            arm.quaternion.premultiply(rotate);
          }
          if (arc > 0) {
            const striking = i === attackArm;
            arm.parent!.getWorldQuaternion(frame).invert();
            armLine
              .setFromMatrixPosition(hand.matrixWorld)
              .sub(point.setFromMatrixPosition(arm.matrixWorld))
              .normalize()
              .applyQuaternion(frame);
            if (bite) aim.set(sign * 0.44, -0.91, -0.21);
            else if (grab) aim.set(sign * (0.62 - 0.66 * through), striking ? 0.34 : 0.08, 1);
            else if (!striking) aim.set(sign * 0.52, -0.69, 0.13);
            else if (hammer) aim.set(sign * 0.25, 1.63 - 3.13 * through, 0.78);
            else aim.set(sign * (1.16 - 2.37 * through), 0.04 + 0.17 * lunge, 1);
            aim
              .normalize()
              .applyQuaternion(actor?.quaternion ?? neutral)
              .applyQuaternion(frame);
            const influence = arc * (bite ? 0.64 : grab ? 0.69 : hammer && striking ? 0.74 : 0.39);
            arm.quaternion.premultiply(rotate.setFromUnitVectors(armLine, aim).slerp(neutral, 1 - influence));
            hand.rotateY(sign * arc * (grab ? 0.16 : -0.12));
          }
          arm.rotateZ(-sign * (heave * 0.32 + stance * 0.05 * gait));
          const curl = 0.055 + 0.052 * Math.cos(step * 0.61 + sign) + 0.21 * lunge + 0.085 * reach;
          side.fingers.rotateZ(curl);
          side.tips.rotateZ(curl * 0.83);
          hand.rotateX(0.12 * Math.sin(step * 0.62 + sign) + 0.22 * sign * reach);
          elbow.rotateZ(sign * (0.094 * stance * gait + 0.092 * stumble - 0.058 * reach));
          if (!first) hand.quaternion.slerp(side.trail, Math.exp(-dt * (phase === "attacking" ? 31 : 17)));
          side.trail.copy(hand.quaternion);
          plantFoot(side, dt, gait, ground, scale);
        }
        first = false;
      }
      for (const shot of shots) {
        if (shot.age >= 0.72) continue;
        shot.age += dt;
        const t = shot.age;
        const wave = (delay: number) => {
          const a = Math.max(0, t - delay);
          return Math.sin(17 * a) * Math.exp(-8.1 * a) * 1.95;
        };
        const kick = wave(0),
          lag = wave(0.049),
          skull = shot.zone === "head";
        flinch = Math.max(flinch, Math.max(0, kick) * shot.force * (skull ? 1 : 0.54));
        torso.rotateZ(0.34 * shot.pitch * kick);
        torso.rotateY(0.28 * shot.roll * kick);
        torso.rotateX(0.38 * shot.yaw * kick);
        spine.rotateZ(0.15 * shot.pitch * lag);
        head.rotateZ(shot.pitch * (skull ? 0.64 * kick : 0.24 * lag));
        head.rotateY((shot.roll * 0.46 + shot.yaw * 0.21) * lag);
        head.rotateX(shot.yaw * 0.39 * lag);
        if (shot.side >= 0) {
          const side = sides[shot.side],
            sign = shot.side === 0 ? 1 : -1;
          if (shot.zone === "leg") {
            side.knee.rotateZ(0.51 * shot.force * kick);
            side.hip.rotateZ(-0.32 * shot.force * lag);
          } else {
            side.arm.rotateY(0.48 * shot.force * kick * sign);
            side.elbow.rotateZ(-0.49 * shot.force * lag * sign);
          }
        }
      }
      if (phase === "dying") {
        const fold = smooth(timer, 0, 0.26) * (1 - 0.84 * smooth(timer, 0.26, 0.68));
        const relax = smooth(timer, 0.18, 0.77);
        for (let i = 0; i < 2; i++) {
          const side = sides[i],
            sign = i ? 1 : -1;
          const bend = fold * (i === injury ? 1.28 : 0.76) + relax * (i ? 0.19 : 0.36);
          side.hip.rotateZ(bend * 0.56);
          side.knee.rotateZ(-bend);
          side.arm.rotateY(sign * 0.48 * relax);
          side.elbow.rotateZ(sign * 0.38 * relax);
        }
        spine.rotateZ(0.29 * fold);
        torso.rotateX(0.24 * Math.sin(phaseSeed) * relax);
        head.rotateZ(0.25 * fall * fold);
        head.rotateY(0.39 * relax * Math.cos(phaseSeed));
        jaw.quaternion.slerp(restJaw, 0.54);
        jaw.rotateZ(0.14 * relax);
        model.object.updateWorldMatrix(true, true);
        const scale = model.object.parent?.scale.y ?? 1;
        const contact = smooth(timer, 0.39, 0.74);
        settle(torso, head, 0.131 * scale, contact);
        for (let i = 0; i < feet.length; i++) {
          const side = feet[i],
            sign = i === 0 ? 1 : -1;
          const delay = 0.052 * sign * Math.sin(phaseSeed);
          const slide = smooth(timer, 0.29 + delay, 0.69 + delay);
          const spread = sign * (0.09 + 0.055 * Math.cos(phaseSeed + i)) * scale;
          settle(side.hip, side.knee, (0.085 + 0.078 * (i === injury ? 0 : 1)) * scale, slide, spread * 0.46);
          settle(side.knee, side.ankle, 0.079 * scale, contact);
          settle(side.arm, side.elbow, 0.078 * scale, smooth(timer, 0.34 + delay, 0.73 + delay), spread);
          settle(side.elbow, side.hand, 0.052 * scale, smooth(timer, 0.49 + delay, 0.75 + delay), spread * 0.64);
        }
      }
      const twitch = clamp(flinch, 0, 1);
      const blink = Math.exp(-(Math.sin(time * 1.07 + phaseSeed) ** 2) / 0.004);
      const lid = alive ? Math.min(0.95, 0.06 + 0.83 * blink + 0.78 * twitch + 0.16 * lunge) : 0.63;
      squint(lid);
      // Small, quick gaze shifts settle on the forward axis before a swipe.
      const dart = Math.tanh(6 * Math.sin(time * 2.7 + phaseSeed));
      model.surface.gaze.set(
        alive ? (0.12 * dart + 0.08 * Math.sin(step * 0.47)) * (1 - lunge) : 0,
        alive ? 0.09 * Math.cos(step * 0.58) + 0.29 * twitch : 0.35,
        smooth(lid, 0.26, 0.88),
      );
      snarl(alive ? Math.min(1, 0.28 + 0.21 * Math.sin(step * 0.54) + 0.64 * lunge + 0.41 * twitch) : 0);
      grimace(alive ? 0.41 * Math.sin(step * 0.37) + 0.46 * twitch : 0);
      if (alive) jaw.rotateZ(0.068 * twitch);
      breath(alive ? 0.49 + 0.39 * Math.sin(time * (kind === "runner" ? 5.1 : 2.86) + phaseSeed) + 0.12 * lunge : 0);

      for (let i = 0; i < 2; i++) {
        const side = sides[i],
          fabric = cloth[i];
        // The elbow and knee hinges have near-zero rest rotation. Follow
        // the actual bend so wrinkles stay in phase through crossfades.
        const bend = clamp(
          1.48 * Math.hypot(side.elbow.quaternion.x, side.elbow.quaternion.y, side.elbow.quaternion.z),
          0,
          1,
        );
        const fold = clamp(
          1.71 * Math.hypot(side.knee.quaternion.x, side.knee.quaternion.y, side.knee.quaternion.z),
          0,
          1,
        );
        armLine.set(1, 0, 0).applyQuaternion(side.arm.quaternion).applyQuaternion(side.arm.parent!.quaternion);
        fabric.pull(alive ? clamp(0.19 + 0.76 * armLine.y + 0.23 * lunge, 0, 1) : 0);
        fabric.bicep(bend);
        fabric.forearm(bend);
        fabric.thigh(fold);
        fabric.calf(fold);
      }
      model.surface.update(dt);
      physics.update(dt);
    },
  };
}

// Detached pieces retain the exact posed vertices at the moment of impact.
// Snapshot joint matrices into an independent skeleton, then move the whole
// section as a short rigid body. No geometry copies or per-frame CPU skinning.
export function detachedParts(group: THREE.Group, capacity = 12) {
  const pivot = new THREE.Vector3(),
    end = new THREE.Vector3(),
    axis = new THREE.Vector3(),
    floorAxis = new THREE.Vector3(),
    turn = new THREE.Quaternion();
  const shift = new THREE.Matrix4(),
    identity = new THREE.Matrix4(),
    upright = new THREE.Quaternion();
  const pieces = Array.from({ length: capacity }, () => ({
    mesh: null as THREE.SkinnedMesh | null,
    life: 0,
    velocity: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    axis: new THREE.Vector3(),
    radius: 0,
    half: 0,
  }));
  let next = 0;
  function prepare(model: ZombieModel) {
    const src = model.pieces.get("head")!;
    for (const p of pieces) {
      if (p.mesh) continue;
      const mesh = new THREE.SkinnedMesh(src.geometry, src.material);
      mesh.name = "Detached section";
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.bindMode = THREE.DetachedBindMode;
      mesh.bind(new THREE.Skeleton(src.skeleton.bones.map(() => new THREE.Bone())), identity);
      group.add(mesh);
      p.mesh = mesh;
    }
  }
  return {
    prepare,
    release(
      model: ZombieModel,
      id: string,
      from: THREE.Bone,
      to: THREE.Bone | null,
      direction: THREE.Vector3,
      power: number,
      scale: number,
    ) {
      const source = model.pieces.get(id);
      if (!source?.visible) return false;
      const p = pieces[next++ % capacity],
        mesh = p.mesh!;
      from.getWorldPosition(pivot);
      if (to) {
        to.getWorldPosition(end);
        p.axis.subVectors(end, pivot).normalize();
        end.addScaledVector(p.axis, (id.startsWith("arm") ? 0.123 : 0.063) * scale);
        p.half = 0.5 * pivot.distanceTo(end);
        pivot.lerp(end, 0.5);
      } else {
        p.axis.set(0, 1, 0);
        p.half = 0;
        pivot.addScaledVector(axis.setFromMatrixColumn(from.matrixWorld, 0).normalize(), 0.104 * scale);
      }
      mesh.position.copy(pivot);
      mesh.scale.setScalar(1);
      mesh.quaternion.identity();
      mesh.geometry = source.geometry;
      // GLTFLoader supplies named channels on the mesh. Keep those names
      // and freeze the current expression, loose hair and wrinkle weights.
      mesh.morphTargetDictionary = source.morphTargetDictionary;
      mesh.morphTargetInfluences = source.morphTargetInfluences?.slice();
      mesh.material = source.material;
      shift.makeTranslation(-pivot.x, -pivot.y, -pivot.z);
      source.skeleton.bones.forEach((joint, i) => {
        mesh.skeleton.bones[i].matrixWorld.multiplyMatrices(shift, joint.matrixWorld);
        mesh.skeleton.boneInverses[i].copy(source.skeleton.boneInverses[i]);
      });
      p.velocity.copy(direction).multiplyScalar(clamp(1.45 + power * 0.013, 1.7, 4.7));
      p.velocity.y += 1.36 + Math.random() * 0.81;
      p.spin.set(4 + Math.random() * 5, Math.random() * 8 - 4, Math.random() * 12 - 6);
      p.radius = (to ? 0.061 : 0.105) * scale;
      p.life = 4.5;
      source.visible = false;
      mesh.visible = true;
      return true;
    },
    update(dt: number) {
      for (const p of pieces) {
        const mesh = p.mesh;
        if (!mesh || !mesh.visible) continue;
        p.life -= dt;
        if (p.life <= 0) {
          mesh.visible = false;
          continue;
        }
        mesh.scale.setScalar(smooth(p.life, 0, 0.47));
        p.velocity.y -= 9.81 * dt;
        mesh.position.addScaledVector(p.velocity, dt);
        const speed = p.spin.length();
        if (speed > 0.001)
          mesh.quaternion.premultiply(turn.setFromAxisAngle(axis.copy(p.spin).normalize(), speed * dt));
        axis.copy(p.axis).applyQuaternion(mesh.quaternion);
        const y = p.radius + p.half * Math.abs(axis.y);
        if (mesh.position.y < y) {
          if (p.half > 0) {
            floorAxis.copy(axis).setY(0);
            if (floorAxis.lengthSq() > 0.0001)
              mesh.quaternion.premultiply(
                turn.setFromUnitVectors(axis, floorAxis.normalize()).slerp(upright, Math.exp(-dt * 17)),
              );
          }
          mesh.position.y = y;
          p.velocity.y = Math.abs(p.velocity.y) * 0.28;
          if (p.velocity.y < 0.28) p.velocity.y = 0;
          p.velocity.multiplyScalar(Math.exp(-dt * 7));
          p.spin.multiplyScalar(Math.exp(-dt * 11));
        }
      }
    },
    reset() {
      for (const p of pieces) if (p.mesh) p.mesh.visible = false;
    },
    dispose() {
      for (const p of pieces)
        if (p.mesh) {
          p.mesh.skeleton.dispose();
          p.mesh.removeFromParent();
        }
    },
  };
}
