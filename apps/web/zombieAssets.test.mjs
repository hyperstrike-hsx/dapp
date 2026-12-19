import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { infectedDebris } from "./src/range/infectedDebris";
import { infectedPhysics } from "./src/range/infectedPhysics";
import { infectedMotion, detachedParts } from "./src/range/infectedMotion";
import { Box3, Group, Vector3, SkinnedMesh, Texture, TextureLoader } from "three";
import { zombieAssets } from "./zombieAssets.mjs";
import { createZombieModel, GAITS } from "./src/range/zombieModels";

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  vi.unstubAllGlobals();
});

const files = new Map();
beforeAll(() => {
  zombieAssets().generateBundle.call({
    emitFile({ fileName, source }) {
      files.set("/" + fileName, source);
    },
  });
});

function mockAssets(blocked = () => false) {
  const fetchAsset = vi.fn(async (path) => {
    if (blocked(path)) return new Response("<html>fallback</html>");
    if (path.endsWith(".jpg") || path.endsWith(".webp"))
      return new Response(readFileSync(new URL("./public" + path, import.meta.url)));
    return new Response(files.get(path));
  });
  vi.stubGlobal("fetch", fetchAsset);
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return fetchAsset;
}

it("exports six valid skinned sections at both detail levels for the complete roster", async () => {
  expect(files.size).toBe(22);
  const loader = new GLTFLoader();
  const fullCounts = new Map();
  const shapes = new Set();
  for (const [path, buffer] of files) {
    const sculpt = path.endsWith("-F.glb");
    const lite = path.includes("-lite.");
    const { scene, animations } = await loader.parseAsync(Uint8Array.from(buffer).buffer, "");
    expect(animations.length).toBe(path.includes("-A") ? 8 : 0);
    let triangles = 0;
    for (const id of ["trunk", "head", "arm0", "arm1", "leg0", "leg1"]) {
      const mesh = scene.getObjectByName(id);
      expect(mesh).toBeInstanceOf(SkinnedMesh);
      const { geometry: g, skeleton } = mesh;
      const n = g.attributes.position.count;
      for (const attr of ["uv", "normal", "_finish", "skinIndex", "skinWeight"]) {
        expect(g.attributes[attr].count).toBe(n);
      }
      expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
      expect(g.index.array.every((i) => i < n)).toBe(true);
      expect(g.attributes.skinIndex.array.every((i) => i < skeleton.bones.length)).toBe(true);
      expect(
        g.attributes.skinWeight.array.every((w, i, a) => i % 4 !== 0 || w + a[i + 1] + a[i + 2] + a[i + 3] === 255),
      ).toBe(true);
      const names = Object.keys(mesh.morphTargetDictionary ?? {});
      if (id === "head") expect(names).toEqual(expect.arrayContaining(["squint", "snarl", "grimace"]));
      if (id === "trunk")
        expect(names).toEqual(expect.arrayContaining(["breath", "reachL", "reachR", "kneeL", "kneeR"]));
      if (names.length) {
        expect(g.morphTargetsRelative).toBe(true);
        for (const attr of ["position", "normal"]) {
          expect(g.morphAttributes[attr]).toHaveLength(names.length);
          for (const delta of g.morphAttributes[attr]) {
            expect(delta.count).toBe(n);
            expect(delta.array.every(Number.isFinite)).toBe(true);
            expect(delta.array.some((v) => Math.abs(v) > 0.001)).toBe(true);
          }
        }
      }
      if (id === "trunk") {
        const guides = mesh.userData.simulations;
        for (const [cloth, n] of [
          ["hem", 12],
          ["L", 6],
          ["R", 6],
        ]) {
          const group = guides.filter((c) => c.cloth === cloth);
          expect(group).toHaveLength(n);
          for (const guide of group) {
            expect(guide.points.length).toBe(guide.nodes.length + 1);
            for (const i of guide.nodes) {
              expect(skeleton.bones[i].parent).toBe(skeleton.bones[guide.parent]);
              expect(skeleton.boneInverses[i].equals(skeleton.boneInverses[guide.parent])).toBe(true);
            }
          }
        }
      }
      if (id === "arm0") {
        const wrist = skeleton.bones.findIndex((b) => b.name === "bip_L_Hand");
        const wristX = skeleton.boneInverses[wrist].clone().invert().elements[12];
        // Measure the bind pose. The geometry bounds include all possible sleeve folds.
        const handLength = new Box3().setFromBufferAttribute(g.attributes.position).max.x - wristX;
        if (path.includes("/female-")) {
          expect(handLength).toBeGreaterThan(12);
          expect(handLength).toBeLessThan(14.8);
        } else expect(handLength).toBeGreaterThan(15);
      }
      triangles += g.index.count / 3;
      if (id === "head") {
        const [eyeX, eyeY] = mesh.userData.eyeCenter;
        expect(eyeX).toBeGreaterThan(2.8);
        expect(eyeY).toBeGreaterThan(150);
      }
      if (id === "head" && !lite) {
        g.computeBoundingBox();
        shapes.add(g.boundingBox.getSize(new Vector3()).toArray().join(","));
      }
    }
    expect(triangles).toBeGreaterThan(sculpt ? 16000 : lite ? 8500 : 20000);
    fullCounts.set(path, triangles);
  }
  expect(shapes.size).toBe(12);
  for (const [path, count] of fullCounts)
    if (path.endsWith("-lite.glb")) expect(count).toBeLessThan(fullCounts.get(path.replace("-lite", "")) * 0.65);
});

