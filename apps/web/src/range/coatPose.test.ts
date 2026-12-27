import * as T from "three";
import { createAnimal } from "procedural-animals";
import { expect, it, vi } from "vitest";
import { coatPose } from "./coatPose";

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
  const pose = coatPose(renderer, scene);
  try {
    expect(pose).toBeDefined();
    pose!.refresh();
    expect(draw).toHaveBeenCalledOnce();
    expect(base.geometry.index).toBe(originalIndex);
    expect(base.material.vertexShader).not.toContain("poseAtlas");
    expect(shells.material.uniforms.poseAtlas.value).toBe(
      fins.material.uniforms.poseAtlas.value,
    );
    expect(active).toBe(before);
    expect(renderer.shadowMap.needsUpdate).toBe(true);
    a.setQuality("crowd");
    pose!.refresh();
    expect(draw).toHaveBeenCalledOnce();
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
