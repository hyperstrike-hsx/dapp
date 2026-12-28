import { expect, it, vi } from "vitest";
import * as T from "three";
import { dressSurfaces, grainFor } from "./grain";
import type { RangeOptions } from "./kit";

it("layers detail once on both single and grouped materials while preserving reflections", () => {
  const scene = new T.Scene(),
    stone = new T.MeshStandardMaterial(),
    metal = new T.MeshStandardMaterial({ metalness: 0.8 });
  const glass = new T.MeshStandardMaterial({ transparent: true });
  const texture = new T.Texture<HTMLImageElement>();
  const load = vi
    .spyOn(T.TextureLoader.prototype, "load")
    .mockReturnValue(texture);
  const before = vi.fn();
  stone.onBeforeCompile = before;
  stone.customProgramCacheKey = () => "room";
  scene.add(
    new T.Mesh(new T.BoxGeometry(), stone),
    new T.Mesh(new T.BoxGeometry(), [metal, glass, stone]),
  );
  try {
    const dispose = dressSurfaces({
      scene,
      renderer: { capabilities: { getMaxAnisotropy: () => 8 } },
    } as RangeOptions);
    expect(load).toHaveBeenCalledTimes(2);
    expect(stone.customProgramCacheKey()).toBe("room|surface-grain");
    expect(metal.customProgramCacheKey()).toContain("surface-grain");
    expect(glass.customProgramCacheKey()).not.toContain("surface-grain");
    const shader = {
      vertexShader: "#include <project_vertex>",
      fragmentShader: "#include <normal_fragment_maps>",
      uniforms: {},
    };
    stone.onBeforeCompile(
      shader as Parameters<typeof stone.onBeforeCompile>[0],
      {} as T.WebGLRenderer,
    );
    expect(before).toHaveBeenCalledOnce();
    expect(shader.fragmentShader).toContain("textureLod(hsSheet");
    dispose();
  } finally {
    load.mockRestore();
  }
});
it("distinguishes sand from sandstone and preserves explicit grain choices", () => {
  const m = new T.MeshStandardMaterial();
  expect(grainFor(m, "sandstone")).toBe("marble");
  expect(grainFor(m, "beach")).toBe("sand");
  expect(grainFor(m, "snow")).toBe("snow");
  m.userData.grain = "soil";
  expect(grainFor(m, "sand")).toBe("soil");
});
