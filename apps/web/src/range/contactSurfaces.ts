import * as T from "three";
import { Body, type World } from "cannon-es";

type Axis = "x" | "y" | "z";
type Face = {
  axis: Axis;
  side: number;
  level: number;
  bounds: T.Box3;
  source: T.Mesh;
  diagonal?: T.Vector3;
};
const fields = new WeakMap<T.Scene, ReturnType<typeof survey>>();
const cell = (x: number, z: number) =>
  Math.floor(x / 3) * 65536 + Math.floor(z / 3);

// Extract finite rectangular faces, never a building's enclosing box. In
// particular, merged walls retain their doorways and open window reveals.
function survey(scene: T.Scene) {
  const cells = new Map<number, Face[]>(),
    seen = new Set<string>();
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    d = new T.Vector3();
  const bounds = new T.Box3(),
    size = new T.Vector3(),
    matrix = new T.Matrix4();
  const normal = new T.Vector3(),
    edge = new T.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverseVisible((mesh) => {
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.SkinnedMesh) return;
    const u = mesh.userData,
      g = mesh.geometry,
      pos = g.attributes.position,
      ix = g.index;
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (
      !pos ||
      !m ||
      u.cargo ||
      u.fragile ||
      u.hazard ||
      u.breakKind ||
      u.fixtureKind ||
      u.fabric ||
      u.animal ||
      u.water ||
      u.softLeaves ||
      g.attributes.treeVary ||
      m.transparent ||
      !m.depthWrite ||
      m.alphaTest ||
      m.isShaderMaterial ||
      m.polygonOffset ||
      m.userData.fixtureKind
    )
      return;
    const batch = mesh instanceof T.InstancedMesh ? mesh : null;
    if (batch && batch.instanceMatrix.usage === T.DynamicDrawUsage) return;
    const count = ix?.count ?? pos.count;
    const vertex = (v: T.Vector3, i: number) =>
      v.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(matrix);
    for (let slot = 0; slot < (batch?.count ?? 1); slot++) {
      if (batch) {
        batch.getMatrixAt(slot, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      if (!g.boundingBox) g.computeBoundingBox();
      bounds.copy(g.boundingBox!).applyMatrix4(matrix);
      if (
        bounds.min.y > 8 ||
        bounds.max.y < 0.015 ||
        bounds.min.x > 24 ||
        bounds.max.x < -24 ||
        bounds.min.z > 22 ||
        bounds.max.z < -44
      )
        continue;
      bounds.getSize(size);
      if (size.x * size.z + size.y * (size.x + size.z) < 0.09) continue;
      for (let i = 0; i + 5 < count; i += 6) {
        vertex(a, i);
        vertex(b, i + 1);
        vertex(c, i + 2);
        normal.subVectors(b, a).cross(edge.subVectors(c, a));
        if (normal.lengthSq() < 0.008) continue;
        normal.normalize();
        const axis: Axis =
          Math.abs(normal.y) > 0.99999
            ? "y"
            : Math.abs(normal.x) > 0.99999
              ? "x"
              : "z";
        const angled = Math.abs(normal[axis]) < 0.99999;
        if (angled && Math.abs(normal.y) > 0.00001) continue;
        bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
        bounds.getSize(size);
        if (
          (!angled && size[axis] > 0.0001) ||
          bounds.max.y < 0.015 ||
          bounds.min.y > 8
        )
          continue;
        // The second triangle must complete the same rectangle.
        let mask = 0;
        for (let j = 0; j < 6; j++) {
          vertex(d, i + j);
          if (angled) {
            // Vertical quads can be turned about Y. Project into the
            // horizontal edge and retain their real collision normal.
            const along = (d.x - a.x) * normal.z - (d.z - a.z) * normal.x;
            const width = Math.hypot(size.x, size.z);
            if (
              Math.abs(normal.dot(d) - normal.dot(a)) > 0.0001 ||
              (Math.abs(along) > 0.0001 &&
                Math.abs(Math.abs(along) - width) > 0.0001) ||
              (d.y !== bounds.min.y && d.y !== bounds.max.y) ||
              !bounds.containsPoint(d)
            ) {
              mask = 0;
              break;
            }
            mask |=
              1 <<
              ((d.y === bounds.min.y ? 0 : 1) +
                (Math.abs(along) < 0.0001 ? 0 : 2));
            continue;
          }
          if (!bounds.containsPoint(d)) {
            mask = 0;
            break;
          }
          const u = axis === "x" ? "y" : "x",
            v = axis === "z" ? "y" : "z";
          if (
            (d[u] !== bounds.min[u] && d[u] !== bounds.max[u]) ||
            (d[v] !== bounds.min[v] && d[v] !== bounds.max[v])
          ) {
            mask = 0;
            break;
          }
          mask |=
            1 <<
            ((d[u] === bounds.min[u] ? 0 : 1) +
              (d[v] === bounds.min[v] ? 0 : 2));
        }
        if (mask !== 15) continue;
        const side = Math.sign(normal[axis]),
          level = angled ? normal.dot(a) : a[axis];
        const id = [side, ...bounds.min.toArray(), ...bounds.max.toArray()]
          .map((n) => Math.round(n * 1000))
          .join(",");
        if (seen.has(id)) continue;
        seen.add(id);
        const face = {
          axis,
          side,
          level,
          bounds: bounds.clone(),
          source: mesh,
          diagonal: angled ? normal.clone() : undefined,
        };
        for (
          let x = Math.max(-24, Math.floor(bounds.min.x / 3) * 3) - 3;
          x <= Math.min(24, bounds.max.x) + 3;
          x += 3
        )
          for (
            let z = Math.max(-45, Math.floor(bounds.min.z / 3) * 3) - 3;
            z <= Math.min(24, bounds.max.z) + 3;
            z += 3
          ) {
            const key = cell(x, z);
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key)!.push(face);
          }
      }
    }
  });
  return cells;
}

