import * as T from "three";
import { createAnimal } from "procedural-animals";
import { expect, it, vi } from "vitest";
import { localAnimalLights } from "./animalLights";
import { coatPose, coatRange } from "./coatPose";
import { buildCoatLevels, type CoatData } from "./coatGeometry";

it("reuses one pose for all shells and fins without modifying the skin", async () => {
  const a = await createAnimal("cat", {
    seed: 15,
    worker: false,
    quality: "low",
  });
  const scene = a.object;
  const mesh = (name: string) =>
    scene.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  const base = mesh("base"),
    shells = mesh("shells"),
    fins = mesh("fins");
  localAnimalLights(scene);
  for (const body of [base, shells, fins]) {
    const shader = body.material.fragmentShader;
    expect(shader).toContain("pointLights[lamp]");
    expect(shader).toContain("getPointShadow(");
    expect(shader).toContain("greaterThan(spotLight.color");
  }
  const originalIndex = base.geometry.index;
  const before = new T.WebGLRenderTarget();
  let active: T.WebGLRenderTarget = before;
  const draw = vi.fn((points: T.Points) => {
    expect(points.geometry.attributes.position.count).toBe(a.stats.vertices);
    expect(active.width * active.height).toBeGreaterThanOrEqual(
      a.stats.vertices,
    );
    expect(active.textures).toHaveLength(3);
    expect(
      active.textures.every((texture) => texture.type === T.FloatType),
    ).toBe(true);
  });
  const renderer = {
    extensions: { has: () => false },
    shadowMap: { needsUpdate: true },
    render: draw,
    getRenderTarget: () => active,
    setRenderTarget: (target: T.WebGLRenderTarget) => {
      active = target;
    },
  } as unknown as T.WebGLRenderer;

  expect(coatPose(renderer, scene)).toBeUndefined();
  expect(shells.material.vertexShader).not.toContain("poseAtlas");
  renderer.extensions.has = () => true;
  const source = (a as unknown as { data: CoatData }).data;
  const levels = (await buildCoatLevels(source))!;
  expect(levels.ranges.length).toBeGreaterThan(1);
  expect(levels.index.slice(0, source.index.length)).toEqual(source.index);
  for (const range of levels.ranges) {
    const indices = levels.index.subarray(
      range.start,
      range.start + range.count,
    );
    expect(indices.length % 3).toBe(0);
    expect(indices.every((i) => i < a.stats.vertices)).toBe(true);
  }
  // Force gaps in the card list, including at the first pose texel.
  const roots = fins.geometry.getAttribute("iCoat").clone();
  for (let i = 0; i < roots.count; i += 2) roots.setW(i, 0);
  fins.geometry.setAttribute("iCoat", roots);
  // A bald triangle and a partially furry boundary shared by all levels.
  const coat = shells.geometry.getAttribute("aCoat").clone();
  for (let i = 0; i < 3; i++) coat.setZ(source.index[i], 0);
  shells.geometry.setAttribute("aCoat", coat);
  const pose = coatPose(renderer, scene, levels);
  try {
    expect(pose).toBeDefined();
    for (const mesh of [shells, fins]) {
      expect(mesh.material.vertexShader).toContain(
        "vec3(rootP.w, rootN.w, rootC.w)",
      );
      expect(mesh.material.vertexShader).not.toContain("sP = (modelMatrix");
      expect(mesh.material.vertexShader).not.toContain(
        "vec3 force = furForce(",
      );
    }
    const ids = fins.geometry.getAttribute("poseId");
    const kept = fins.geometry.getAttribute("iCoat");
    expect(ids.count).toBeGreaterThan(0);
    expect(ids.count).toBe(kept.count);
    expect(ids.count).toBeLessThan(roots.count);
    expect(
      ids.array.every(
        (id, i) =>
          id % 2 === 1 &&
          (i === 0 || id > ids.getX(i - 1)) &&
          roots.getZ(id) === kept.getZ(i),
      ),
    ).toBe(true);
    expect(fins.material.vertexShader).toContain("int(poseId)");
    const camera = new T.PerspectiveCamera(60, 1, 0.01, 100);
    const drawCoat = (distance: number, height: number) => {
      before.setSize(height, height);
      camera.position.copy(shells.geometry.boundingSphere!.center);
      camera.position.z += distance;
      camera.updateMatrixWorld();
      shells.onBeforeRender(
        renderer,
        new T.Scene(),
        camera,
        shells.geometry,
        shells.material,
        null!,
      );
      return shells.geometry.drawRange.count;
    };
    const close = drawCoat(0.1, 1024);
    const expected = [];
    const tint = shells.geometry.getAttribute("aTint");
    for (let i = 0; i < source.index.length; i += 3) {
      const tri = Array.from(source.index.subarray(i, i + 3));
      const m = tint.getW(tri[0]);
      if (
        tri.some(
          (v) =>
            coat.getZ(v) * shells.material.uniforms.uFurScale.value >= 0.00059,
        ) &&
        tri.some((v) => coat.getW(v) >= 0.00009) &&
        (!Number.isInteger(m) ||
          m <= 0 ||
          [4, 8, 9].includes(m) ||
          tri.some((v) => tint.getW(v) !== m))
      )
        expected.push(...tri);
    }
    expect(close).toBeLessThan(source.index.length);
    expect(close).toBe(expected.length);
    expect(Array.from(shells.geometry.index!.array.slice(0, close))).toEqual(
      expected,
    );
    expect(drawCoat(10, 1024)).toBeLessThan(close);
    expect(drawCoat(0.1, 1024)).toBe(close);
    expect(levels.index.slice(0, source.index.length)).toEqual(source.index);
    pose!.refresh();
    expect(draw).toHaveBeenCalledOnce();
    expect(base.geometry.index).toBe(originalIndex);
    expect(base.material.vertexShader).not.toContain("poseAtlas");
    expect(shells.material.uniforms.poseAtlas.value).toBe(
      fins.material.uniforms.poseAtlas.value,
    );
    expect(active).toBe(before);
    expect(renderer.shadowMap.needsUpdate).toBe(true);
    const view = new T.Frustum();
    const seen = vi.spyOn(view, "intersectsObject").mockReturnValue(false);
    pose!.invalidate();
    pose!.refresh(view);
    expect(draw).toHaveBeenCalledOnce();
    seen.mockReturnValue(true);
    pose!.refresh(view);
    pose!.refresh(view);
    expect(draw).toHaveBeenCalledTimes(2);
    draw.mockClear();
    a.setQuality("crowd");
    pose!.refresh();
    expect(draw).not.toHaveBeenCalled();
    a.setQuality("low");
    draw.mockImplementationOnce(() => {
      throw Error("interrupted");
    });
    expect(() => pose!.refresh()).toThrow("interrupted");
    expect(active).toBe(before);
    expect(renderer.shadowMap.needsUpdate).toBe(true);
  } finally {
    pose?.dispose();
    a.dispose();
    before.dispose();
  }
}, 20000);

