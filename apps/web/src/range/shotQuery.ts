import { burnedThrough } from "./burnSurface";
import * as T from "three";

// Procedural builders merge adjacent primitives into long index buffers.
// Bounds over contiguous runs preserve authored groups, winding and face IDs.
const stride = 96 * 3;
function cluster(geometry: T.BufferGeometry) {
  const pos = geometry.attributes.position;
  const count = geometry.index?.count ?? pos.count;
  if (
    count < stride * 2 ||
    ("usage" in pos && pos.usage !== T.StaticDrawUsage && !geometry.userData.dentDepth)
  )
    return;
  const point = new T.Vector3(),
    boxes: T.Box3[] = [];
  for (let i = 0; i < count; i += stride) {
    const box = new T.Box3();
    const end = Math.min(count, i + stride);
    for (let j = i; j < end; j++) {
      point.fromBufferAttribute(
        pos,
        geometry.index ? geometry.index.getX(j) : j,
      );
      box.expandByPoint(point);
    }
    if(geometry.userData.dentDepth){
      box.min.z-=geometry.userData.dentDepth;
      box.max.z+=geometry.userData.dentDepth;
    }
    boxes.push(box);
  }
  return boxes;
}

// Most shot cost comes from testing objects *behind* the first solid surface.
// Sort lower bounds first, then ask Three for exact faces only until occluded.
// Keep zombie penetration and bespoke raycasters in the caller's separate pass.
export function shotQuery(objects: T.Object3D[], brush?: (ray:T.Raycaster, hit:T.Intersection)=>void) {
  const part = new T.Mesh<T.BufferGeometry, T.Material | T.Material[]>();
  const clusters = new Map<T.BufferGeometry, ReturnType<typeof cluster>>();
  const localRay = new T.Ray(),
    inverse = new T.Matrix4();
  const entries = objects.map((object) => {
    if (
      !(object instanceof T.Mesh) ||
      object instanceof T.SkinnedMesh ||
      object.raycast !==
        (object instanceof T.InstancedMesh
          ? T.InstancedMesh.prototype.raycast
          : T.Mesh.prototype.raycast) ||
      object.morphTargetInfluences
    )
      return { object };
    const geometry = object.geometry as T.BufferGeometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!clusters.has(geometry)) clusters.set(geometry, cluster(geometry));
    const batch = object instanceof T.InstancedMesh ? object : null;
    const boxes = Array.from(
      { length: batch?.instanceMatrix.count ?? 1 },
      (_, slot) => ({
        object,
        slot,
        batch,
        bounds: new T.Box3(),
        near: 0,
      }),
    );
    return {
      object,
      geometry,
      batch,
      boxes,
      // Broad phase for static instanced detail (e.g. vault glazing).
      // Reject entire batches before testing hundreds of local slabs.
      envelope: boxes.length >= 8 ? new T.Box3() : null,
      world: new T.Matrix4(),
      version: -1,
      count: -1,
    };
  });
  const matrix = new T.Matrix4(),
    point = new T.Vector3();
  type Candidate = NonNullable<(typeof entries)[number]["boxes"]>[number];
  const queue: Candidate[] = [];
  const scratch: T.Intersection[] = [];
  function refresh(entry: (typeof entries)[number]) {
    const { object, boxes, batch } = entry;
    if (!boxes || !entry.geometry?.boundingBox) return 0;
    const count = batch?.count ?? 1,
      version = batch?.instanceMatrix.version ?? 0;
    if (
      entry.version !== version ||
      entry.count !== count ||
      !entry.world.equals(object.matrixWorld)
    ) {
      entry.world.copy(object.matrixWorld);
      entry.count = count;
      entry.version = version;
      entry.envelope?.makeEmpty();
      for (let i = 0; i < count; i++) {
        if (batch) batch.getMatrixAt(i, matrix);
        boxes[i].bounds
          .copy(entry.geometry.boundingBox)
          .applyMatrix4(batch ? matrix.premultiply(entry.world) : entry.world);
        entry.envelope?.union(boxes[i].bounds);
      }
    }
    return count;
  }
  const query = (caster: T.Raycaster, hits: T.Intersection[]) => {
    // A round aimed at a station can pass through the lagoon. Other
    // cover still competes for the closest hit, including submerged props.
    const station = hits.some(
      (h) => h.object.userData.voteSide || h.object.userData.marketDial,
    );
    let limit = caster.far * caster.far;
    for (const entry of entries) {
      const { object, boxes } = entry;
      if (
        object.userData.broken ||
        (station && object.userData.lagoon) ||
        !caster.layers.test(object.layers)
      )
        continue;
      if (
        !boxes ||
        entry.geometry !== (object as T.Mesh).geometry ||
        !entry.geometry.boundingBox
      ) {
        caster.intersectObject(object, false, hits);
        continue;
      }
      const count = refresh(entry);
      if (
        !count ||
        (entry.envelope && !caster.ray.intersectsBox(entry.envelope))
      )
        continue;
      for (let i = 0; i < count; i++) {
        const item = boxes[i],
          box = item.bounds;
        if (!caster.ray.intersectBox(box, point)) continue;
        item.near = box.containsPoint(caster.ray.origin)
          ? 0
          : point.distanceToSquared(caster.ray.origin);
        if (item.near <= limit) queue.push(item);
      }
    }
    queue.sort((a, b) => a.near - b.near);
    let first: T.Intersection | undefined, leaves:T.Intersection|undefined;
    for (const { object, batch, slot, near } of queue) {
      if (near > limit) break;
      if (batch) {
        batch.getMatrixAt(slot, part.matrixWorld);
        part.matrixWorld.premultiply(batch.matrixWorld);
        part.material = batch.material;
        part.geometry = batch.geometry;
      }
      const mesh = batch ? part : object,
        g = mesh.geometry as T.BufferGeometry;
      const boxes = clusters.get(g);
      if (!boxes) mesh.raycast(caster, scratch);
      else {
        localRay
          .copy(caster.ray)
          .applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
        const { start, count } = g.drawRange;
        try {
          for (let i = 0; i < boxes.length; i++) {
            if (!localRay.intersectsBox(boxes[i])) continue;
            const lo = Math.max(start, i * stride),
              hi = Math.min(start + count, (i + 1) * stride);
            if (hi <= lo) continue;
            g.setDrawRange(lo, hi - lo);
            mesh.raycast(caster, scratch);
          }
        } finally {
          g.setDrawRange(start, count);
        }
      }
      for (const hit of scratch) {
        if (first && hit.distance >= first.distance) continue;
        if (object.userData.fabric?.open(hit.point)) continue;
        if (object.userData.wet && !object.userData.wet(hit.point)) continue;
        if (burnedThrough(object, slot, mesh.matrixWorld, hit.point)) continue;
        hit.object = object;
        if (batch) hit.instanceId = slot;
        if(object.userData.softLeaves){
          if(!leaves||hit.distance<leaves.distance)leaves=hit;
          continue;
        }
        first = hit;
        limit = hit.distance * hit.distance;
      }
      scratch.length = 0;
    }
    queue.length = 0;
    if(leaves && leaves.distance**2<=limit)brush?.(caster,leaves);
    if (first) hits.push(first);
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  };
  query.prepare = () => {
    for (const entry of entries) refresh(entry);
  };
  return query;
}

// Each removal swaps instance slots. Requery from the muzzle so a shot can
// never reuse the old slot or skip a solid object between panes.
export function throughGlass(
  ray: T.Raycaster,
  direct: T.Intersection[],
  trace: (r: T.Raycaster, h: T.Intersection[]) => T.Intersection[],
  strike: (hit: T.Intersection, damage: number) => boolean,
  damage: number,
) {
  const hits = trace(ray, direct.slice());
  for (let layer = 0; layer < 4 && damage >= 5; layer++) {
    const front = hits.find((h) => !h.object.userData.broken);
    if (!front?.object.userData.penetrable) break;
    if (!strike(Object.assign(front, { direction: ray.ray.direction }), damage))
      break;
    damage *= front.object.userData.fabric
      ? 0.96
      : front.object.userData.breakKind === "pane"
        ? 0.82
        : 0.68;
    hits.length = 0;
    hits.push(...direct);
    trace(ray, hits);
  }
  return { hits, damage };
}
