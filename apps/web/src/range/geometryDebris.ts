import * as T from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import { Body, Box, Plane, Vec3, World, SAPBroadphase } from "cannon-es";

type Finish = "wood" | "glass" | "clay" | "solid";
type Patch = { vertices: number[]; bounds: T.Box3 };
const recipes = new WeakMap<T.BufferGeometry, Map<Finish, Patch[]>>();

// A two-triangle window needs real cuts before its triangles can separate.
// Subdivide in the pane's own plane, retaining the original outline.
const panes = new WeakMap<T.BufferGeometry, T.BufferGeometry>();
function shell(source: T.BufferGeometry, finish: Finish) {
  if (
    finish !== "glass" ||
    (source.index?.count ?? source.attributes.position.count) > 6
  )
    return source;
  let cut = panes.get(source);
  if (!cut) {
    if (!source.boundingBox) source.computeBoundingBox();
    const diagonal = source.boundingBox!.getSize(new T.Vector3()).length();
    cut = new TessellateModifier(diagonal / 4, 5).modify(source);
    panes.set(source, cut);
  }
  return cut;
}

// Weld duplicate vertices across UV seams. A crate assembled from planks
// should come apart along those joints, regardless of its tessellation.
export function fracturePatches(geometry: T.BufferGeometry, finish: Finish) {
  let cache = recipes.get(geometry);
  if (!cache) recipes.set(geometry, (cache = new Map()));
  const cached = cache.get(finish);
  if (cached) return cached;
  const pos = geometry.getAttribute("position"),
    index = geometry.index;
  const count = index?.count ?? pos.count;
  const id = (i: number) => (index ? index.getX(i) : i);
  const heads = new Int32Array(pos.count);
  const weld = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      .map((x) => Math.round(x * 10000))
      .join(",");
    const same = weld.get(key);
    if (same === undefined) weld.set(key, i);
    heads[i] = same ?? i;
  }
  function root(i: number) {
    while (heads[i] !== i) {
      heads[i] = heads[heads[i]];
      i = heads[i];
    }
    return i;
  }
  for (let i = 0; i + 2 < count; i += 3) {
    const base = root(id(i));
    heads[root(id(i + 1))] = base;
    heads[root(id(i + 2))] = base;
  }
  const components = new Map<number, Patch>();
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  function add(map: Map<number, Patch>, key: number, i: number) {
    let part = map.get(key);
    if (!part) map.set(key, (part = { vertices: [], bounds: new T.Box3() }));
    for (let n = i; n < i + 3; n++) {
      const vertex = id(n);
      part.vertices.push(vertex);
      part.bounds.expandByPoint(a.fromBufferAttribute(pos, vertex));
    }
  }
  for (let i = 0; i + 2 < count; i += 3) add(components, root(id(i)), i);
  let result = [...components.values()];
  // A continuous shell fractures into spatial patches. Cut along triangle
  // boundaries so every triangle survives exactly once, including thin panes.
  if (result.length === 1 || finish === "glass" || finish === "clay") {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!,
      size = box.getSize(new T.Vector3());
    const divisions = Math.min(
      4,
      Math.max(2, Math.ceil(Math.cbrt(count / 30))),
    );
    const cell = (x: number) =>
      Math.min(divisions - 1, Math.floor(divisions * x));
    const groups = new Map<number, Patch>();
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(pos, id(i));
      b.fromBufferAttribute(pos, id(i + 1));
      c.fromBufferAttribute(pos, id(i + 2));
      // Each face of a simple box is a separate board. Group both
      // triangles by their common normal, never by opposite corners.
      if (count === 36 && result.length === 1) {
        b.sub(a).cross(c.sub(a)).normalize();
        const axis = Math.abs(b.x) > Math.abs(b.y) ? 0 : 1;
        const major = Math.abs(b.getComponent(axis)) > Math.abs(b.z) ? axis : 2;
        add(groups, major * 2 + Number(b.getComponent(major) > 0), i);
        continue;
      }
      a.add(b)
        .add(c)
        .multiplyScalar(1 / 3)
        .sub(box.min);
      const key =
        cell(a.x / (size.x || 1)) +
        4 * cell(a.y / (size.y || 1)) +
        16 * cell(a.z / (size.z || 1));
      add(groups, key, i);
    }
    result = [...groups.values()];
  }
  // Keep the two faces of a leaf together. Pack nearby cards into small
  // sprigs by their original centres, without growing one giant canopy box.
  if (geometry.userData.treePart === "foliage" && result.length > 64) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const cells = new Map<number, Patch>();
    for (const part of result) {
      box.getParameter(part.bounds.getCenter(a), b);
      const cell = (x: number) => Math.min(3, Math.floor(x * 4));
      const key = cell(b.x) + 4 * cell(b.y) + 16 * cell(b.z);
      const group = cells.get(key);
      if (!group) cells.set(key, part);
      else {
        group.bounds.union(part.bounds);
        for (const v of part.vertices) group.vertices.push(v);
      }
    }
    result = [...cells.values()];
  }
  // Bolt heads and bevel islands ride with the nearest large fragment.
  // Never discard triangles just because a model contains many small parts.
  const limit =
    components.size > 1 && (finish === "wood" || finish === "solid") ? 64 : 24;
  if (result.length > limit) {
    result.sort(
      (x, y) => y.bounds.getSize(b).lengthSq() - x.bounds.getSize(c).lengthSq(),
    );
    const extra = result.splice(limit);
    for (const piece of extra) {
      piece.bounds.getCenter(a);
      let nearest = result[0],
        distance = Infinity;
      for (const other of result) {
        const d = other.bounds.distanceToPoint(a);
        if (d < distance) {
          nearest = other;
          distance = d;
        }
      }
      nearest.bounds.union(piece.bounds);
      for (const v of piece.vertices) nearest.vertices.push(v);
    }
  }
  cache.set(finish, result);
  return result;
}