export function prepareContacts(scene: T.Scene) {
  fields.set(scene, survey(scene));
}

function overlaps(
  b: T.Box3,
  axis: Axis,
  lo: { x: number; y: number; z: number },
  hi: typeof lo,
) {
  return (
    (axis === "x" || (hi.x > b.min.x && lo.x < b.max.x)) &&
    (axis === "y" || (hi.y > b.min.y && lo.y < b.max.y)) &&
    (axis === "z" || (hi.z > b.min.z && lo.z < b.max.z))
  );
}

export function supported(scene: T.Scene, b: T.Box3) {
  if (!fields.has(scene)) prepareContacts(scene);
  return fields
    .get(scene)!
    .get(cell((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2))
    ?.some(
      (f) =>
        f.source.parent &&
        f.source.visible &&
        f.axis === "y" &&
        f.side > 0 &&
        Math.abs(f.level - b.min.y) < 0.045 &&
        overlaps(f.bounds, "y", b.min, b.max),
    );
}

// Sweep the leading extent on every fixed step, including steps between
// rendered frames. A thin shelf or partition cannot be skipped at speed.
export function bindContacts(scene: T.Scene, world: World) {
  world.addEventListener("postStep", () => {
    if (!fields.has(scene)) prepareContacts(scene);
    const cells = fields.get(scene)!;
    for (const body of world.bodies) {
      if (body.type !== Body.DYNAMIC || body.sleepState === Body.SLEEPING)
        continue;
      body.updateAABB();
      const p = body.position,
        v = body.velocity,
        lo = body.aabb.lowerBound,
        hi = body.aabb.upperBound;
      if (lo.y < -0.005) {
        p.y -= lo.y;
        v.y = Math.max(0, v.y);
        body.updateAABB();
      }
      const faces = cells.get(cell(p.x, p.z));
      if (!faces) continue;
      for (const { axis: k, side, level, bounds, source, diagonal } of faces) {
        if (!source.parent || !source.visible) continue;
        if (diagonal) {
          if (
            hi.y <= bounds.min.y ||
            lo.y >= bounds.max.y ||
            hi.x <= bounds.min.x ||
            lo.x >= bounds.max.x ||
            hi.z <= bounds.min.z ||
            lo.z >= bounds.max.z
          )
            continue;
          const { x, z } = diagonal;
          const last =
            body.previousPosition.x * x + body.previousPosition.z * z - level;
          const reach =
            (Math.abs(x) * (hi.x - lo.x) + Math.abs(z) * (hi.z - lo.z)) * 0.5;
          const depth = level + reach - p.x * x - p.z * z;
          if (depth <= 0 || last < reach - 0.012) continue;
          p.x += x * depth;
          p.z += z * depth;
          const impulse = Math.min(0, x * v.x + z * v.z) * 1.12;
          v.x -= impulse * x;
          v.z -= impulse * z;
          body.updateAABB();
          continue;
        }
        const penetration = side * (level - (side > 0 ? lo[k] : hi[k]));
        if (
          penetration <= 0 ||
          penetration > side * (body.previousPosition[k] - p[k]) + 0.012 ||
          (body.previousPosition[k] - level) * side < 0 ||
          !overlaps(bounds, k, lo, hi)
        )
          continue;
        p[k] += side * penetration;
        if (v[k] * side < 0) v[k] *= k === "y" ? 0 : -0.12;
        if (k === "y" && side > 0) {
          const friction = Math.max(
            0,
            1 - 0.06 / Math.max(0.001, Math.hypot(v.x, v.z)),
          );
          v.x *= friction;
          v.z *= friction;
          body.angularVelocity.scale(0.91, body.angularVelocity);
        }
        body.updateAABB();
      }
    }
  });
}
