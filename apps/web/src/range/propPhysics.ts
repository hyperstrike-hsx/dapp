import { Body, Box, Plane, Vec3, World, SAPBroadphase } from "cannon-es";
import * as T from "three";
import { moveFootprint } from "./solids";

type StackItem = {
  parts: T.InstancedMesh[];
  slot: number;
  bounds: T.Box3;
  body?: Body;
  offset?: T.Matrix4;
};

const overlap = (a: T.Box3, b: T.Box3, margin = -0.008) =>
  a.max.x + margin > b.min.x &&
  a.min.x - margin < b.max.x &&
  a.max.z + margin > b.min.z &&
  a.min.z - margin < b.max.z;

// The instance matrices of all material passes of a prop share one origin.
// Only wake the neighbourhood of a failed support. Scenery stays out of the
// solver, as do instanced trees, animated vehicles and attached fixtures.
export function propPhysics(high: boolean) {
  const world = new World({ gravity: new Vec3(0, -9.81, 0), allowSleep: true });
  world.broadphase = new SAPBroadphase(world);
  world.defaultContactMaterial.friction = 0.56;
  world.defaultContactMaterial.restitution = 0.065;
  const floor = new Body({ shape: new Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  const items = new Set<StackItem>(),
    awake = new Set<StackItem>();
  const slots = new Map<T.InstancedMesh, StackItem[]>();
  const pending = new Set<StackItem>();
  const instance = new T.Matrix4(),
    local = new T.Matrix4(),
    pose = new T.Matrix4();
  const centre = new T.Vector3(),
    span = new T.Vector3(),
    turn = new T.Quaternion();
  const scale = new T.Vector3(1, 1, 1);
  const box = new T.Box3();
  const budget = high ? 40 : 22;

  function track(parts: T.InstancedMesh[]) {
    const mesh = parts[0];
    if (slots.has(mesh)) return;
    mesh.updateWorldMatrix(true, false);
    const volume = new T.Box3();
    for (const part of parts) {
      part.userData.cargo = true;
      if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
      volume.union(part.geometry.boundingBox!);
    }
    const list: StackItem[] = [];
    slots.set(mesh, list);
    for (let slot = 0; slot < mesh.count; slot++) {
      mesh.getMatrixAt(slot, instance);
      const bounds = volume
        .clone()
        .applyMatrix4(instance.premultiply(mesh.matrixWorld));
      const item = { parts, slot, bounds };
      list.push(item);
      if (bounds.min.y > -1 && bounds.min.y < 10 && bounds.max.y > 0)
        items.add(item);
    }
  }

  function supportLost(bounds: T.Box3) {
    // A tower may include several kinds of props in different draw batches.
    const queue = [bounds];
    for (const base of queue) {
      for (const item of items) {
        const b = item.bounds;
        if (
          b.min.y < 0.025 ||
          pending.has(item) ||
          awake.has(item) ||
          b.min.y < base.max.y - 0.1 ||
          b.min.y > base.max.y + 0.09 ||
          !overlap(base, b)
        )
          continue;
        pending.add(item);
        queue.push(b);
      }
    }
  }

  function remove(mesh: T.InstancedMesh, slot: number) {
    const list = slots.get(mesh),
      item = list?.[slot];
    if (!item || !list) return;
    items.delete(item);
    pending.delete(item);
    awake.delete(item);
    if (item.body) world.removeBody(item.body);
    const last = list.pop()!;
    if (slot < list.length) {
      list[slot] = last;
      last.slot = slot;
    }
    supportLost(item.bounds);
  }

  function bodyFor(item: StackItem) {
    if (item.body) return item.body;
    const mesh = item.parts[0];
    mesh.getMatrixAt(item.slot, instance);
    instance.premultiply(mesh.matrixWorld);
    box.makeEmpty();
    for (const part of item.parts) box.union(part.geometry.boundingBox!);
    box.getCenter(centre).applyMatrix4(instance);
    box
      .getSize(span)
      .multiply(scale.setFromMatrixScale(instance))
      .multiplyScalar(0.495);
    turn.setFromRotationMatrix(pose.extractRotation(instance));
    const body = new Body({
      shape: new Box(
        new Vec3(
          Math.max(0.012, span.x),
          Math.max(0.012, span.y),
          Math.max(0.012, span.z),
        ),
      ),
      angularDamping: 0.44,
      sleepTimeLimit: 0.36,
      sleepSpeedLimit: 0.12,
    });
    body.position.set(centre.x, centre.y, centre.z);
    body.quaternion.set(turn.x, turn.y, turn.z, turn.w);
    item.offset = pose
      .compose(centre, turn, scale.setScalar(1))
      .invert()
      .multiply(instance)
      .clone();
    world.addBody(body);
    return (item.body = body);
  }

  // Thrown weapons share the slab and gravity with cargo. Static architecture
  // is represented by the same occupancy survey as player movement.
  type Drop = {
    body: Body;
    model: T.Group;
    centre: T.Vector3;
    blocked: (x: number, z: number) => boolean;
    quiet: number;
  };
  const drops = new Set<Drop>();
  function toss(
    model: T.Group,
    velocity: T.Vector3,
    blocked: (x: number, z: number) => boolean,
  ) {
    const rotation = model.quaternion.clone();
    model.quaternion.identity();
    box.setFromObject(model, true);
    const pivot = box.getCenter(new T.Vector3()).sub(model.position);
    model.quaternion.copy(rotation);
    box.getSize(span).multiplyScalar(0.5);
    const body = new Body({
      mass: 3,
      shape: new Box(new Vec3(span.x, span.y, span.z)),
      angularDamping: 0.35,
      sleepTimeLimit: 0.25,
      sleepSpeedLimit: 0.13,
    });
    centre.copy(pivot).applyQuaternion(rotation).add(model.position);
    body.position.set(centre.x, Math.max(0.22, centre.y), centre.z);
    body.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    body.velocity.set(velocity.x, velocity.y, velocity.z);
    body.angularVelocity.set(velocity.x * 0.58, 2.4, velocity.z * 0.58);
    world.addBody(body);
    world.hasActiveBodies = true;
    const item = { body, model, centre: pivot, blocked, quiet: 0 };
    drops.add(item);
    return {
      resting: () => body.sleepState === Body.SLEEPING,
      remove: () => {
        drops.delete(item);
        world.removeBody(body);
      },
    };
  }
  function update(dt: number) {
    if (!pending.size && !awake.size && !drops.size) return false;
    if (!pending.size && !awake.size && !world.hasActiveBodies) return false;
    for (const item of pending) {
      if (awake.size >= budget) break;
      pending.delete(item);
      const body = bodyFor(item);
      item.bounds.getSize(span);
      body.mass = T.MathUtils.clamp(span.x * span.y * span.z * 68, 0.3, 80);
      body.type = Body.DYNAMIC;
      body.updateMassProperties();
      body.wakeUp();
      awake.add(item);
      for (const other of items) {
        if (
          other !== item &&
          !pending.has(other) &&
          overlap(item.bounds, other.bounds, 0.45) &&
          other.bounds.min.y < item.bounds.max.y
        )
          bodyFor(other);
      }
    }
    world.step(1 / 90, Math.min(0.05, dt), 5);
    for (const item of drops) {
      const { body, model, centre: pivot, blocked } = item;
      // Long, narrow boxes can rock on one corner long after their centre
      // stops travelling. Require actual floor contact before damping it.
      if (body.sleepState !== Body.SLEEPING) {
        body.updateAABB();
        const quiet =
          body.aabb.lowerBound.y < 0.003 &&
          body.velocity.lengthSquared() < 0.05 &&
          body.angularVelocity.lengthSquared() < 0.45;
        item.quiet = quiet ? item.quiet + dt : 0;
        if (item.quiet > 0.2) body.sleep();
      }
      const { x, z } = body.position;
      if (blocked(x, z)) {
        body.position.x = body.previousPosition.x;
        body.position.z = body.previousPosition.z;
        body.velocity.x *= -0.18;
        body.velocity.z *= -0.18;
        body.aabbNeedsUpdate = true;
      }
      model.quaternion.copy(body.quaternion);
      model.position
        .copy(body.position)
        .sub(centre.copy(pivot).applyQuaternion(model.quaternion));
    }
    let settled = false;
    for (const item of awake) {
      const body = item.body!;
      centre.copy(body.position);
      turn.copy(body.quaternion);
      pose.compose(centre, turn, scale.setScalar(1)).multiply(item.offset!);
      item.bounds.makeEmpty();
      for (const part of item.parts) {
        local.copy(part.matrixWorld).invert().multiply(pose);
        part.setMatrixAt(item.slot, local);
        part.instanceMatrix.needsUpdate = true;
        part.boundingSphere = part.boundingBox = null;
        item.bounds.union(
          box.copy(part.geometry.boundingBox!).applyMatrix4(pose),
        );
      }
      const asleep = body.sleepState === Body.SLEEPING;
      if (asleep) {
        awake.delete(item);
        body.type = Body.STATIC;
        body.mass = 0;
        body.updateMassProperties();
        settled = true;
      }
      for (const part of item.parts)
        moveFootprint(part, item.slot, item.bounds);
    }
    // Discard isolated contact islands after settling. The next disturbance
    // reconstructs colliders from the new rest poses.
    if (settled && !awake.size && !pending.size) {
      for (const item of items)
        if (item.body) {
          world.removeBody(item.body);
          item.body = undefined;
        }
    }
    return settled;
  }
  return { track, remove, update, supportLost, toss };
}
