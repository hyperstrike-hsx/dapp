import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SetDress } from "./expedition";
import { canvasTexture } from "../kit";
import { distant } from "./horizons";

// Small rigid assemblies outside the pressurised gallery. Bake local
// transforms into one indexed draw per finish, animate just the parent.
function assembly(s: SetDress, name: string) {
  const group = new T.Group();
  group.name = name;
  group.userData.infrastructure = group.userData.walkThrough = true;
  const parts = new Map<T.Material, T.BufferGeometry[]>();
  function add(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    ax = 0,
    ay = 0,
    az = 0,
  ) {
    g.rotateX(ax).rotateY(ay).rotateZ(az).translate(x, y, z);
    const list = parts.get(m) ?? [];
    list.push(g);
    parts.set(m, list);
  }
  function bake() {
    for (const [m, gs] of parts) {
      const geo = mergeGeometries(gs);
      const mesh = new T.Mesh(s.kit.track(geo), m);
      mesh.userData.walkThrough = mesh.userData.infrastructure = true;
      group.add(mesh);
      for (const g of gs) g.dispose();
    }
    parts.clear();
    s.kit.scene.add(group);
    return group;
  }
  return { add, bake };
}

export function orbitalTraffic(s: SetDress) {
  const { kit, rand } = s;
  const alloy = s.mat(0x929fb2, 0.48, 0.54),
    hull = s.mat(0xe4dbcd, 0.39, 0.39),
    graphite = s.mat(0x213246, 0.48, 0.72),
    ochre = s.mat(0xf28526, 0.36, 0.33);
  const glow = (r: number, g: number, b: number) =>
    kit.track(
      new T.MeshBasicMaterial({ color: new T.Color(r, g, b), fog: false }),
    );
  const cyan = glow(0.24, 2.1, 4.4),
    warm = glow(3.2, 1.14, 0.32),
    beacon = glow(4, 0.03, 0.004);
  for (const m of [alloy, hull, graphite, ochre]) m.fog = false;
  const { add, bake } = assembly(s, "Centrifuge");
  const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);
  const drum = (r: number, h: number) => new T.CylinderGeometry(r, r, h, 32);
  for (const [r, w, z, m] of [
    [16, 0.98, 0, graphite],
    [15.48, 0.21, 1.25, alloy],
    [16.65, 0.18, 1.25, alloy],
    [16.4, 0.15, -1.23, ochre],
    [15, 0.059, 0.97, cyan],
    [12.35, 0.31, 0, alloy],
    [12.1, 0.07, 0.09, warm],
    [6.36, 0.14, 0, graphite],
  ] as const)
    add(new T.TorusGeometry(r, w, 8, 112), m, 0, 0, z);
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24,
      x = Math.cos(a),
      y = Math.sin(a);
    add(
      box(1.95, 1.94, 2.31),
      i % 4 ? hull : ochre,
      x * 16,
      y * 16,
      0,
      0,
      0,
      a,
    );
    add(box(0.86, 1.74, 0.22), graphite, x * 16, y * 16, 1.19, 0, 0, a);
    for (let j = -1; j <= 1; j++) {
      add(
        box(0.27, 0.29, 0.12),
        rand() > 0.43 ? warm : cyan,
        16 * x - j * 0.48 * y,
        16 * y + j * 0.48 * x,
        1.31,
        0,
        0,
        a,
      );
    }
    if (i % 4 === 0) {
      add(box(13, 0.55, 0.69), graphite, 8 * x, 8 * y, 0, 0, 0, a);
      for (const d of [-1, 1]) {
        add(
          box(12.4, 0.18, 0.4),
          alloy,
          8 * x - 0.36 * d * y,
          8 * y + 0.36 * d * x,
          0.3,
          0,
          0,
          a + d * 0.05,
        );
        add(
          box(4.65, 0.17, 0.22),
          hull,
          13 * x - 1.6 * d * y,
          13 * y + 1.6 * d * x,
          0.49,
          0,
          0,
          a + 0.8 * d,
        );
      }
      add(box(1.13, 1.4, 1.43), ochre, 9.5 * x, 9.5 * y, 0, 0, 0, a);
      add(box(0.08, 0.13, 0.11), beacon, 17.04 * x, 17.04 * y, 0.62, 0, 0, a);
    }
  }
  for (const [r, h, z, m] of [
    [2.2, 12, 0, hull],
    [3.3, 1.23, 1.9, alloy],
    [2.5, 2.4, 4, graphite],
    [2.42, 0.19, 5.5, cyan],
    [1.6, 2.7, 6, ochre],
    [1.1, 0.3, 7.5, graphite],
    [0.9, 0.13, 7.7, warm],
  ] as const)
    add(drum(r, h), m, 0, 0, z, Math.PI / 2);
  const wheel = bake();
  wheel.position.set(45, 16, -24);
  wheel.rotation.order = "YXZ";
  wheel.rotation.set(-0.35, -0.84, 0.28);
  const far = wheel.clone();
  far.position.set(-42, 14, 24);
  far.rotation.set(0.37, 2.29, 0.8);
  far.scale.setScalar(0.81);
  kit.scene.add(far);

  const boat = assembly(s, "Orbital tender");
  for (const [len, r, rt, y, m] of [
    [7.2, 1.8, 1.8, 0, hull],
    [1.8, 1.8, 0.89, 4.5, graphite],
    [1.25, 0.95, 0.32, 6, hull],
    [0.28, 1.87, 1.87, 2.9, ochre],
    [0.35, 1.86, 1.86, -2.82, graphite],
    [1.25, 1.23, 1.83, -4.18, alloy],
  ] as const)
    boat.add(new T.CylinderGeometry(rt, r, len, 12), m, 0, y, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    boat.add(
      box(0.14, 0.46, 0.32),
      cyan,
      1.819 * Math.cos(a),
      2.27,
      1.819 * Math.sin(a),
      0,
      -a,
    );
    boat.add(
      box(0.21, 3.54, 0.48),
      i % 2 ? graphite : alloy,
      1.79 * Math.cos(a),
      -0.64,
      1.79 * Math.sin(a),
      0,
      -a,
    );
  }
  for (const d of [-1, 1]) {
    boat.add(box(3.6, 4, 0.28), alloy, 2.86 * d, -0.9, 0, 0, 0, -0.46 * d);
    boat.add(
      new T.CylinderGeometry(0.56, 0.82, 4.4, 16),
      graphite,
      4 * d,
      -2,
      0,
    );
    boat.add(new T.CylinderGeometry(0.64, 0.77, 1.6, 16), hull, 4 * d, -1, 0);
    boat.add(drum(0.72, 0.11), cyan, 4 * d, -4.24, 0);
    boat.add(
      box(0.13, 0.25, 0.16),
      d === 1 ? beacon : warm,
      4.79 * d,
      -3.96,
      0,
    );
  }
  const craft = boat.bake();
  const plume = kit.track(
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      // MSAA can interpolate outside a triangle at its silhouette. A
      // fractional power of a negative UV poisons the entire bloom pyramid.
      fragmentShader: `
        varying vec2 p;
        void main() {
          float v = pow(clamp(p.y, 0., 1.), 2.5);
          gl_FragColor = vec4(mix(vec3(.054,.14,1.),vec3(.21,1.24,2.),v),v*.57);
        }`,
    }),
  );
  for (const d of [-1, 1]) {
    const jet = new T.Mesh(
      kit.track(new T.CylinderGeometry(0.68, 0.075, 6, 16, 1, true)),
      plume,
    );
    jet.position.set(d * 4, -7.2, 0);
    craft.add(jet);
  }
  craft.scale.setScalar(0.39);
  // A sparse belt of tumbling, ridged rock outside the docking traffic.
  const rocks: T.InstancedMesh[] = [];
  const dummy = new T.Object3D();
  for (let n = 0; n < 3; n++) {
    const geo = kit.track(new T.IcosahedronGeometry(1, 2));
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const f =
        1 +
        0.13 * Math.sin(x * 5 + n * 17 + y * 3) +
        0.09 * Math.sin(z * 12 + x * 9) * Math.cos(y * 7);
      p.setXYZ(i, x * f, y * f * 0.77, z * f * 0.84);
    }
    geo.computeVertexNormals();
    const cluster = kit.track(
      new T.InstancedMesh(geo, s.mat([0x795952, 0x596176, 0x323d56][n]), 92),
    );
    for (let j = 0; j < cluster.count; j++) {
      const a = rand() * 6.28,
        r = 73 + rand() * 39;
      dummy.position.set(
        r * Math.cos(a),
        12 + 14 * Math.cos(a + 0.6) + rand() * 13,
        -8 + r * Math.sin(a),
      );
      dummy.rotation.set(a, rand() * 6, rand() * 6);
      dummy.scale.setScalar(0.076 + rand() ** 7 * 1.35);
      dummy.updateMatrix();
      cluster.setMatrixAt(j, dummy.matrix);
    }
    cluster.userData.infrastructure = cluster.userData.walkThrough = true;
    kit.scene.add(cluster);
    rocks.push(cluster);
  }
  const sunTex = kit.track(
    canvasTexture(512, 512, (c) => {
      const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
      for (const [k, v] of [
        [0, 1],
        [0.057, 1],
        [0.064, 0.64],
        [0.099, 0.28],
        [0.28, 0.071],
        [1, 0],
      ] as const)
        g.addColorStop(k, "rgba(255,230,182," + v + ")");
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
    }),
  );
  const sun = distant(
    s,
    new T.PlaneGeometry(125, 125),
    new T.MeshBasicMaterial({
      map: sunTex,
      color: new T.Color(4, 2.89, 2.2),
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
    48,
    42,
    -134,
  );
  sun.lookAt(0, 0, 0);
  let t = 0;
  kit.updates.push((now) => {
    t = now * 0.001;
    wheel.rotation.z = t * 0.086;
    far.rotation.z = -t * 0.047;
    for (let i = 0; i < rocks.length; i++)
      rocks[i].rotation.y = t * (0.004 + i * 0.0022);
    const a = t * 0.086 + 0.32;
    craft.position.set(
      58 * Math.sin(a),
      14.9 + 5 * Math.sin(a * 2.0),
      -8 - 45 * Math.cos(a),
    );
    craft.rotation.order = "YXZ";
    craft.rotation.set(
      0.35 * Math.cos(a * 2),
      -Math.atan2(0.78 * Math.sin(a), Math.cos(a)),
      -Math.PI / 2,
    );
    beacon.color.setRGB(
      1 + 7 * Math.pow(Math.max(Math.sin(t * 5), 0), 8),
      0.034,
      0.009,
    );
    for (const m of craft.children)
      if (m instanceof T.Mesh && m.material === plume) {
        m.scale.y = 0.94 + 0.09 * Math.sin(t * 31 + m.position.x);
        m.position.y = -4.22 - 3 * m.scale.y;
      }
  });
}
