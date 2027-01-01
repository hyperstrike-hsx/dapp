import { bindContacts } from "./contactSurfaces";
import { bindSoil, soils } from "./looseGround";
import * as T from "three";
import { glazeSurface } from "./glazing";
import { paneFracture, glassDepth, paneFace, isSheet } from "./paneFracture";
import { Body, Box, Plane, Vec3, World, SAPBroadphase } from "cannon-es";

// The solver writes complete CPU-side arrays. Bridge short gaps between
// active shards (at most 1 KiB of settled vertices per gap) to avoid a
// separate bufferSubData call per fragment. Preserve distant ring spans.
export function mergeShardUpdates(attribute: T.BufferAttribute) {
  const ranges = attribute.updateRanges;
  if (ranges.length < 2) return;
  const gap = 1024 / attribute.array.BYTES_PER_ELEMENT;
  ranges.sort((a, b) => a.start - b.start);
  let index = 0;
  for (let i = 1; i < ranges.length; i++) {
    const current = ranges[index],
      next = ranges[i];
    if (next.start > current.start + current.count + gap) {
      ranges[++index] = next;
    } else {
      current.count = Math.max(
        current.count,
        next.start + next.count - current.start,
      );
    }
  }
  ranges.length = index + 1;
}

type Finish = "wood" | "glass" | "clay" | "solid";
type Patch = { vertices: number[]; bounds: T.Box3 };
const recipes = new WeakMap<T.BufferGeometry, Map<Finish, Patch[]>>();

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
  // Indexed tree cards already share corners. Use their topology directly.
  const weld = new Map<string, number>();
  const indexedTree = index && geometry.userData.treePart;
  for (let i = 0; i < pos.count; i++) {
    if (indexedTree) {
      heads[i] = i;
      continue;
    }
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      .map((x) => Math.round(x * 10000))
      .join(",");
    const same = weld.get(key);
    if (same === undefined) weld.set(key, i);
    heads[i] = same ?? i;
  }
  function root(i: number) {
    if (i < 0 || i >= heads.length || !Number.isInteger(i))
      throw Error("Invalid fracture vertex index");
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
      // Warped, grain-following fracture boundaries. Adjacent triangles
      // share the same cut field even across duplicated UV vertices.
      const x = a.x / (size.x || 1),
        y = a.y / (size.y || 1),
        z = a.z / (size.z || 1);
      const warp = (u: number, v: number) =>
        0.072 * Math.sin(10 * u + 6 * v) + 0.031 * Math.sin(26 * v - 13 * u);
      const key =
        cell(Math.max(0, x + warp(y, z))) +
        4 * cell(Math.max(0, y + warp(z, x))) +
        16 * cell(Math.max(0, z + warp(x, y)));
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
    metalness: glass ? 0.08 : 0.05,
    envMapIntensity: glass ? 2.45 : 1,
    transparent: glass,
    opacity: glass ? 0.69 : 1,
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
    const sourceGeo = paneFace.get(source.geometry) ?? source.geometry;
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

      const cut: Finish = g.userData.treePart === "pot" ? "clay" : finish;
      fracturePatches(g, cut);
      const tree = !!g.attributes.treeVary;
      const prop = !!g.attributes.propShift;
      const key = mat.uuid + ":" + tree + ":" + prop;
      let index = variants.get(key);
      if (index === undefined) {
        const m = material.clone();
        if (glass && source.userData.breakKind === "pane") {
          m.side = T.FrontSide;
          m.opacity = 0.56;
          m.metalness = 0.24;
          m.roughness = 0.064;
          glazeSurface(m);
        }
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
          m.emissiveIntensity =
            glass && mat.emissiveMap ? 0.31 : mat.emissiveIntensity;
          m.envMap = mat.envMap;
          m.envMapIntensity = glass
            ? Math.max(2.65, mat.envMapIntensity)
            : mat.envMapIntensity;
          m.bumpMap = mat.bumpMap;
          m.bumpScale = mat.bumpScale;
          if (!glass) {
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
        if (source.userData.assembly || source.userData.breakKind === "bulb") {
          m.emissive.set(0);
          m.emissiveIntensity = 0;
        }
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
  bindContacts(scene,world);
  const soil = soils.get(scene);
  if (soil) bindSoil(scene, ground);
  type Piece = {
    start: number;
    end: number;
    local: Float32Array;
    body: Body;
    quiet: number;
    age: number;
    depth: number;
    bounds: T.Box3;
  };
  // Settled fragments need just a range and a box for subsequent shots.
  type Target = Pick<Piece, "start" | "end" | "bounds" | "depth">;
  const targets = new Set<Target>();
  const fuel = new Map<T.Box3, number>();
  const embers = new Map<
    Target,
    { at: T.Vector3; left: number; duration: number; stop: () => void }
  >();
  // Retain a small set of foot-sized pieces outside the solver. Never
  // keep a body after its vertices have been recycled or split again.
  const resting=new Map<T.Box3,Piece>();
  function forget(target: Target) {
    resting.delete(target.bounds);
    embers.get(target)?.stop();
    embers.delete(target);
    fuel.delete(target.bounds);
    targets.delete(target);
  }
  mesh.userData.igniteFragments = (
    from: T.Vector3,
    spread: (
      from: T.Vector3,
      at: T.Vector3,
      travel: number,
      duration: number,
      scale: number,
    ) => () => void,
  ) => {
    for (const t of targets) {
      if (embers.size >= 5) break;
      const duration = fuel.get(t.bounds);
      if (
        !duration ||
        embers.has(t) ||
        t.bounds.isEmpty() ||
        t.bounds.distanceToPoint(from) > 1.38
      )
        continue;
      const at = t.bounds.getCenter(new T.Vector3());
      embers.set(t, {
        at,
        duration,
        left: duration,
        stop: spread(from, at, 0.23, duration, 0.27),
      });
    }
  };
  const active = new Set<Piece>();
  const latest: Piece[] = [];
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
    const bounds = piece.bounds.makeEmpty();
    const e = rotation.makeRotationFromQuaternion(turn).elements;
    for (let i = start; i < end; i++) {
      const j = (i - start) * 3,
        x = local[j],
        y = local[j + 1],
        z = local[j + 2];
      point.set(
        e[0] * x + e[4] * y + e[8] * z,
        e[1] * x + e[5] * y + e[9] * z,
        e[2] * x + e[6] * y + e[10] * z,
      );
      bounds.expandByPoint(point);
      positions.setXYZ(
        i,
        point.x + origin.x,
        point.y + origin.y,
        point.z + origin.z,
      );
    }
    bounds.translate(point.set(origin.x, origin.y, origin.z));
    let low = bounds.min.y;
    if (soil && (settle || low < .03)) {
      low = Infinity;
      for(let i=start;i<end;i++)
        low=Math.min(low,positions.getY(i)-soil.height(positions.getX(i),positions.getZ(i)));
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
    if (low < 0 || (settle && body.aabb.lowerBound.y < .01)) {
      bounds.translate(point.set(0, 0.001 - low, 0));
      for (let i = start; i < end; i++)
        positions.array[i * 3 + 1] += 0.001 - low;
    }
    positions.addUpdateRange(start * 3, (end - start) * 3);
  }
  function stop(piece: Piece) {
    if (active.delete(piece)) world.removeBody(piece.body);
  }
  function settle(piece:Piece) {
    stop(piece);
    const size=piece.bounds.getSize(extent).lengthSq();
    if(size<.0004||size>.42||piece.end-piece.start>2400||piece.body.mass>5)return;
    const cap=high?96:48;
    if(resting.size>=cap)resting.delete(resting.keys().next().value!);
    resting.set(piece.bounds,piece);
  }
  mesh.userData.brushFragments=(position:T.Vector3,dir:T.Vector3,speed:number)=>{
    let count=0;
    for(const [bounds,piece] of resting){
      if(count===3||active.size>=(high?96:56))break;
      bounds.getCenter(point);
      const x=point.x-position.x,z=point.z-position.z;
      if(x*x+z*z>.33**2||x*dir.x+z*dir.z<=0)continue;
      resting.delete(bounds);
      const body=piece.body;
      const push=Math.min(.85,.25*speed)/(1+body.mass*1.6);
      body.velocity.set(dir.x*push,.13*push,dir.z*push);
      body.angularVelocity.set(dir.z*push*3,0,-dir.x*push*3);
      body.previousPosition.copy(body.position);
      body.interpolatedPosition.copy(body.position);
      body.previousQuaternion.copy(body.quaternion);
      body.interpolatedQuaternion.copy(body.quaternion);
      body.wakeUp();
      world.addBody(body);
      piece.age=piece.quiet=0;
      active.add(piece);
      count++;
    }
    return count;
  };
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
  function launch(
    start: number,
    end: number,
    local: Float32Array,
    impact: T.Vector3,
    depth: number,
    leaves = false,
    direction?: T.Vector3,
    blast = 0,
    burnTime = 0,
    power = 36,
  ) {
    // Keep fragments from the same blast out of each other's broadphase:
    // their colliders overlap while separating from the intact surface.
    const body = new Body({
      // Effective bulk density accounts for voids in the enclosing box.
      mass: leaves ? .003 : T.MathUtils.clamp(
        8 * Math.abs(extent.x * extent.y * extent.z) *
          (glass ? 1150 : finish === "wood" ? 280 : 610),
        .006, 35,
      ),
      shape: new Box(
        new Vec3(
          Math.max(0.004, Math.abs(extent.x)),
          Math.max(0.004, Math.abs(extent.y)),
          Math.max(0.004, Math.abs(extent.z)),
        ),
      ),
      linearDamping: leaves ? 0.78 : 0.01,
      angularDamping: 0.43,
      sleepSpeedLimit: 0.18,
      sleepTimeLimit: 0.23,
      collisionFilterGroup: 2,
      collisionFilterMask: 1,
    });

    body.quaternion.set(turn.x, turn.y, turn.z, turn.w);
    body.position.set(center.x, center.y, center.z);
    body.previousPosition.copy(body.position);
    body.previousQuaternion.copy(body.quaternion);
    const kick = glass ? 1.2 / (0.5 + center.distanceTo(impact)) : 1.04;
    point.copy(center).sub(impact).normalize().multiplyScalar(kick);
    if (blast) {
      point.multiplyScalar(2);
      if (direction)
        point.addScaledVector(direction, blast * (0.7 + Math.random() * 0.6));
    } else if (direction) {
      const transfer = Math.min(2,Math.sqrt(Math.max(0,power)/36));
      const speed = transfer * (glass ? 1.15 : .65) / (1 + Math.sqrt(body.mass));
      point.addScaledVector(direction,speed*(.85+.3*Math.random()));
    }
    body.velocity.set(
      point.x + Math.random() - 0.5,
      blast
        ? blast * (0.35 + Math.random() * 0.42) + Math.max(0, point.y)
        : glass
          ? point.y * 0.52 + Math.random() * 0.52
          : .32 + Math.random()*.65 + point.y*.52,
      point.z + Math.random() - 0.5,
    );
    body.angularVelocity.set(
      Math.random() * 14 - 7,
      Math.random() * 12 - 6,
      Math.random() * 14 - 7,
    );
    world.addBody(body);
    const bounds = new T.Box3();
    const piece = { start, end, body, local, quiet: 0, age: 0, bounds, depth };
    if (burnTime) fuel.set(bounds, burnTime);
    targets.add({ start, end, bounds, depth });
    active.add(piece);
  }
  // Test exact faces only on a second shot through a large enough fragment.
  mesh.raycast = (caster, hits) => {
    if (!mesh.visible) return;
    let nearest = caster.far,
      faceIndex = -1;
    const at = new T.Vector3();
    for (const t of targets) {
      if (
        t.bounds.isEmpty() ||
        !caster.ray.intersectsBox(t.bounds) ||
        t.bounds.getSize(extent).lengthSq() < 0.000064
      )
        continue;
      for (let i = t.start; i < t.end; i += 3) {
        if (
          !caster.ray.intersectTriangle(
            v0.fromBufferAttribute(positions, i),
            v1.fromBufferAttribute(positions, i + 1),
            v2.fromBufferAttribute(positions, i + 2),
            false,
            point,
          )
        )
          continue;
        const d = point.distanceTo(caster.ray.origin);
        if (d < caster.near || d >= nearest) continue;
        at.copy(point);
        nearest = d;
        faceIndex = i / 3;
      }
    }
    if (faceIndex >= 0)
      hits.push({ object: mesh, faceIndex, distance: nearest, point: at });
  };
  const consumed = new WeakSet<T.Intersection>();
  mesh.userData.splitFragment = (hit: T.Intersection) => {
    if (consumed.has(hit)) return false;
    const vertex = (hit.faceIndex ?? -1) * 3;
    for (const t of targets) {
      if (vertex < t.start || vertex >= t.end) continue;
      consumed.add(hit);
      const burnTime = fuel.get(t.bounds) ?? 0;
      forget(t);
      for (const piece of active) if (piece.bounds === t.bounds) stop(piece);
      // Split on original triangle boundaries. Both children still reference
      // the same atlas corners, normals and material group as their parent.
      // When one face remains, bisect its longest edge, interpolating
      // every atlas channel. Allocate only from the fixed debris buffer.
      if (t.end - t.start === 3) {
        const src = t.start,
          record = stored.find((r) => src >= r.start && src < r.end);
        if (
          !record ||
          cursor + 6 > capacity ||
          stored.some((r) => r.start < cursor + 6 && r.end > cursor)
        ) {
          positions.array.fill(0, src * 3, t.end * 3);
          positions.addUpdateRange(src * 3, 9);
          positions.needsUpdate = true;
          return true;
        }
        let edge = 0,
          longest = 0;
        for (let i = 0; i < 3; i++) {
          const length = v0
            .fromBufferAttribute(positions, src + i)
            .distanceToSquared(
              v1.fromBufferAttribute(positions, src + ((i + 1) % 3)),
            );
          if (length > longest) {
            edge = i;
            longest = length;
          }
        }
        const a = src + edge,
          b = src + ((edge + 1) % 3),
          c = src + ((edge + 2) % 3),
          f = 0.32 + 0.36 * Math.random();
        for (const attr of [
          positions,
          normals,
          colours,
          uv,
          ...extra.values(),
        ]) {
          const size = attr.itemSize;
          [a, -1, c, -1, b, c].forEach((index, i) => {
            for (let k = 0; k < size; k++)
              attr.array[(cursor + i) * size + k] =
                index < 0
                  ? attr.array[a * size + k] * (1 - f) +
                    attr.array[b * size + k] * f
                  : attr.array[index * size + k];
          });
          attr.addUpdateRange(cursor * size, 6 * size);
          attr.needsUpdate = true;
        }
        positions.array.fill(0, src * 3, t.end * 3);
        positions.addUpdateRange(src * 3, 9);
        t.start = cursor;
        cursor += 6;
        t.end = cursor;
        stored.push({ start: t.start, end: t.end, index: record.index });
        rebuildGroups();
      }
      const faces = (t.end - t.start) / 3;
      const mid =
        t.start +
        3 * Math.max(1, Math.floor(faces * (0.36 + 0.28 * Math.random())));
      for (const [start, end] of [
        [t.start, mid],
        [mid, t.end],
      ]) {
        const bounds = new T.Box3();
        for (let i = start; i < end; i++)
          bounds.expandByPoint(point.fromBufferAttribute(positions, i));
        bounds.getCenter(center);
        bounds.getSize(extent).multiplyScalar(0.5);
        const local = new Float32Array((end - start) * 3);
        for (let i = start; i < end; i++)
          point
            .fromBufferAttribute(positions, i)
            .sub(center)
            .toArray(local, (i - start) * 3);
        turn.identity();
        launch(
          start,
          end,
          local,
          hit.point,
          t.depth + 1,
          false,
          undefined,
          0,
          burnTime,
        );
      }
      return true;
    }
    return false;
  };
  // Snapshot instance attributes before removal swaps slots. A large tree
  // sheds its branches over several frames, keeping the per-frame copy small.
  type Section = ReturnType<typeof prepare>[number] & {
    burnTime?: number;
    world: T.Matrix4;
    color: T.Color;
    slot: number;
    patches: Patch[];
    impact: T.Vector3;
  };
  const pending: Section[] = [];
  function burst(
    sources: T.Mesh[],
    slot: number,
    impact: T.Vector3,
    direction?: T.Vector3,
    blast = 0,
    power = 36,
  ) {
    const parts: Section[] = [];
    const at = impact.clone();
    const burnTime = sources.some((m) => m.userData.cardboard)
      ? 2
      : finish === "wood" ||
          sources.some(
            (m) =>
              m.userData.flammable ||
              m.userData.impact === "wood" ||
              (!Array.isArray(m.material) &&
                m.material.userData.impact === "wood"),
          )
        ? 7
        : 0;
    for (const source of sources) {
      const world = source.matrixWorld.clone(),
        color = new T.Color();
      if (source instanceof T.InstancedMesh) {
        source.getMatrixAt(slot, frame);
        world.multiply(frame);
        if (source.instanceColor) source.getColorAt(slot, color);
      }
      for (const part of prepare(source)) {
        let g = part.g;
        if (
          glass &&
          (source.userData.breakKind === "pane"
            ? isSheet(g)
            : (g.index?.count ?? g.attributes.position.count) === 6)
        ) {
          const cut = paneFracture(
            g,
            impact.clone().applyMatrix4(frame.copy(world).invert()),
            source.userData.breakKind === "pane" ? glassDepth : 0,
          );
          parts.push({
            ...part,
            world,
            color,
            slot,
            impact: at,
            g: cut.geometry,
            patches: cut.patches,
          });
          continue;
        }
        const patches = fracturePatches(g, part.cut);
        if (
          g.attributes.treeVary &&
          (g.index?.count ?? g.attributes.position.count) > 12000
        ) {
          const snapshot = new T.BufferGeometry();
          snapshot.attributes = { ...g.attributes };
          snapshot.userData.treePart = g.userData.treePart;
          const variation = new T.InstancedBufferAttribute(
            new Float32Array(4),
            4,
          );
          variation.copyAt(0, g.attributes.treeVary as T.BufferAttribute, slot);
          snapshot.setAttribute("treeVary", variation);
          let section: Patch[] = [],
            count = 0;
          for (const patch of patches) {
            section.push(patch);
            count += patch.vertices.length;
            if (count >= 7200 || patch === patches.at(-1)) {
              pending.push({
                ...part,
                g: snapshot,
                slot: 0,
                world,
                color,
                impact: at,
                patches: section,
              });
              section = [];
              count = 0;
            }
          }
        } else
          parts.push({
            ...part,
            world,
            color,
            slot,
            impact: at,
            patches,
            burnTime,
          });
      }
    }
    // Bound the deferred work under continuous, overlapping canopy hits.
    if (pending.length > 64) pending.splice(0, pending.length - 64);
    if (parts.length) emit(parts, direction, blast, power);
  }
  function emit(parts: Section[], direction?: T.Vector3, blast = 0, power = 36) {
    let required = 0;
    for (const part of parts)
      for (const patch of part.patches) required += patch.vertices.length;
    reserve(required);
    if (cursor + required > capacity) cursor = 0;
    for (const {
      g,
      mat,
      index,
      world,
      color,
      slot,
      impact,
      burnTime,
      patches: cuts,
    } of parts) {
      const {
        position: pos,
        color: col,
        uv: tex,
        treeVary,
        treeWind,
        propShift,
        decalUv,
      } = g.attributes;
      let patches = cuts;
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
        for (const target of targets)
          if (target.start >= old.start && target.end <= old.end)
            forget(target);
        positions.array.fill(0, old.start * 3, old.end * 3);
        positions.addUpdateRange(old.start * 3, (old.end - old.start) * 3);
        stored.splice(i, 1);
      }
      stored.push(record);
      tint.set(0xffffff);
      if ("color" in mat && mat.color instanceof T.Color) tint.copy(mat.color);
      frame.copy(world);
      tint.multiply(color);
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
        turn.setFromRotationMatrix(rotation);
        launch(
          start,
          cursor,
          local,
          impact,
          0,
          g.userData.treePart === "foliage",
          direction,
          blast,
          burnTime,
          power,
        );
      }
      for (const attr of [colours, uv, ...extra.values()]) {
        attr.addUpdateRange(record.start * attr.itemSize, n * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
    rebuildGroups();
  }
  function rebuildGroups() {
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
    reserve,
    update(dt: number) {
      if (pending.length) emit([pending.shift()!]);
      for (const [t, b] of embers) {
        t.bounds.getCenter(b.at);
        b.left -= dt;
        for (let i = t.start; i < t.end; i++) {
          const fade = Math.exp((-dt * 5) / b.duration);
          colours.setXYZ(
            i,
            colours.getX(i) * fade,
            colours.getY(i) * fade,
            colours.getZ(i) * fade,
          );
        }
        colours.addUpdateRange(t.start * 4, (t.end - t.start) * 4);
        colours.needsUpdate = true;
        if (b.left <= 0) {
          for (const piece of active)
            if (piece.bounds === t.bounds) stop(piece);
          positions.array.fill(0, t.start * 3, t.end * 3);
          positions.addUpdateRange(t.start * 3, (t.end - t.start) * 3);
          positions.needsUpdate = true;
          forget(t);
        }
      }
      if (!active.size) return;
      // Bound the solver and CPU skinning during chain reactions. Older
      // fragments settle into the persistent buffer instead of disappearing.
      let remaining = high ? 128 : 88;
      let corners = high ? 126000 : 90000;
      latest.length = 0;
      for (const piece of active) latest.push(piece);
      for (let i = latest.length - 1; i >= 0; i--) {
        const piece = latest[i];
        if (remaining-- > 0 && (corners -= piece.end - piece.start) >= 0)
          continue;
        write(piece, true);
        stop(piece);
      }
      latest.length = 0;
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
        if (settled) settle(piece);
      }
      mergeShardUpdates(positions);
      mergeShardUpdates(normals);
      normals.needsUpdate = positions.needsUpdate = true;
      mesh.visible = true;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      for (const m of palette) m.dispose();
      material.dispose();
      pending.length = 0;
      for (const t of targets) forget(t);
      active.clear();
      stored.length = 0;
    },
  };
}
