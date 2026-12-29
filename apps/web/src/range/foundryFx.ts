import * as THREE from "three";

export type Impact = "sand" | "snow" | "carpet" | "wood" | "brick" | "concrete" | "steel" | "display";
export function impactSurface(material?: THREE.MeshStandardMaterial): Impact {
  if (material?.emissiveMap && !material.userData?.impact) return "display";
  return (
    material?.userData?.impact ??
    material?.map?.userData?.impact ??
    ((material?.metalness ?? 0) < .32 ? "concrete" : "steel")
  );
}

// Density lobes at three scales. Generated once, shared between smoke and
// impact dust. The transparent rim keeps consecutive plumes from looking stamped.
export function smokeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  let seed = 127;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 320; i++) {
    const a = random() * Math.PI * 2;
    const r = 83 * Math.sqrt(random()),
      size = (i < 28 ? 51 : i < 112 ? 25 : 10) * (0.62 + random() * 0.38);
    const x = 128 + Math.cos(a) * r,
      y = 128 + Math.sin(a) * r * 0.77;
    const g = ctx.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, "rgba(255,255,255,.43)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  ctx.globalCompositeOperation = "destination-in";
  const edge = ctx.createRadialGradient(128, 128, 24, 128, 128, 126);
  edge.addColorStop(0, "white");
  edge.addColorStop(1, "transparent");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

export function foundryDebris(parent: THREE.Group, texture: THREE.Texture) {
  const smoke = Array.from({ length: 28 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.visible = false;
    parent.add(sprite);
    return {
      sprite,
      start: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      born: -1,
      duration: 1,
      strength: 0,
      radius: 0,
      spin: 0,
    };
  });
  const chips = Array.from({ length: 256 }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    scale: new THREE.Vector3(),
    born: -1,
  }));
  const shards = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshStandardMaterial({ roughness: 0.88 }),
    chips.length,
  );
  shards.frustumCulled = false;
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shards.count = 0;
  shards.setColorAt(0, new THREE.Color());
  parent.add(shards);
  const piece = new THREE.Object3D(),
    tint = new THREE.Color();
  let nextSmoke = 0,
    nextChip = 0,
    heat = 0,
    last = -1e6;
  function plume(
    now: number,
    at: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    radius: number,
    strength: number,
    color: number,
  ) {
    const puff = smoke[nextSmoke++ % smoke.length];
    puff.start.copy(at).addScaledVector(direction, 0.035);
    puff.velocity.copy(direction).multiplyScalar(speed);
    puff.velocity.x += (Math.random() - 0.5) * 0.24;
    puff.velocity.y += 0.21 + Math.random() * 0.23;
    puff.born = now;
    puff.radius = radius;
    puff.strength = strength;
    puff.duration = 650 + Math.random() * 490;
    puff.spin = Math.random() * 2 - 1;
    puff.sprite.material.rotation = Math.random() * 6.28;
    puff.sprite.material.color.setHex(color);
    puff.sprite.visible = true;
  }
  return {
    fire(now: number, start: THREE.Vector3, axis: THREE.Vector3) {
      heat = Math.min(1, heat * Math.exp(-(now - last) / 600) + 0.24);
      last = now;
      plume(now, start, axis, 1.35, 0.49, 0.33, 0xb7bdc3);
      plume(now, start, axis, 0.32, 0.27, 0.12 + 0.23 * heat, 0x939fa7);
    },
    impact(now: number, at: THREE.Vector3, normal: THREE.Vector3, kind: Impact,pulp?:number) {
      if (kind === "display") return;
      if (kind === "steel") {
        plume(now, at, normal, 0.68, 0.39, 0.39, 0x778389);
        return;
      }
      const grains = kind === "sand" || kind === "snow";
      const wood = kind === "wood";
      const color = pulp ?? {sand:0xd9b583,snow:0xe3f4ff,carpet:0x918481,wood:0xcd995f,brick:0xb0674b,concrete:0xc0b9a7}[kind];
      if (kind === "carpet") {
        plume(now, at, normal, .14, .24, .39, color);
        return;
      }
      plume(now, at, normal, grains ? .56 : .37, grains ? .64 : .43, .58, color);
      plume(now, at, normal, grains ? 1.68 : 1.13, .32, .46, color);
      const phase = Math.random() * 6.28;
      for (let i = 0; i < (grains ? 42 : 13); i++) {
        const index = nextChip++ % chips.length,
          chip = chips[index];
        chip.p.copy(at).addScaledVector(normal, 0.018);
        chip.v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(5);
        chip.v.addScaledVector(normal, 1 + Math.random() * 3 - chip.v.dot(normal));
        chip.scale.set(wood ? 0.006 : 0.014, wood ? 0.045 : 0.018, 0.009).multiplyScalar(0.42 + Math.random());
        if (grains) {
          // A fast, narrow core followed by a low skirt of heavier clumps.
          const angle = phase + 2.4 * i;
          const spread = Math.random();
          const speed = (.3 + 1.8 * spread) * (kind === "snow" ? .69 : 1);
          chip.v.set(Math.sin(angle)*speed, .45 + (1-spread)*2.5 + Math.random()*.55, Math.cos(angle)*speed);
          chip.scale.set(.004,.006,.003).multiplyScalar((.44 + Math.random()) * (kind === "snow" ? 1.65 : 1));
        }
        if(pulp){
          chip.v.addScaledVector(normal,Math.random()*1.4);
          chip.scale.set(.011,.019,.013).multiplyScalar(i%5===0?.34:.32+Math.random());
        }
        chip.born = now;
        shards.setColorAt(index, tint.setHex(pulp&&i%5===0?0xf9e5ac:color).multiplyScalar(0.55 + Math.random()));
        shards.count = Math.max(shards.count, index + 1);
      }
      shards.instanceColor!.needsUpdate = true;
    },
    update(now: number, dt: number) {
      for (const puff of smoke) {
        const { sprite } = puff;
        if (!sprite.visible) continue;
        const t = Math.max(0, (now - puff.born) / puff.duration);
        if (t >= 1) {
          sprite.visible = false;
          continue;
        }
        sprite.position.copy(puff.start).addScaledVector(puff.velocity, (1 - Math.exp(-4 * t)) * 0.31);
        sprite.position.y += t * t * 0.29;
        sprite.position.x += Math.sin(t * 5 + puff.spin) * t * 0.11;
        sprite.material.rotation += puff.spin * dt;
        sprite.material.opacity = puff.strength * (1 - t) ** 2;
        sprite.scale.setScalar(0.063 + puff.radius * Math.sqrt(t));
      }
      let active = false;
      for (let i = 0; i < shards.count; i++) {
        const chip = chips[i];
        if (chip.born < 0) continue;
        const t = Math.max(0, (now - chip.born) / 870);
        chip.v.y -= 9.81 * dt;
        chip.p.addScaledVector(chip.v, dt);
        if (chip.p.y < 0.012) {
          chip.p.y = 0.012;
          chip.v.y *= -0.42;
          chip.v.multiplyScalar(0.72);
        }
        piece.position.copy(chip.p);
        piece.rotation.set(t * 16 + i, t * 12, i * 3 + t * 21);
        piece.scale.copy(chip.scale).multiplyScalar(1 - THREE.MathUtils.smoothstep(t, 0.58, 1));
        piece.updateMatrix();
        shards.setMatrixAt(i, piece.matrix);
        if (t >= 1) chip.born = -1;
        else active = true;
      }
      if (shards.count) shards.instanceMatrix.needsUpdate = true;
      shards.visible = active;
    },
    dispose() {
      for (const { sprite } of smoke) sprite.material.dispose();
      shards.dispose();
    },
  };
}