it("keeps the surviving animated family and vertex color fallback on lean devices", async () => {
  vi.stubGlobal("window", { location: { search: "?lean=1" } });
  const fetchAsset = mockAssets((path) => path.endsWith("/male-A-lite.glb") || path.endsWith("/gear.jpg"));
  const { loadZombies } = await import("./src/range/zombieModels");
  const library = await loadZombies();
  expect(fetchAsset).toHaveBeenCalledTimes(28);
  expect(library.variants.map((b) => b.skeleton)).toEqual(Array(6).fill("female"));
  expect(library.atlases[0].isDataTexture).toBe(true);
  expect(library.atlases.slice(1).every((t) => !t.isDataTexture)).toBe(true);
  library.dispose();
});

it("recovers from a missing deployment and animates the complete roster", async () => {
  let online = false;
  const fetchAsset = mockAssets(() => !online);
  const { loadZombies } = await import("./src/range/zombieModels");
  await expect(loadZombies()).rejects.toThrow("No animated zombie rigs");
  online = true;
  fetchAsset.mockClear();
  const library = await loadZombies();
  expect(await loadZombies()).toBe(library);
  expect(fetchAsset).toHaveBeenCalledTimes(26);
  expect(library.atlases.every((t) => !t.flipY && !t.isDataTexture)).toBe(true);
  expect(library.variants).toHaveLength(12);
  const heads = new Set();
  for (let i = 0; i < library.variants.length; i++) {
    const model = createZombieModel(library, i);
    expect(model.object.getObjectByProperty("isSkinnedMesh", true)).toBeInstanceOf(SkinnedMesh);
    const head = model.bone("bip Head");
    heads.add(head);
    for (const gait of GAITS) expect(library.pace[model.skeleton][gait]).toBeGreaterThan(0);
    const clips = Object.values(library.clips[model.skeleton]);
    expect(clips).toHaveLength(8);
    for (const clip of clips) {
      expect(clip.validate()).toBe(true);
      model.mixer.clipAction(clip).play();
      model.mixer.update(0.05);
      const start = head.quaternion.clone();
      model.mixer.update(0.35);
      expect(head.quaternion.angleTo(start)).toBeGreaterThan(0.00001);
      model.mixer.stopAllAction();
    }
    model.dispose();
  }
  expect(heads.size).toBe(12);
  library.dispose();
});

