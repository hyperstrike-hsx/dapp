import * as THREE from "three";

// A plan of what stands on the floor, so the player cannot walk through it.
//
// Every map dresses the edges of the lane with its own crates, drums, carts, barriers and
// furniture, and none of them carries collision data. Instead of asking ten maps to describe their
// props, the scene is photographed once from above: an orthographic render of only the slab between
// knee and chest height, with every solid mesh drawn opaque. A covered pixel is something a body
// would hit (coverage is read from alpha: instanced props multiply their own tint into the colour,
// so a dark drum would otherwise go missing). The picture is grown by the body's radius, so the lookup at walk time is one array read.
//
// The slab starts at knee height on purpose: kerbs, cable covers, drifts and puddles stay walkable.
// It stops below head height: a lamp or banner overhead must not become an invisible wall.

const X0 = -9.3,
  X1 = 9.3,
  Z0 = -25.6,
  Z1 = 9.0;
const CELL = 0.05,
  LOW = 0.45,
  HIGH = 1.25,
  LAYER = 7;

export type Solids = {
  /** True where a body centred on this point would overlap something standing on the floor. */
  blocked: (x: number, z: number) => boolean;
};

function standsSolid(object: THREE.Object3D): object is THREE.Mesh {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh || (mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh || mesh.userData.walkThrough) return false;
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent) if (!node.visible) return false;
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
  if (!material) return false;
  // Glows, light pools, haze cards, flames, decals and the sky dome are not things to bump into.
  if (material.blending === THREE.AdditiveBlending || material.depthWrite === false) return false;
  if (material.transparent && material.opacity < 0.35) return false;
  return true;
}

const width = Math.round((X1 - X0) / CELL),
  height = Math.round((Z1 - Z0) / CELL);
const footprints = new WeakMap<THREE.Mesh, (slot: number) => void>();

const moving = new WeakMap<THREE.Mesh, (slot: number, bounds: THREE.Box3) => void>();
export function moveFootprint(mesh: THREE.Mesh, slot: number, bounds: THREE.Box3) {
  moving.get(mesh)?.(slot, bounds);
}

// The same swap-with-last as removeInstance. A cell can belong to several
// meshes (or two stacked crates), so removing one must not clear its neighbour.
export function releaseFootprint(mesh: THREE.Mesh, slot: number) {
  footprints.get(mesh)?.(slot);
}

