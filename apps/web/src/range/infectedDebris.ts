import * as THREE from "three";

// A short shutter streak follows each droplet, breaking up as gravity takes
// over. Only larger drops deposit a mark. Pool large stains separately so a single burst cannot erase a corpse pool.
function poolTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  let seed = 739;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  c.fillStyle = "#fff";
  c.beginPath();
  for (let i = 0; i < 256; i++) {
    const a = (i / 256) * Math.PI * 2;
    const r = 68 + 9 * Math.sin(a * 7) + 8 * Math.cos(a * 4) + 13 * Math.cos(a * 2) + 7 * rand();
    c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.77);
  }
  c.closePath();
  c.fill();
  for (let i = 0; i < 160; i++) {
    const a = rand() * 6.28,
      r = 55 + rand() * 65;
    const size = 0.68 + rand() ** 3 * 5.2;
    c.beginPath();
    c.ellipse(128 + r * Math.sin(a), 128 + 0.86 * r * Math.cos(a), size, size * 0.63, -a, 0, Math.PI * 2);
    c.fill();
  }
  return new THREE.CanvasTexture(canvas);
}
function mistTexture() {
  const size = 128,
    bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) - 64) / 64,
      y = (Math.floor(i / size) - 64) / 64;
    const edge = 1 - THREE.MathUtils.smoothstep(Math.hypot(x, y), 0.04, 1);
    const density = 0.62 + 0.21 * Math.sin(13 * x + 3 * Math.sin(6 * y)) + 0.15 * Math.sin(24 * y + 7 * x);
    bytes.set([255, 255, 255, Math.round(255 * edge * density * (0.63 + 0.37 * Math.random()))], i * 4);
  }
  const map = new THREE.DataTexture(bytes, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Layer the severed edge around a recessed centre and fractured bone.
// The local positive Y axis points out along the remaining limb.
function woundGeometry() {
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const sides = 24;
  const rows = [
    [-0.59, 0.66, 0x390306],
    [0, 0.94, 0x670807],
    [0.43, 0.88, 0x940b0a],
    [0.28, 0.58, 0xb3311b],
    [0.19, 0.44, 0x380406],
    [0.15, 0.22, 0x450402],
    [0.78, 0.24, 0xab8063],
    [0.81, 0.16, 0xe3c7a2],
    [0.69, 0, 0x652627],
  ];
  rows.forEach(([height, radius, tint], j) => {
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const r = radius * (1 + 0.095 * Math.sin(7 * a + j) + 0.064 * Math.cos(11 * a));
      const tear = j === 2 ? 0.35 : j === 6 || j === 7 ? 0.18 : 0.06;
      pos.push(r * Math.sin(a), height + tear * Math.sin(9 * a + 0.34 * j), r * Math.cos(a));
      const color = new THREE.Color(tint).multiplyScalar(0.76 + 0.26 * Math.cos(i * 5 + j));
      colors.push(color.r, color.g, color.b);
      if (j === rows.length - 1) continue;
      const left = j * sides + i,
        right = j * sides + ((i + 1) % sides);
      indices.push(left, right, left + sides, right, right + sides, left + sides);
    }
  });
  const g = new THREE.BufferGeometry().setIndex(indices);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

export function infectedDebris(group: THREE.Group) {
  const count = 920,
    limit = 260,
    pools = 36;
  const clouds = Array.from({ length: 48 }, () => ({
    at: new THREE.Vector3(),
    v: new THREE.Vector3(),
    age: 1,
    radius: 0,
  }));
  const haze = mistTexture();
  const mist = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: haze,
      color: 0x9b0909,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      toneMapped: false,
    }),
    clouds.length,
  );
  mist.name = "Blood mist";
  mist.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `
      vec4 mvPosition=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
      mvPosition.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
      gl_Position=projectionMatrix*mvPosition;
    `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      diffuseColor.a*=vColor.r;
    `,
    );
  };
  mist.setColorAt(0, new THREE.Color());
  const wounds = Array.from({ length: 80 }, () => ({
    joint: null as THREE.Bone | null,
    time: 0,
    next: 0,
    neck: false,
    direction: new THREE.Vector3(),
    pos: new THREE.Vector3(),
  }));
  const cuts = new THREE.InstancedMesh(
    woundGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }),
    wounds.length,
  );
  cuts.name = "Severed edges";
  const particles = Array.from({ length: count }, () => ({
    at: new THREE.Vector3(),
    v: new THREE.Vector3(),
    color: new THREE.Color(),
    radius: 0,
    life: 0,
    wet: false,
    chunk: false,
    landed: false,
  }));
  const drops = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.32 }),
    count,
  );
  const map = poolTexture();
  const marks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x680907,
      map,
      roughness: 0.27,
      transparent: true,
      opacity: 0.93,
      depthWrite: false,
      alphaTest: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
    limit,
  );
  const stains = Array.from({ length: limit }, () => ({ x: 0, z: 0, size: 0, age: 0, angle: 0 }));
  for (const m of [drops, marks, mist, cuts]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    group.add(m);
  }
  drops.setColorAt(0, new THREE.Color());
  drops.name = "Impact fragments";
  marks.name = "Spatter";
  const dummy = new THREE.Object3D(),
    up = new THREE.Vector3(0, 1, 0),
    dir = new THREE.Vector3();
  let slot = 0,
    next = 0,
    pool = 0,
    puff = 0,
    bleed = 0;
  const launch = new THREE.Vector3(),
    fade = new THREE.Color();
  function stain(x: number, z: number, size: number) {
    const s = stains[size > 0.54 ? pool++ % pools : pools + (next++ % (limit - pools))];
    s.x = x;
    s.z = z;
    s.size = size;
    s.age = 0;
    s.angle = Math.random() * 6.28;
  }
  function spray(
    at: THREE.Vector3,
    direction: THREE.Vector3,
    amount: number,
    speed: number,
    wet: boolean,
    spread = 1,
    chunks = false,
  ) {
    for (let i = 0; i < amount; i++) {
      const d = particles[slot++ % count];
      d.at.copy(at);
      d.v
        .set(
          direction.x + (Math.random() - 0.5) * spread,
          direction.y + (Math.random() - 0.27) * spread,
          direction.z + (Math.random() - 0.5) * spread,
        )
        .multiplyScalar(speed * (0.3 + 0.68 * Math.random()));
      d.life = 0.53 + Math.random() * 0.42;
      d.wet = wet;
      d.chunk = chunks;
      d.landed = false;
      d.radius = wet ? 0.004 + Math.random() ** 2 * 0.013 : 0.009 + Math.random() * 0.023;
      d.color.setHex(wet ? (i % 3 ? 0xb01410 : 0x730706) : 0x988470).multiplyScalar(0.62 + 0.66 * Math.random());
      if (chunks) {
        const bone = i % 6 === 0;
        d.color.setHex(bone ? 0xbe9d7b : i % 2 ? 0x680504 : 0x941010);
        d.radius = (bone ? 0.009 : 0.016) + Math.random() * 0.018;
        d.life = 2.3 + Math.random() * 1.5;
      }
    }
  }
  return {
    stain,
    spray,
    hit(at: THREE.Vector3, direction: THREE.Vector3, severe: boolean) {
      // A dense exit cone and a finer, slower spray back towards the shooter.
      spray(
        at,
        launch
          .copy(direction)
          .multiplyScalar(0.92)
          .setY(direction.y + 0.24),
        severe ? 52 : 24,
        5.1,
        true,
        1.08,
      );
      spray(at, launch.copy(direction).multiplyScalar(-0.55).setY(0.36), severe ? 25 : 13, 2.7, true, 1.34);
      for (let i = 0; i < (severe ? 6 : 3); i++) {
        const c = clouds[puff++ % clouds.length];
        c.at.copy(at);
        c.v.copy(direction).multiplyScalar(i === 0 ? -0.63 : Math.random() * 2.2);
        c.v.x += Math.random() - 0.5;
        c.v.y += Math.random() * 0.86;
        c.v.z += Math.random() - 0.5;
        c.age = 0;
        c.radius = (severe ? 0.67 : 0.39) * (0.76 + 0.59 * Math.random());
      }
    },
    sever(joint: THREE.Bone, direction: THREE.Vector3, neck: boolean) {
      const w = wounds[bleed++ % wounds.length];
      w.joint = joint;
      w.neck = neck;
      w.time = w.next = 0;
      w.direction.copy(direction).multiplyScalar(0.49);
      joint.getWorldPosition(w.pos);
      spray(w.pos, launch.copy(w.direction).setY(0.83), neck ? 64 : 39, 4.2, true, 1.87);
      spray(w.pos, launch.copy(w.direction).setY(0.71), neck ? 18 : 11, 3.8, true, 1.32, true);
      stain(w.pos.x, w.pos.z, 0.64 + Math.random() * 0.39);
    },
    retire(skeleton: THREE.Skeleton) {
      for (const wound of wounds) if (wound.joint && skeleton.bones.includes(wound.joint)) wound.joint = null;
    },
    reset() {
      for (const w of wounds) w.joint = null;
      for (const c of clouds) c.age = 1;
      for (const d of particles) d.life = 0;
      for (const s of stains) s.size = 0;
      cuts.visible = mist.visible = marks.visible = drops.visible = false;
    },
    update(dt: number) {
      let activeCuts = 0;
      for (const w of wounds) {
        if (!w.joint) continue;
        w.time += dt;
        w.joint.getWorldPosition(w.pos);
        w.joint.parent!.getWorldPosition(dir);
        dir.subVectors(w.pos, dir).normalize();
        const scale = dummy.scale.setFromMatrixScale(w.joint.matrixWorld).y;
        const radius = scale * (w.neck ? 4.8 : w.joint.name.endsWith("Calf") ? 5.8 : 3.85);
        dummy.position.copy(w.pos).addScaledVector(dir, radius * (w.neck ? 0.63 : 0.32));
        dummy.scale.setScalar(radius);
        dummy.quaternion.setFromUnitVectors(up, dir);
        dummy.updateMatrix();
        cuts.setMatrixAt(activeCuts++, dummy.matrix);
        if (w.time > 2.65 || w.time < w.next) continue;
        const pulse = Math.max(0, Math.cos(w.time * 16)) ** 5;
        const pressure = (1 - w.time / 2.65) ** 2;
        w.next = w.time + 0.046 + 0.102 * w.time;
        launch.copy(w.direction).setY(w.neck ? 0.79 : -0.2);
        spray(w.pos, launch, 2 + Math.floor(pulse * pressure * 9), 0.43 + pressure * (1 + 2.6 * pulse), true, 0.78);
      }
      cuts.count = activeCuts;
      cuts.visible = activeCuts > 0;
      if (activeCuts) cuts.instanceMatrix.needsUpdate = true;
      let fog = 0;
      for (const c of clouds) {
        if (c.age >= 1) continue;
        c.age = Math.min(1, c.age + dt / 0.46);
        c.at.addScaledVector(c.v, dt);
        c.v.multiplyScalar(Math.exp(-dt * 4));
        const radius = c.radius * (0.32 + c.age);
        dummy.position.copy(c.at);
        dummy.quaternion.identity();
        dummy.scale.set(radius * 1.25, radius, 1);
        dummy.updateMatrix();
        mist.setMatrixAt(fog, dummy.matrix);
        mist.setColorAt(fog++, fade.setScalar((1 - c.age) ** 1.62));
      }
      mist.count = fog;
      mist.visible = fog > 0;
      if (fog) mist.instanceMatrix.needsUpdate = mist.instanceColor!.needsUpdate = true;
      let live = 0;
      for (const d of particles) {
        if (d.life <= 0) continue;
        d.life -= dt;
        d.v.y -= 9.81 * dt;
        d.at.addScaledVector(d.v, dt);
        if (d.at.y < 0.012 && d.v.y < 0) {
          if (!d.landed && d.wet && d.radius > 0.012) stain(d.at.x, d.at.z, d.radius * (d.chunk ? 15 : 11));
          if (!d.chunk) {
            d.life = 0;
            continue;
          }
          d.landed = true;
          d.at.y = 0.012;
          if (d.v.y < -0.93) d.v.y *= -0.23;
          else d.v.y = 0;
          d.v.multiplyScalar(0.56);
        }
        const r = d.radius * THREE.MathUtils.smoothstep(d.life, 0, 0.12);
        dummy.position.copy(d.at);
        if (d.chunk) dummy.scale.set(r * 0.74, r * 1.45, r * 0.69);
        else dummy.scale.set(r, r + (d.wet ? 0.008 * d.v.length() : 0), r);
        dummy.quaternion.setFromUnitVectors(up, dir.copy(d.v).normalize());
        dummy.updateMatrix();
        drops.setMatrixAt(live, dummy.matrix);
        drops.setColorAt(live++, d.color);
      }
      drops.count = live;
      drops.visible = live > 0;
      if (live) drops.instanceMatrix.needsUpdate = drops.instanceColor!.needsUpdate = true;
      let index = 0;
      for (const s of stains) {
        if (s.size <= 0) continue;
        s.age += dt;
        if (s.age > 29) {
          s.size = 0;
          continue;
        }
        const size =
          s.size *
          (0.27 + 0.73 * THREE.MathUtils.smoothstep(s.age, 0, s.size * 0.88)) *
          (1 - THREE.MathUtils.smoothstep(s.age, 25, 29));
        dummy.position.set(s.x, 0.005 + index * 0.000018, s.z);
        dummy.rotation.set(0, s.angle, 0);
        dummy.scale.set(size, 1, size);
        dummy.updateMatrix();
        marks.setMatrixAt(index++, dummy.matrix);
      }
      marks.count = index;
      marks.visible = index > 0;
      if (index) marks.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const m of [drops, marks, mist, cuts]) {
        m.removeFromParent();
        m.dispose();
        m.geometry.dispose();
        m.material.dispose();
      }
      map.dispose();
      haze.dispose();
    },
  };
}