it("restores the mixer pose and preserves the exact impact pose through detachment and reuse", async () => {
  mockAssets();
  const { loadZombies } = await import("./src/range/zombieModels");
  const library = await loadZombies();
  const model = createZombieModel(library, 6);
  const motion = infectedMotion(model);
  const group = new Group(),
    pool = detachedParts(group, 1);
  pool.prepare(model);
  model.object.position.set(1, 0, 3);
  model.object.rotation.y = 1.42;
  motion.reset(0.32, "walker");
  model.mixer.clipAction(library.clips.female.walk).play();
  model.mixer.update(0.28);
  model.object.updateMatrixWorld(true);
  const head = model.bone("bip Head"),
    rest = head.quaternion.clone();
  const influence = (id, name) => {
    const mesh = model.pieces.get(id);
    return mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]];
  };
  motion.apply(1 / 60, "chasing", 0.2, "walker", 1);
  const mild = influence("head", "snarl");
  motion.restore();
  const dir = new Vector3(0, 0, -1);
  motion.impact(head, "head", 0, head.getWorldPosition(new Vector3()), dir, 1.42, 72);
  expect(model.surface.hits[0].w).toBeGreaterThan(0);
  motion.apply(0.08, "attacking", 0.33, "walker", 1);
  expect(influence("head", "snarl")).toBeGreaterThan(mild);
  expect(model.surface.gaze.z).toBeGreaterThan(0.5);
  expect(influence("head", "squint")).toBeGreaterThan(0.6);
  const guides = model.pieces.get("trunk").userData.simulations;
  expect(guides.filter((c) => !c.cloth).some((c) => sourceOffset(c) > 0)).toBe(true);
  function sourceOffset(c) {
    return model.pieces.get("head").skeleton.bones[c.nodes.at(-1)].position.length();
  }
  expect(influence("trunk", "breath")).toBeGreaterThan(0);
  expect(influence("leg0", "knee")).toBeGreaterThan(0);
  model.object.updateMatrixWorld(true);
  expect(rest.angleTo(head.quaternion)).toBeGreaterThan(0.01);
  const source = model.pieces.get("head");
  const snarl = source.geometry.morphAttributes.position[source.morphTargetDictionary.snarl];
  const vertex = Math.floor(snarl.array.findIndex((v) => Math.abs(v) > 0.2) / 3);
  expect(vertex).toBeGreaterThan(0);
  const point = (mesh) => mesh.getVertexPosition(vertex, new Vector3()).applyMatrix4(mesh.matrixWorld);
  const before = point(source);
  const release = () => pool.release(model, "head", head, null, dir, 82, 1);
  expect(release()).toBe(true);
  expect(release()).toBe(false);
  group.updateMatrixWorld(true);
  const part = group.getObjectByName("Detached section");
  expect(point(part).distanceTo(before)).toBeLessThan(0.0001);
  expect(source.visible).toBe(false);
  motion.restore();
  expect(head.quaternion.equals(rest)).toBe(true);
  motion.reset(0.72, "runner");
  expect(model.surface.gaze.length()).toBe(0);
  expect(source.visible).toBe(true);
  for (const mesh of model.pieces.values()) expect((mesh.morphTargetInfluences ?? []).every((v) => v === 0)).toBe(true);
  expect(point(part).distanceTo(before)).toBeLessThan(0.0001);
  expect(part.morphTargetInfluences[part.morphTargetDictionary.snarl]).toBeGreaterThan(mild);
  expect(model.surface.hits.every((h) => h.w === 0)).toBe(true);
  for (let i = 0; i < 180; i++) pool.update(1 / 60);
  expect(part.position.y).toBeCloseTo(0.105, 2);
  for (let i = 0; i < 100; i++) pool.update(1 / 60);
  expect(part.visible).toBe(false);
  expect(release()).toBe(true);
  pool.reset();
  expect(part.visible).toBe(false);
  pool.dispose();
  expect(group.children).toHaveLength(0);
  model.dispose();
  library.dispose();
});