it("preserves subpixel error across scopes and independent reflection sizes", () => {
  const levels = {
    radius: 0.3,
    index: new Uint32Array(0),
    ranges: [
      { start: 0, count: 600, error: 0 },
      { start: 600, count: 300, error: 0.0005 },
      { start: 900, count: 120, error: 0.002 },
    ],
  };
  expect(coatRange(levels, 2, 1000, 2).count).toBe(300);
  expect(coatRange(levels, 2, 1000, 8).count).toBe(600);
  expect(coatRange(levels, 2, 300, 2).count).toBe(120);
  expect(coatRange(levels, 0.3, 200, 1).count).toBe(600);
});

it("draws down at the roots and preserves every mixed feather boundary at the tips", async () => {
  const bird = await createAnimal("chicken", {
    seed: 9,
    worker: false,
    quality: "low",
  });
  const mesh = bird.object.getObjectByName(
    "shells",
  ) as T.Mesh<T.InstancedBufferGeometry>;
  const g = mesh.geometry;
  const src = (bird as unknown as { data: CoatData }).data;
  const levels = {
    radius: 0.3,
    index: new Uint32Array(src.index),
    ranges: [{ start: 0, count: src.index.length, error: 0 }],
  };
  const renderer = {
    extensions: { has: () => true },
    getRenderTarget: () => ({ height: 1000 }),
  } as unknown as T.WebGLRenderer;
  const pose = coatPose(renderer, bird.object, levels);
  try {
    expect(g.groups.length).toBe(2);
    const skin = (mesh.material as T.ShaderMaterial[])[0];
    const camera = new T.PerspectiveCamera();
    const scene = new T.Scene();
    const tint = g.getAttribute("aTint");
    const idx = g.index!.array;
    for (const quality of ["low", "high", "medium"] as const) {
      bird.setQuality(quality);
      const full = g.instanceCount;
      const draw = (i: number) => {
        const args = [
          renderer,
          scene,
          camera,
          g,
          skin,
          g.groups[i] as unknown as T.Group,
        ] as const;
        mesh.onBeforeRender(...args);
        const info = {
          ...g.drawRange,
          layers: g.instanceCount,
          offset: skin.uniforms.layerStart.value,
        };
        mesh.onAfterRender(...args);
        expect(g.instanceCount).toBe(full);
        return info;
      };
      const inner = draw(0),
        outer = draw(1);
      expect(inner.offset).toBe(0);
      expect(inner.layers / full).toBeGreaterThan(0.3);
      expect(outer.offset).toBe(inner.layers);
      expect(outer.layers + inner.layers).toBe(full);
      const kept = [];
      for (let j = inner.start; j < inner.start + inner.count; j += 3) {
        const face = [idx[j], idx[j + 1], idx[j + 2]];
        if (face.some((i) => tint.getW(i) !== 9)) kept.push(...face);
      }
      expect(kept.length).toBeGreaterThan(0);
      expect(kept.length).toBeLessThan(inner.count / 4);
      expect(
        Array.from(idx.slice(outer.start, outer.start + outer.count)),
      ).toEqual(kept);
    }
  } finally {
    pose?.dispose();
    bird.dispose();
  }
}, 20000);
