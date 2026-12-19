import { Matrix4, Vector3 } from "three";
import type { SkinnedMesh } from "three";

type Guide = {
  parent: number;
  nodes: number[];
  points: number[][];
  cloth?: "hem" | "L" | "R";
  free?: number;
};

// Position-based dynamics on the low-resolution mesh exported with the
// character. Particle positions are in metres, bind offsets in joint space.
// The skin interpolates the solved joints for both the colour and shadow pass.
export function infectedPhysics(trunk: SkinnedMesh) {
  const { bones } = trunk.skeleton;
  const guides: Guide[] = trunk.userData.simulations ?? [];
  const frames = new Map<number, Matrix4>();
  const chains = guides.map(({ parent, nodes, points, cloth, free }) => {
    if (!frames.has(parent)) frames.set(parent, new Matrix4());
    const frame = frames.get(parent)!;
    return points.map((point, i) => {
      const bind = new Vector3().fromArray(point);
      const flex = free ?? (i === 1 ? 0.26 : 0.65);
      return {
        joint: i ? bones[nodes[i - 1]] : null,
        parent: bones[parent],
        frame,
        bind,
        start: new Vector3(),
        target: new Vector3(),
        rest: new Vector3(),
        x: new Vector3(),
        v: new Vector3(),
        before: new Vector3(),
        cloth,
        flex,
        maxTravel: ((cloth ? 0.049 : 0.072) * flex * i) / (points.length - 1),
      };
    });
  });
  const points = chains.flat();
  type Point = (typeof points)[number];
  const edges: { a: Point; b: Point; stiffness: number; length: number }[] = [];
  const join = (a: Point, b: Point, stiffness: number) => edges.push({ a, b, stiffness, length: 0 });
  for (const chain of chains) {
    for (let i = 1; i < chain.length; i++) {
      join(chain[i - 1], chain[i], 0.94);
      if (i > 1) join(chain[i - 2], chain[i], 0.28);
    }
  }
  // Warp, weft and diagonal shear constraints close the garment at the back.
  for (const seam of ["hem", "L", "R"]) {
    const cloth = chains.filter((c) => c[0].cloth === seam);
    cloth.forEach((c, i) => {
      const next = cloth[(i + 1) % cloth.length];
      for (let j = 1; j < c.length; j++) {
        join(c[j], next[j], 0.58);
        join(c[j - 1], next[j], 0.22);
        join(next[j - 1], c[j], 0.22);
      }
    });
  }
  const d = new Vector3(),
    radial = new Vector3();
  let seeded = false;
  return {
    reset() {
      seeded = false;
      for (const p of points) p.joint?.position.setScalar(0);
    },
    update(dt: number) {
      if (!points.length) return;
      // Interpolate moving pins between frames. Drop momentum when an actor
      // teleports or when the tab resumes after a long pause.
      let restart = !seeded || dt <= 0 || dt > 0.12;
      for (const [index, inv] of frames) {
        bones[index].updateWorldMatrix(true, false);
        inv.copy(bones[index].matrixWorld).invert();
      }
      for (const p of points) {
        p.start.copy(p.target);
        p.target.copy(p.bind).applyMatrix4(p.parent.matrixWorld);
        if (p.target.distanceToSquared(p.start) > 0.49) restart = true;
      }
      if (restart) {
        for (const p of points) {
          p.x.copy(p.target);
          p.v.setScalar(0);
          p.joint?.position.setScalar(0);
        }
        seeded = true;
        return;
      }
      for (const edge of edges) edge.length = edge.a.target.distanceTo(edge.b.target);
      const steps = Math.ceil(dt * 100),
        h = dt / steps;
      const drag = Math.exp(-9 * h);
      for (let step = 1; step <= steps; step++) {
        for (const p of points) {
          p.rest.lerpVectors(p.start, p.target, step / steps);
          if (!p.joint) {
            p.x.copy(p.rest);
            continue;
          }
          p.before.copy(p.x);
          p.v.multiplyScalar(drag);
          p.v.y -= 9.81 * h;
          p.v.addScaledVector(d.subVectors(p.rest, p.x), h * (255 + 490 * (1 - p.flex)));
          p.x.addScaledVector(p.v, h);
        }
        for (let solve = 0; solve < 3; solve++) {
          for (const { a, b, length, stiffness } of edges) {
            d.subVectors(b.x, a.x);
            const dist = d.length();
            if (dist < 1e-7) continue;
            d.multiplyScalar(stiffness * (1 - length / dist) * (a.joint ? 0.5 : 1));
            if (a.joint) a.x.add(d);
            b.x.sub(d);
          }
          for (const p of points) {
            if (!p.joint) continue;
            // Keep the near side against the underlying head or hips.
            radial.setFromMatrixPosition(p.parent.matrixWorld);
            radial.subVectors(p.rest, radial).normalize();
            d.subVectors(p.x, p.rest);
            const penetration = d.dot(radial);
            if (penetration < -0.004) d.addScaledVector(radial, -0.004 - penetration);
            d.clampLength(0, p.maxTravel);
            p.x.copy(p.rest).add(d);
            if (p.rest.y > 0) p.x.y = Math.max(0.002, p.x.y);
          }
        }
        for (const p of points)
          if (p.joint)
            p.v
              .subVectors(p.x, p.before)
              .multiplyScalar(1 / h)
              .clampLength(0, 7);
      }
      for (const p of points) if (p.joint) p.joint.position.copy(p.x).applyMatrix4(p.frame).sub(p.bind);
    },
  };
}