it("simulates weighted hair and garment panels independently across frame rates and respawns", async () => {
  mockAssets();
  const { loadZombies } = await import("./src/range/zombieModels");
  const library = await loadZombies();
  for (const dt of [1 / 120, 1 / 30]) {
    const actor = createZombieModel(library, 7);
    const trunk = actor.pieces.get("trunk"),
      head = actor.pieces.get("head");
    const physics = infectedPhysics(trunk);
    const guides = trunk.userData.simulations;
    const bones = trunk.skeleton.bones;
    const sections = [...guides.filter((c) => c.cloth === "hem"), ...guides.filter((c) => !c.cloth)];
    const particles = sections.map((c) => bones[c.nodes.at(-1)]);
    const tip = guides.find((c) => !c.cloth && c.free > 0.45).nodes.at(-1);
    expect(head.geometry.attributes.skinIndex.array.includes(tip)).toBe(true);
    physics.update(0);
    for (let i = 0; i < 0.4 / dt; i++) {
      actor.object.rotation.y += dt * 3;
      actor.object.position.x += dt * 0.81;
      physics.update(dt);
    }
    for (const seam of ["hem", "L", "R", undefined]) {
      const group = guides.filter((c) => c.cloth === seam);
      expect(group.some((c) => bones[c.nodes.at(-1)].position.length() > 0.015)).toBe(true);
    }
    for (const joint of particles) expect(joint.position.length()).toBeLessThan(7.5);
    const offset = bones[tip].position.clone();
    physics.update(dt);
    expect(offset.distanceTo(bones[tip].position)).toBeGreaterThan(0.001);
    actor.object.position.x += 12;
    physics.update(dt);
    expect(particles.every((p) => p.position.lengthSq() === 0)).toBe(true);
    physics.update(dt);
    physics.reset();
    expect(particles.every((p) => p.position.lengthSq() === 0)).toBe(true);
    actor.dispose();
  }
  library.dispose();
});

it("varies the strike arc, leads with the jaw after losing both arms and settles the wrists on a fall", async () => {
  mockAssets();
  const { loadZombies } = await import("./src/range/zombieModels");
  const library = await loadZombies();
  const model = createZombieModel(library, 2);
  const motion = infectedMotion(model),
    root = new Group();
  root.add(model.object);
  const clip = library.clips.male.attackLeft;
  model.mixer.clipAction(clip).play();
  model.mixer.setTime(0.34 * clip.duration);
  const wrist = model.bone("bip L Hand");
  const poses = [];
  for (const kind of ["runner", "brute", "walker"]) {
    motion.reset(0.32, kind);
    if (kind === "walker") {
      model.pieces.get("arm0").visible = false;
      model.pieces.get("arm1").visible = false;
    }
    motion.beginAttack(true, kind);
    motion.apply(1 / 60, "attacking", 0.3, kind, 1, 1.15);
    poses.push(wrist.getWorldPosition(new Vector3()));
    motion.restore();
  }
  expect(poses[0].distanceTo(poses[1])).toBeGreaterThan(0.1);
  expect(poses[2].distanceTo(poses[0])).toBeGreaterThan(0.1);
  motion.reset(0.32, "walker");
  root.rotation.x = -1.53;
  root.position.y = 0.122;
  motion.apply(1 / 60, "dying", 0.81, "walker", 1);
  expect(wrist.getWorldPosition(new Vector3()).y).toBeLessThan(0.24);
  model.dispose();
  library.dispose();
});

it("bounds blood effects and retires bleeding with the actor while floor marks persist", async () => {
  mockAssets();
  const { loadZombies } = await import("./src/range/zombieModels");
  const library = await loadZombies();
  const model = createZombieModel(library, 3);
  const ctx = { beginPath() {}, ellipse() {}, fill() {}, lineTo() {}, closePath() {} };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
  const group = new Group(),
    fx = infectedDebris(group);
  const head = model.bone("bip Head"),
    dir = new Vector3(0, 0, -1);
  const position = head.getWorldPosition(new Vector3());
  for (let i = 0; i < 18; i++) fx.hit(position, dir, true);
  fx.sever(head, dir, true);
  fx.update(1 / 60);
  for (const m of group.children) {
    expect(m.count).toBeGreaterThan(0);
    expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
    expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
  }
  fx.retire(model.pieces.get("trunk").skeleton);
  for (let i = 0; i < 240; i++) fx.update(1 / 60);
  expect(group.children.filter((m) => m.visible).map((m) => m.name)).toEqual(["Spatter"]);
  fx.update(30);
  expect(group.children.some((m) => m.visible)).toBe(false);
  fx.reset();
  fx.dispose();
  expect(group.children).toHaveLength(0);
  model.dispose();
  library.dispose();
});