// A hollow, necked case with extractor groove and rolled lip.
export function caseGeometry() {
  return new THREE.LatheGeometry(
    [
      [0, -19.5],
      [5.9, -19.5],
      [5.9, -18],
      [4.9, -17.8],
      [4.9, -16.3],
      [5.9, -15.4],
      [5.4, 10.5],
      [4.2, 13],
      [4.2, 19.5],
      [3.6, 19.5],
      [3.6, 12.6],
      [4.7, 10],
      [4.7, -15],
      [0, -15],
    ].map(([x, y]) => new THREE.Vector2(x * 0.001, y * 0.001)),
    16,
  );
}

// Irregular radial jets are generated in polar coordinates. A white core lights
// the flash in HDR while the cooler edge breaks up into orange tendrils.
export function flashTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!,
    img = ctx.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const x = ((i % 256) - 128) / 128,
      y = (Math.floor(i / 256) - 128) / 128;
    const r = Math.hypot(x, y),
      a = Math.atan2(y, x) + 0.09 * Math.sin(r * 13);
    const flares = Math.max(0, Math.sin(7 * a + 0.9 * Math.cos(a * 3))) ** 3;
    const detail = 0.06 * Math.sin(67 * x + 16 * y) * Math.sin(28 * y - 23 * x) + 0.035 * Math.cos(95 * y + 43 * x);
    const flame =
      r / Math.max(0.09, 0.36 + 0.43 * flares + 0.078 * Math.cos(a * 3) + 0.083 * Math.sin(a * 27 + r * 36) + detail);
    img.data[4 * i] = 255;
    img.data[4 * i + 1] = 255 * Math.max(0.13, 1.21 - flame);
    img.data[4 * i + 2] = 255 * Math.max(0.02, 1.14 - flame * 2);
    img.data[4 * i + 3] = 255 * (1 - THREE.MathUtils.smoothstep(flame, 0.15, 1.05));
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
