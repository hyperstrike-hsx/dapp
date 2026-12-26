import * as T from "three";
import { beforeRemoval } from "./breakables";

// Fixed storage for active punctures. No per-grain bodies or collision queries.
export function grains(scene: T.Scene, high: boolean) {
  const count = 12,
    per = high ? 155 : 88;
  const geometry = new T.BufferGeometry(),
    positions = new T.BufferAttribute(
      new Float32Array(count * per * 3),
      3,
    ).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  const color = new T.BufferAttribute(new Float32Array(count * per * 3), 3);
  const random = Math.random,
    c = new T.Color();
  const drops = Array.from({ length: count * per }, (_, i) => {
    c.setHex(i % 5 === 0 ? 0x935529 : i % 3 === 0 ? 0xffefc6 : 0xe4b172);
    color.setXYZ(i, c.r, c.g, c.b);
    return { p: new T.Vector3(), v: new T.Vector3(), life: 0 };
  });
  geometry.setAttribute("color", color);
  const sand = new T.Points(
    geometry,
    new T.PointsMaterial({ vertexColors: true, size: 0.009 }),
  );
  const heaps = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 16).translate(0, 0.5, 0),
    new T.MeshStandardMaterial({ color: 0xc2985b, roughness: 1 }),
    count,
  );
  const tears = new T.InstancedMesh(
    new T.CircleGeometry(1, 8),
    new T.MeshBasicMaterial({ color: 0x2a1812, side: T.DoubleSide }),
    count,
  );
  const zero = new T.Matrix4().makeScale(0, 0, 0),
    pose = new T.Object3D(),
    frame = new T.Matrix4(),
    up = new T.Vector3(0, 0, 1);
  const sources = Array.from({ length: count }, (_, i) => {
    heaps.setMatrixAt(i, zero);
    tears.setMatrixAt(i, zero);
    return {
      local: new T.Vector3(),
      p: new T.Vector3(),
      n: new T.Vector3(),
      floor: 0,
      slot: 0,
      bag: null as T.InstancedMesh | null,
      age: 10,
      life: 0,
      big: false,
    };
  });
  const hooks = new WeakSet<T.InstancedMesh>();
  let cursor = 0,
    awake = 0;
  sand.name = "Falling grains";
  heaps.name = "Spilled sand";
  tears.name = "Sack tears";
  for (const m of [sand, heaps, tears]) {
    m.userData.infrastructure = true;
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
  }
  return {
    puncture(
      bag: T.InstancedMesh,
      slot: number,
      at: T.Vector3,
      normal: T.Vector3,
      floor: number,
      burst: boolean,
    ) {
      if (!hooks.has(bag)) {
        const old = beforeRemoval.get(bag);
        hooks.add(bag);
        beforeRemoval.set(bag, (index) => {
          old?.(index);
          sources.forEach((s, i) => {
            if (s.bag !== bag) return;
            if (s.slot === index) {
              s.bag = null;
              if (!s.big) s.life = Math.min(s.age, s.life);
              tears.setMatrixAt(i, zero);
              tears.instanceMatrix.needsUpdate = true;
            } else if (s.slot === bag.count - 1) s.slot = index;
          });
        });
      }
      const index = cursor++ % count,
        s = sources[index];
      s.bag = bag;
      s.slot = slot;
      s.age = 0;
      s.life = burst ? 0.66 : 3.2;
      s.big = burst;
      bag.getMatrixAt(slot, frame);
      frame.premultiply(bag.matrixWorld);
      s.local.copy(at).applyMatrix4(frame.invert());
      s.p.copy(at);
      s.n.copy(normal);
      s.floor = floor;
      awake = 5;
      sand.visible = tears.visible = heaps.visible = true;
      heaps.setMatrixAt(index, zero);
      for (let j = 0; j < per; j++) drops[index * per + j].life = 0;
    },
    update(dt: number) {
      if (awake <= 0) return;
      awake -= dt;
      let n = 0;
      sources.forEach((s, i) => {
        if (s.age > s.life + 1.4) return;
        s.age += dt;
        if (s.bag) {
          s.bag.getMatrixAt(s.slot, frame);
          frame.premultiply(s.bag.matrixWorld);
          s.p.copy(s.local).applyMatrix4(frame);
          pose.position.copy(s.p).addScaledVector(s.n, 0.003);
          pose.quaternion.setFromUnitVectors(up, s.n);
          pose.scale.set(0.016, 0.023, 0.012);
          pose.updateMatrix();
          tears.setMatrixAt(i, pose.matrix);
        }
        const dust = s.big ? 0.72 : 0.29,
          h = Math.max(0.015, s.p.y - s.floor);
        const t = Math.sqrt((2 * h) / 9.81);
        const radius =
          (s.big ? 0.228 : 0.104) *
          Math.cbrt(
            T.MathUtils.clamp((s.age - t) / Math.max(0.001, s.life), 0, 1),
          );
        const x = s.p.x + s.n.x * 0.34 * t,
          z = s.p.z + s.n.z * 0.34 * t;
        pose.position.set(x, s.floor + 0.001, z);
        pose.rotation.set(0, i, 0);
        pose.scale.set(radius, radius * 0.46, radius * 1.17);
        pose.updateMatrix();
        heaps.setMatrixAt(i, pose.matrix);
        for (let j = i * per; j < (i + 1) * per; j++) {
          const a = drops[j];
          if (a.life <= 0) {
            if (
              s.age >= s.life ||
              random() > dt * (s.big ? 14 : 6) * (1 - s.age / s.life)
            )
              continue;
            const spread = s.age < 0.14 ? 1.52 : dust;
            a.life = 1.26;
            a.p.copy(s.p).addScaledVector(s.n, 0.01);
            a.v
              .set(
                spread * (random() - 0.5),
                spread * random() - 0.18,
                spread * (random() - 0.5),
              )
              .addScaledVector(s.n, 0.2 + random() * 0.27);
          }
          a.life -= dt;
          a.v.y -= 9.81 * dt;
          a.p.addScaledVector(a.v, dt);
          const surface =
            s.floor +
            0.003 +
            Math.max(0, radius - Math.hypot(a.p.x - x, a.p.z - z)) * 0.46;
          if (a.p.y < surface) {
            a.p.y = surface;
            if (a.v.y > -0.69) {
              a.life = 0;
              continue;
            }
            a.v.y *= -0.21;
            a.v.x *= 0.63;
            a.v.z *= 0.63;
          }
          positions.setXYZ(n++, a.p.x, a.p.y, a.p.z);
        }
      });
      sand.visible = n > 0;
      geometry.setDrawRange(0, n);
      positions.needsUpdate = true;
      heaps.instanceMatrix.needsUpdate =
        tears.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const m of [sand, heaps, tears]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
        if (m instanceof T.InstancedMesh) m.dispose();
      }
    },
  };
}