it("retargets the captured cycles in place with a closed seam and finite unit rotations", async () => {
  mockAssets();
  const { loadZombies } = await import("./src/range/zombieModels");
  const library = await loadZombies();
  for (const rig of ["male", "female"]) {
    for (const [name, frames] of [
      ["walk", 83],
      ["run", 45],
      ["alert", 156],
    ]) {
      const clip = library.clips[rig][name];
      expect(clip.duration).toBeCloseTo(frames / 60);
      expect(clip.tracks.filter((t) => t.name.endsWith(".position")).map((t) => t.name)).toEqual(["bip.position"]);
      for (const t of clip.tracks) {
        const n = t.getValueSize();
        expect(t.values.slice(0, n)).toEqual(t.values.slice(-n));
        if (n === 4) {
          for (let k = 0; k < t.values.length; k += 4)
            expect(Math.hypot(...t.values.slice(k, k + 4))).toBeCloseTo(1, 5);
        } else {
          for (let k = 0; k < t.values.length; k += 3)
            expect(Math.hypot(t.values[k], t.values[k + 1])).toBeLessThan(14);
        }
      }
    }
    expect(library.pace[rig].walk).toBeGreaterThan(0.8);
    expect(library.pace[rig].run).toBeGreaterThan(1.7);
  }
  library.dispose();
});

it("keeps the artist garments simulated and reuses a detached section across rigs", async () => {
  mockAssets();
  const { loadZombies } = await import("./src/range/zombieModels");
  const library = await loadZombies();
  const group = new Group(),
    pool = detachedParts(group, 1);
  const original = createZombieModel(library, 0);
  pool.prepare(original);
  for (const name of ["wasting", "hollow"]) {
    const actor = createZombieModel(
      library,
      library.variants.findIndex((v) => v.sculpt === name),
    );
    const trunk = actor.pieces.get("trunk");
    expect(trunk.material.normalMap).toBe(library.texture(name + "0-normal"));
    expect(trunk.material.normalMap.colorSpace).toBe("");
    const guides = trunk.userData.simulations;
    const physics = infectedPhysics(trunk);
    physics.update(0);
    actor.object.rotation.y = 0.27;
    physics.update(1 / 30);
    for (const seam of ["hem", "L", "R"]) {
      const mesh = seam === "hem" || name === "wasting" ? trunk : actor.pieces.get(seam === "L" ? "leg0" : "leg1");
      expect(
        guides
          .filter((c) => c.cloth === seam)
          .some((c) =>
            c.nodes.some(
              (i) =>
                mesh.geometry.attributes.skinIndex.array.includes(i) &&
                trunk.skeleton.bones[i].position.length() > 0.001,
            ),
          ),
      ).toBe(true);
    }
    actor.mixer.clipAction(library.clips[actor.skeleton].walk).play();
    actor.mixer.update(0.31);
    actor.object.updateMatrixWorld(true);
    for (const [piece, from, to] of [
      ["arm0", "L Forearm", "L Hand"],
      ["leg1", "R Calf", "R Foot"],
      ["head", "Head", null],
    ]) {
      const mesh = actor.pieces.get(piece);
      expect(mesh.geometry.attributes._finish.array.some((value, i) => i % 4 === 0 && value === 4)).toBe(true);
      const point = (m) => m.getVertexPosition(0, new Vector3()).applyMatrix4(m.matrixWorld);
      const before = point(mesh);
      expect(
        pool.release(
          actor,
          piece,
          actor.bone("bip " + from),
          to && actor.bone("bip " + to),
          new Vector3(0, 0, -1),
          70,
          1,
        ),
      ).toBe(true);
      group.updateMatrixWorld(true);
      expect(point(group.getObjectByName("Detached section")).distanceTo(before)).toBeLessThan(0.0001);
      expect(mesh.visible).toBe(false);
    }
    pool.reset();
    actor.dispose();
  }
  pool.dispose();
  original.dispose();
  library.dispose();
});
