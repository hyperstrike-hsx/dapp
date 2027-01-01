import * as T from "three";

// Weld UV/normal seams, then group faces by shared edges. A corner contact
// between separate panes must never pull the neighbouring pane out with it.
function components(g: T.BufferGeometry, panes: boolean) {
  const pos = g.attributes.position,
    index = g.index!;
  const ids = new Map<string, number>(),
    edges = new Map<number, number>();
  const parent = Array.from({ length: index.count / 3 }, (_, i) => i);
  function root(i: number): number {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  const keys = Array.from({ length: pos.count }, (_, i) => {
    const k = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      .map((n) => Math.round(n * 1e5))
      .join(",");
    if (!ids.has(k)) ids.set(k, ids.size);
    return ids.get(k)!;
  });
  // Packed quad facades can have coincident frame edges. Only weld
  // coplanar rectangles across their own diagonal, even after UV splitting.
  const quadNormals: T.Vector3[] = [];
  if (panes && index.count % 6 === 0) {
    const read = (i: number) =>
      new T.Vector3().fromBufferAttribute(pos, index.getX(i));
    for (let i = 0; i < index.count; i += 6) {
      const ids = new Set(
        Array.from({ length: 6 }, (_, j) => keys[index.getX(i + j)]),
      );
      if (ids.size !== 4) {
        quadNormals.length = 0;
        break;
      }
      quadNormals.push(
        T.Triangle.getNormal(
          read(i),
          read(i + 1),
          read(i + 2),
          new T.Vector3(),
        ),
      );
    }
  }
  for (let i = 0; i < index.count; i++) {
    const a = keys[index.getX(i)],
      b = keys[index.getX(i % 3 === 2 ? i - 2 : i + 1)];
    const edge = Math.min(a, b) * pos.count + Math.max(a, b),
      f = Math.floor(i / 3);
    const other = edges.get(edge);
    if (other === undefined) edges.set(edge, f);
    else {
      const q = Math.floor(f / 2),
        r = Math.floor(other / 2);
      if (
        quadNormals.length &&
        q !== r &&
        Math.abs(quadNormals[q].dot(quadNormals[r])) > 0.99999
      )
        continue;
      parent[root(f)] = root(other);
    }
  }
  const groups = new Map<number, number[]>();
  return parent.map((_, f) => {
    const r = root(f);
    if (!groups.has(r)) groups.set(r, []);
    const group = groups.get(r)!;
    group.push(f);
    return group;
  });
}
const parts = new WeakMap<T.Mesh, number[][]>();
export function detachFixture(mesh: T.Mesh, face: number) {
  let groups = parts.get(mesh);
  if (!groups) {
    // Only the index changes. Keep vertex buffers shared with untouched copies.
    const src = mesh.geometry,
      g = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes))
      g.setAttribute(name, attr);
    g.setIndex(
      src.index?.clone() ??
        Array.from({ length: src.attributes.position.count }, (_, i) => i),
    );
    g.setDrawRange(src.drawRange.start, src.drawRange.count);
    mesh.geometry = g;
    groups = components(g, mesh.userData.fixtureKind === "pane");
    parts.set(mesh, groups);
  }
  const faces = groups[face],
    g = mesh.geometry,
    idx = g.index!;
  if (!faces?.length) return;
  const piece = new T.BufferGeometry(),
    vertices: number[] = [],
    triangles: number[] = [];
  const remap = new Map<number, number>();
  for (const f of faces) {
    for (let j = f * 3; j < f * 3 + 3; j++) {
      const i = idx.getX(j);
      if (!remap.has(i)) {
        remap.set(i, vertices.length);
        vertices.push(i);
      }
      triangles.push(remap.get(i)!);
      idx.setX(j, 0);
    }
  }
  idx.addUpdateRange(
    faces[0] * 3,
    (faces[faces.length - 1] - faces[0] + 1) * 3,
  );
  idx.needsUpdate = true;
  faces.length = 0;
  for (const name of ["position", "normal", "uv", "color"]) {
    const a = g.attributes[name];
    if (!a) continue;
    const attr = new T.Float32BufferAttribute(
      new Float32Array(vertices.length * a.itemSize),
      a.itemSize,
    );
    vertices.forEach((v, i) => {
      for (let k = 0; k < a.itemSize; k++)
        attr.setComponent(i, k, a.getComponent(v, k));
    });
    piece.setAttribute(name, attr);
  }
  // paneFracture walks the perimeter at index offsets 0,1,4,2.
  if (triangles.length === 6 && vertices.length === 4) {
    const [a, b, c, d, e, f] = triangles;
    const last = [d, e, f].find((v) => v !== a && v !== b && v !== c)!;
    const first = [a, b, c].find((v) => v !== d && v !== e && v !== f)!;
    const j = triangles.indexOf(first);
    const u = triangles[(j + 1) % 3],
      v = triangles[(j + 2) % 3];
    piece.setIndex([first, u, v, u, last, v]);
  } else piece.setIndex(triangles);
  if (!piece.attributes.normal) piece.computeVertexNormals();
  const shard = new T.Mesh(piece, mesh.material);
  shard.matrixWorld.copy(mesh.matrixWorld);
  shard.userData.breakKind = mesh.userData.fixtureKind;
  return shard;
}