// One dynamic buffer for all fragments of a finish. Settled pieces stay in
// the vertex buffer until later destruction reuses their space. Only moving
// pieces have solver bodies or upload new vertex positions.
export function geometryDebris(
  scene: T.Scene,
  finish: Finish,
  name: string,
  high: boolean,
) {
  const glass = finish === "glass";
  let capacity = (high ? 24576 : 16384) * 3;
  let positions = new T.BufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  let colours = new T.BufferAttribute(
    new Float32Array(capacity * 4),
    4,
  ).setUsage(T.DynamicDrawUsage);
  let normals = new T.BufferAttribute(
    new Int8Array(capacity * 3),
    3,
    true,
  ).setUsage(T.DynamicDrawUsage);
  let uv = new T.BufferAttribute(new Float32Array(capacity * 2), 2).setUsage(
    T.DynamicDrawUsage,
  );
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("normal", normals);
  geometry.setAttribute("uv", uv);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("color", colours);
  // Submit one degenerate triangle during scene priming. An empty draw
  // would defer GPU pipeline creation to the first actual break.
  geometry.setDrawRange(0, 3);
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,

    roughness: glass ? 0.1 : 0.71,
    metalness: glass ? 0.52 : 0.05,
    envMapIntensity: glass ? 2.45 : 1,
    transparent: glass,
    opacity: glass ? 0.77 : 1,
    depthWrite: !glass,
  });
  // Geometry groups share the moving vertex buffer. A palette entry owns
  // its material only. Source atlases are borrowed for the life of the range.
  const palette: T.MeshStandardMaterial[] = [];
  const mesh = new T.Mesh(geometry, palette);
  const variants = new Map<string, number>();
  const extra = new Map<string, T.BufferAttribute>();
  function attribute(name: string, size: number) {
    let attr = extra.get(name);
    if (!attr) {
      attr = new T.BufferAttribute(
        new Float32Array(capacity * size),
        size,
      ).setUsage(T.DynamicDrawUsage);
      extra.set(name, attr);
      geometry.setAttribute(name, attr);
    }
    return attr;
  }
  const surfaces = new WeakMap<
    T.Mesh,
    { g: T.BufferGeometry; mat: T.Material; index: number; cut: Finish }[]
  >();
  function prepare(source: T.Mesh) {
    const cached = surfaces.get(source);
    if (cached) return cached;
    const sourceGeo = source.geometry;
    const materials = source.material;
    const groups = Array.isArray(materials) ? sourceGeo.groups : [null];
    const result = groups.flatMap((group) => {
      const mat = Array.isArray(materials)
        ? materials[group?.materialIndex ?? 0]
        : materials;
      if (!mat || !sourceGeo.attributes.position) return [];
      let g = sourceGeo;
      if (group) {
        // A grouped mesh may share positions across a material seam.
        g = new T.BufferGeometry();
        for (const [name, attr] of Object.entries(sourceGeo.attributes))
          g.setAttribute(name, attr);
        g.setIndex(
          Array.from(
            { length: group.count },
            (_, i) => sourceGeo.index?.getX(group.start + i) ?? group.start + i,
          ),
        );
      }
      g = shell(g, finish);
      const cut: Finish = g.userData.treePart === "pot" ? "clay" : finish;
      fracturePatches(g, cut);
      const tree = !!g.attributes.treeVary;
      const prop = !!g.attributes.propShift;
      const key = mat.uuid + ":" + tree + ":" + prop;
      let index = variants.get(key);
      if (index === undefined) {
        const m = material.clone();
        if (mat instanceof T.MeshStandardMaterial) {
          m.map = mat.map;
          m.normalMap = mat.normalMap;
          m.normalScale.copy(mat.normalScale);
          m.roughnessMap = mat.roughnessMap;
          m.metalnessMap = mat.metalnessMap;
          m.aoMap = mat.aoMap;
          m.aoMapIntensity = mat.aoMapIntensity;
          m.emissiveMap = mat.emissiveMap;
          m.emissive.copy(mat.emissive);
          m.emissiveIntensity = mat.emissiveIntensity;
          m.envMap = mat.envMap;
          m.envMapIntensity = mat.envMapIntensity;
          m.bumpMap = mat.bumpMap;
          m.bumpScale = mat.bumpScale;
          if (!glass || mat.map) {
            m.roughness = mat.roughness;
            m.metalness = mat.metalness;
          }
          if (tree || prop) {
            m.onBeforeCompile = mat.onBeforeCompile;
            m.customProgramCacheKey = () =>
              "debris-" + mat.customProgramCacheKey();
            m.defines = {
              ...mat.defines,
              [tree ? "DETACHED_TREE" : "DETACHED_PROP"]: 1,
            };
            if (tree) {
              attribute("treeVary", 4);
              attribute("treeWind", 4);
            }
            if (prop) {
              attribute("propShift", 4);
              attribute("propTint", 4);
              attribute("decalUv", 2);
            }
          }
        } else if ("map" in mat && mat.map instanceof T.Texture)
          m.map = mat.map;
        if ("alphaMap" in mat && mat.alphaMap instanceof T.Texture)
          m.alphaMap = mat.alphaMap;
        m.alphaTest = mat.alphaTest;
        m.alphaToCoverage = mat.alphaToCoverage;
        if (mat.transparent) {
          m.transparent = true;
          m.opacity = mat.opacity;
          m.depthWrite = mat.depthWrite;
        }
        index = palette.push(m) - 1;
        variants.set(key, index);
        if (!stored.length) geometry.addGroup(0, 3, index);
      }
      return [{ g, mat, index, cut }];
    });
    surfaces.set(source, result);
    return result;
  }

  mesh.name = name;
  mesh.userData.walkThrough =
    mesh.userData.prime =
    mesh.userData.infrastructure =
      true;
  mesh.visible = mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const world = new World({ gravity: new Vec3(0, -9.81, 0), allowSleep: true });
  world.broadphase = new SAPBroadphase(world);
  world.defaultContactMaterial.friction = glass ? 0.36 : 0.68;
  world.defaultContactMaterial.restitution = glass ? 0.27 : 0.16;
  const ground = new Body({
    shape: new Plane(),
    collisionFilterGroup: 1,
    collisionFilterMask: 2,
  });
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);
  type Piece = {
    start: number;
    end: number;
    local: Float32Array;
    body: Body;
    quiet: number;
    age: number;
  };
  const active = new Set<Piece>();
  const stored: { start: number; end: number; index: number }[] = [];
  let cursor = 0;
  const center = new T.Vector3(),
    extent = new T.Vector3(),
    point = new T.Vector3(),
    scale = new T.Vector3();
  const turn = new T.Quaternion(),
    frame = new T.Matrix4(),
    rotation = new T.Matrix4(),
    tint = new T.Color();
  const v0 = new T.Vector3(),
    v1 = new T.Vector3(),
    v2 = new T.Vector3();
  function write(piece: Piece, settle = false) {
    const { body, local, start, end } = piece;
    // Interpolate between fixed solver steps so fast displays never
    // show the same airborne pose twice. Snap to the final contact pose.
    const origin = settle ? body.position : body.interpolatedPosition;
    turn.copy(settle ? body.quaternion : body.interpolatedQuaternion);
    let low = Infinity;
    for (let i = start; i < end; i++) {
      point.fromArray(local, (i - start) * 3).applyQuaternion(turn);
      low = Math.min(low, point.y + origin.y);
      positions.setXYZ(
        i,
        point.x + origin.x,
        point.y + origin.y,
        point.z + origin.z,
      );
    }
    // GTAO overrides the material. Give that pass the same face normals
    // as the colour pass, including after a shard has rotated.
    for (let i = start; i < end; i += 3) {
      v0.fromBufferAttribute(positions, i);
      v1.fromBufferAttribute(positions, i + 1).sub(v0);
      v2.fromBufferAttribute(positions, i + 2).sub(v0);
      v1.cross(v2).normalize();
      for (let j = i; j < i + 3; j++) normals.setXYZ(j, v1.x, v1.y, v1.z);
    }
    normals.addUpdateRange(start * 3, (end - start) * 3);
    // A box collider encloses curved glass. Use the actual lowest vertex
    // for contact so a shard never rests suspended above the concrete.
    if (low < 0 || settle)
      for (let i = start; i < end; i++)
        positions.array[i * 3 + 1] += 0.001 - low;
    positions.addUpdateRange(start * 3, (end - start) * 3);
  }
  function stop(piece: Piece) {
    if (active.delete(piece)) world.removeBody(piece.body);
  }
  // Large authored assemblies must fit as a unit. Grow only to the
  // largest single break, retaining a bounded history for later bursts.
  function reserve(length: number) {
    if (length <= capacity) return;
    capacity = length;
    geometry.dispose();
    function grow(attr: T.BufferAttribute) {
      const next = new T.BufferAttribute(
        attr.array instanceof Int8Array
          ? new Int8Array(capacity * attr.itemSize)
          : new Float32Array(capacity * attr.itemSize),
        attr.itemSize,
        attr.normalized,
      ).setUsage(T.DynamicDrawUsage);
      next.array.set(attr.array);
      return next;
    }
    geometry.setAttribute("position", (positions = grow(positions)));
    geometry.setAttribute("normal", (normals = grow(normals)));
    geometry.setAttribute("color", (colours = grow(colours)));
    geometry.setAttribute("uv", (uv = grow(uv)));
    for (const [name, attr] of extra) {
      const next = grow(attr);
      extra.set(name, next);
      geometry.setAttribute(name, next);
    }
  }
  function burst(sources: T.Mesh[], slot: number, impact: T.Vector3) {
    const parts = sources.flatMap((source) =>
      prepare(source).map((part) => ({ ...part, source })),
    );
    const required = parts.reduce(
      (sum, { g }) => sum + (g.index?.count ?? g.attributes.position.count),
      0,
    );
    reserve(required);
    if (cursor + required > capacity) cursor = 0;
    for (const { g, mat, index, source, cut } of parts) {
      const {
        position: pos,
        color: col,
        uv: tex,
        treeVary,
        treeWind,
        propShift,
        decalUv,
      } = g.attributes;
      let patches = fracturePatches(g, cut);
      if (treeVary && treeWind && col && mat.alphaTest > 0) {
        // The live crown folds unused blossom/fruit and snow cards away
        // in its vertex shader. Do not spawn bodies for invisible cards.
        patches = patches.flatMap((p) => {
          const vertices: number[] = [];
          for (let i = 0; i < p.vertices.length; i += 3) {
            const v = p.vertices[i],
              a = col.getW(v),
              pick = (treeWind.getZ(v) * 16) % 1;
            if (
              a < 0.9 &&
              (a > 0.6
                ? pick > treeVary.getW(slot)
                : pick * 0.5 + 0.22 > treeVary.getZ(slot))
            )
              continue;
            vertices.push(v, p.vertices[i + 1], p.vertices[i + 2]);
          }
          if (!vertices.length) return [];
          if (vertices.length === p.vertices.length) return [p];
          const bounds = new T.Box3();
          for (const v of vertices)
            bounds.expandByPoint(point.fromBufferAttribute(pos, v));
          return [{ vertices, bounds }];
        });
      }
      const n = patches.reduce((sum, p) => sum + p.vertices.length, 0);
      if (!n) continue;
      const record = { start: cursor, end: cursor + n, index };
      for (let i = stored.length - 1; i >= 0; i--) {
        const old = stored[i];
        if (old.start >= record.end || old.end <= cursor) continue;
        for (const piece of active)
          if (piece.start >= old.start && piece.end <= old.end) stop(piece);
        positions.array.fill(0, old.start * 3, old.end * 3);
        positions.addUpdateRange(old.start * 3, (old.end - old.start) * 3);
        stored.splice(i, 1);
      }
      stored.push(record);
      tint.set(0xffffff);
      if ("color" in mat && mat.color instanceof T.Color) tint.copy(mat.color);
      if (source instanceof T.InstancedMesh) {
        source.getMatrixAt(slot, frame);
        frame.premultiply(source.matrixWorld);
        if (source.instanceColor)
          tint.multiply(
            new T.Color().fromBufferAttribute(source.instanceColor, slot),
          );
      } else frame.copy(source.matrixWorld);
      const variantTint = tint.clone();
      if (propShift) tint.set(0xffffff);
      if (glass && !palette[index].map) tint.lerp(new T.Color(0xbde9ef), 0.62);
      frame.decompose(center, turn, scale);
      rotation.makeRotationFromQuaternion(turn);
      const attrs = geometry.attributes;
      for (const patch of patches) {
        const { vertices, bounds } = patch;
        const start = cursor;
        bounds.getCenter(center);
        const local = new Float32Array(vertices.length * 3);
        for (const v of vertices) {
          point
            .fromBufferAttribute(pos, v)
            .sub(center)
            .multiply(scale)
            .toArray(local, 3 * (cursor - start));
          uv.setXY(cursor, tex ? tex.getX(v) : 0, tex ? tex.getY(v) : 0);
          if (treeVary && treeWind) {
            attrs.treeVary.setXYZW(
              cursor,
              treeVary.getX(slot),
              treeVary.getY(slot),
              treeVary.getZ(slot),
              treeVary.getW(slot),
            );
            attrs.treeWind.setXYZW(
              cursor,
              treeWind.getX(v),
              treeWind.getY(v),
              treeWind.getZ(v),
              treeWind.getW(v),
            );
          }
          if (propShift) {
            attrs.propShift.setXYZW(
              cursor,
              propShift.getX(slot),
              propShift.getY(slot),
              propShift.getZ(slot),
              propShift.getW(slot),
            );
            attrs.propTint.setXYZW(
              cursor,
              variantTint.r,
              variantTint.g,
              variantTint.b,
              1,
            );
            if (decalUv)
              attrs.decalUv.setXY(cursor, decalUv.getX(v), decalUv.getY(v));
            else attrs.decalUv.setXY(cursor, -10, -10);
          }
          colours.setXYZW(
            cursor++,
            tint.r * (col ? col.getX(v) : 1),
            tint.g * (col ? col.getY(v) : 1),
            tint.b * (col ? col.getZ(v) : 1),
            col?.itemSize === 4 ? col.getW(v) : 1,
          );
        }
        center.applyMatrix4(frame);
        bounds.getSize(extent).multiply(scale).multiplyScalar(0.5);
        // Keep fragments from the same blast out of each other's broadphase:
        // their colliders overlap while separating from the intact surface.
        const body = new Body({
          mass: 1,
          shape: new Box(
            new Vec3(
              Math.max(0.004, Math.abs(extent.x)),
              Math.max(0.004, Math.abs(extent.y)),
              Math.max(0.004, Math.abs(extent.z)),
            ),
          ),
          linearDamping: g.userData.treePart === "foliage" ? 0.78 : 0.01,
          angularDamping: 0.43,
          sleepSpeedLimit: 0.18,
          sleepTimeLimit: 0.23,
          collisionFilterGroup: 2,
          collisionFilterMask: 1,
        });
        turn.setFromRotationMatrix(rotation);
        body.quaternion.set(turn.x, turn.y, turn.z, turn.w);
        body.position.set(center.x, center.y, center.z);
        body.previousPosition.copy(body.position);
        body.previousQuaternion.copy(body.quaternion);
        const kick = glass ? 1.7 : 1.04;
        point.copy(center).sub(impact).normalize().multiplyScalar(kick);
        body.velocity.set(
          point.x + Math.random() - 0.5,
          0.45 + Math.random() * 1.25,
          point.z + Math.random() - 0.5,
        );
        body.angularVelocity.set(
          Math.random() * 14 - 7,
          Math.random() * 12 - 6,
          Math.random() * 14 - 7,
        );
        world.addBody(body);
        const piece = { start, end: cursor, body, local, quiet: 0, age: 0 };
        active.add(piece);
      }
      for (const attr of [colours, uv, ...extra.values()]) {
        attr.addUpdateRange(record.start * attr.itemSize, n * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
    geometry.clearGroups();
    let end = 0;
    for (const record of stored) {
      const last = geometry.groups.at(-1);
      const count = record.end - record.start;
      if (
        last &&
        last.materialIndex === record.index &&
        last.start + last.count === record.start
      )
        last.count += count;
      else geometry.addGroup(record.start, count, record.index);
      end = Math.max(end, record.end);
    }
    geometry.setDrawRange(0, end);
  }
  return {
    mesh,
    burst,
    prepare,
    update(dt: number) {
      if (!active.size) return;
      world.step(1 / 90, Math.min(dt, 0.05), 5);
      for (const piece of active) {
        const { body } = piece;
        piece.age += dt;
        body.updateAABB();
        const contact = body.aabb.lowerBound.y < 0.006;
        piece.quiet =
          contact &&
          body.velocity.lengthSquared() < 0.07 &&
          body.angularVelocity.lengthSquared() < 0.7
            ? piece.quiet + dt
            : 0;
        const settled =
          body.sleepState === Body.SLEEPING ||
          (contact && (piece.quiet > 0.17 || piece.age > 6));
        write(piece, settled);
        if (settled) stop(piece);
      }
      normals.needsUpdate = positions.needsUpdate = true;
      mesh.visible = true;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      for (const m of palette) m.dispose();
      material.dispose();
      active.clear();
      stored.length = 0;
    },
  };
}