// Rasterise the same horizontal slice as the orthographic survey for loose
// objects. Keep their masks on the CPU, avoiding GPU reads during gunfire.
export function looseSolids(meshes: THREE.Mesh[], reach: number) {
  const overlap = new Uint16Array(width * height);
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  for (const mesh of meshes) {
    const g = mesh.geometry,
      pos = g.attributes.position;
    const count = g.index?.count ?? pos.count;
    const slots: number[][] = [];
    const vertex = (v: THREE.Vector3, i: number) => {
      v.fromBufferAttribute(pos, g.index ? g.index.getX(i) : i).applyMatrix4(matrix);
      v.x = (v.x - X0) / CELL - 0.5;
      v.z = (Z1 - v.z) / CELL - 0.5;
    };
    if (!g.boundingBox) g.computeBoundingBox();
    const box = new THREE.Box3();
    const batch = mesh instanceof THREE.InstancedMesh ? mesh : null;
    for (let slot = 0; slot < (batch?.count ?? 1); slot++) {
      if (batch) {
        batch.getMatrixAt(slot, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      box.copy(g.boundingBox!).applyMatrix4(matrix);
      const cells: number[] = [];
      slots.push(cells);
      if (box.max.y < LOW || box.min.y > HIGH || box.max.x < X0 || box.min.x > X1 || box.max.z < Z0 || box.min.z > Z1)
        continue;
      const raw = new Set<number>();
      for (let i = 0; i < count; i += 3) {
        vertex(a, i);
        vertex(b, i + 1);
        vertex(c, i + 2);
        if (Math.max(a.y, b.y, c.y) < LOW || Math.min(a.y, b.y, c.y) > HIGH) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
          x1 = Math.min(width - 1, Math.floor(Math.max(a.x, b.x, c.x)));
        const z0 = Math.max(0, Math.ceil(Math.min(a.z, b.z, c.z))),
          z1 = Math.min(height - 1, Math.floor(Math.max(a.z, b.z, c.z)));
        b.sub(a);
        c.sub(a);
        const area = b.x * c.z - b.z * c.x;
        if (Math.abs(area) < 1e-10) continue;
        for (let z = z0; z <= z1; z++)
          for (let x = x0; x <= x1; x++) {
            const u = ((x - a.x) * c.z - (z - a.z) * c.x) / area;
            const v = ((z - a.z) * b.x - (x - a.x) * b.z) / area;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const y = a.y + u * b.y + v * c.y;
            if (y >= LOW && y <= HIGH) raw.add(z * width + x);
          }
      }
      const occupied = new Set<number>();
      for (const cell of raw) {
        const x = cell % width,
          z = (cell - x) / width;
        for (let row = Math.max(0, z - reach); row <= Math.min(height - 1, z + reach); row++)
          for (let col = Math.max(0, x - reach); col <= Math.min(width - 1, x + reach); col++)
            occupied.add(row * width + col);
      }
      for (const cell of occupied) {
        overlap[cell]++;
        cells.push(cell);
      }
    }
    // Only the moving prop's footprint is dirty. Quantize to the same grid
    // and keep per-cell reference counts when two stacked props overlap.
    moving.set(mesh, (slot, bounds) => {
      const cells = slots[slot];
      if (!cells) return;
      for (const cell of cells) overlap[cell]--;
      cells.length = 0;
      if (bounds.max.y < LOW || bounds.min.y > HIGH) return;
      const x0 = Math.max(0, Math.floor((bounds.min.x - X0) / CELL) - reach);
      const x1 = Math.min(width - 1, Math.floor((bounds.max.x - X0) / CELL) + reach);
      const z0 = Math.max(0, Math.floor((Z1 - bounds.max.z) / CELL) - reach);
      const z1 = Math.min(height - 1, Math.floor((Z1 - bounds.min.z) / CELL) + reach);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const cell = z * width + x;
        overlap[cell]++;
        cells.push(cell);
      }
    });
    footprints.set(mesh, (slot) => {
      if (!slots[slot]) return;
      for (const cell of slots[slot]) overlap[cell]--;
      const last = slots.pop()!;
      if (slot < slots.length) slots[slot] = last;
    });
  }
  return overlap;
}

/**
 * Photographs the floor plan. `start` is where the player spawns and `mustReach` are points the
 * player has to be able to walk to (the stations, the furnace): if the plan would cut any of them
 * off, something that is not really an obstacle got into it, and no plan is better than a wrong one.
 */
export async function surveySolids(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  body: number,
  start: [number, number],
  mustReach: Array<[number, number]>,
): Promise<Solids | null> {
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false });
  const camera = new THREE.OrthographicCamera(X0, X1, -Z0, -Z1, 0, HIGH - LOW);
  camera.position.set(0, HIGH, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  camera.layers.set(LAYER);

  const tagged: THREE.Mesh[] = [];
  const movable: THREE.Mesh[] = [];
  scene.traverseVisible((object) => {
    if (!standsSolid(object)) return;
    if (object.userData.removable) movable.push(object);
    else {
      object.layers.enable(LAYER);
      tagged.push(object);
    }
  });

  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true });
  const kept = {
    background: scene.background,
    override: scene.overrideMaterial,
    fog: scene.fog,
    clear: renderer.getClearColor(new THREE.Color()),
    alpha: renderer.getClearAlpha(),
    target: renderer.getRenderTarget(),
  };
  const pixels = new Uint8Array(width * height * 4);
  let readback: Promise<unknown>;
  try {
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = white;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    readback = renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
  } finally {
    scene.overrideMaterial = kept.override;
    scene.background = kept.background;
    scene.fog = kept.fog;
    renderer.setClearColor(kept.clear, kept.alpha);
    renderer.setRenderTarget(kept.target);
    tagged.forEach((mesh) => mesh.layers.disable(LAYER));
    white.dispose();
  }

  // Restore the scene before yielding. The GPU can finish while the hands are fitted.
  const reach = Math.max(1, Math.round(body / CELL));
  const loose = looseSolids(movable, reach);
  try {
    await readback;
  } finally {
    target.dispose();
  }

  // Grow by the body's radius: a row pass then a column pass gives a square, close enough to a disc here.
  const raw = new Uint8Array(width * height),
    rows = new Uint8Array(width * height),
    grown = new Uint8Array(width * height);
  for (let i = 0; i < raw.length; i += 1) raw[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
  for (let y = 0; y < height; y += 1) {
    let run = 0;
    for (let x = -reach; x < width; x += 1) {
      const ahead = x + reach;
      if (ahead < width && raw[y * width + ahead]) run = reach * 2 + 1;
      if (x >= 0 && run > 0) rows[y * width + x] = 1;
      if (run > 0) run -= 1;
    }
  }
  for (let x = 0; x < width; x += 1) {
    let run = 0;
    for (let y = -reach; y < height; y += 1) {
      const ahead = y + reach;
      if (ahead < height && rows[ahead * width + x]) run = reach * 2 + 1;
      if (y >= 0 && run > 0) grown[y * width + x] = 1;
      if (run > 0) run -= 1;
    }
  }

  // Read-back rows run bottom-up, and the bottom of the view is the near end of the range (z = Z1).
  const cell = (x: number, z: number) => {
    const ix = Math.floor((x - X0) / CELL),
      iy = Math.floor((Z1 - z) / CELL);
    return ix < 0 || iy < 0 || ix >= width || iy >= height ? -1 : iy * width + ix;
  };

  const blocked = (at: number) => grown[at] || loose[at];
  const from = cell(start[0], start[1]);
  if (from < 0 || blocked(from)) return null;
  const reached = new Uint8Array(width * height),
    queue = new Int32Array(width * height);
  let head = 0,
    tail = 0;
  queue[tail++] = from;
  reached[from] = 1;
  while (head < tail) {
    const at = queue[head++],
      x = at % width,
      y = (at - x) / width;
    if (x > 0 && !blocked(at - 1) && !reached[at - 1]) {
      reached[at - 1] = 1;
      queue[tail++] = at - 1;
    }
    if (x < width - 1 && !blocked(at + 1) && !reached[at + 1]) {
      reached[at + 1] = 1;
      queue[tail++] = at + 1;
    }
    if (y > 0 && !blocked(at - width) && !reached[at - width]) {
      reached[at - width] = 1;
      queue[tail++] = at - width;
    }
    if (y < height - 1 && !blocked(at + width) && !reached[at + width]) {
      reached[at + width] = 1;
      queue[tail++] = at + width;
    }
  }
  const near = Math.round(0.9 / CELL);
  for (const [x, z] of mustReach) {
    const at = cell(x, z);
    if (at < 0) return null;
    const cx = at % width,
      cy = (at - cx) / width;
    let found = false;
    for (let dy = -near; dy <= near && !found; dy += 1) {
      for (let dx = -near; dx <= near && !found; dx += 1) {
        const nx = cx + dx,
          ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && reached[ny * width + nx]) found = true;
      }
    }
    if (!found) return null;
  }

  return {
    blocked: (x, z) => {
      const at = cell(x, z);
      return at >= 0 && !!blocked(at);
    },
  };
}
