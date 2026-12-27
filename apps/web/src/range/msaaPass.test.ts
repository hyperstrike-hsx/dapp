import * as T from "three";
import { expect, it } from "vitest";
import { MultisampledRenderPass } from "./msaaPass";

it("keeps the body multisampled and restores the room after an interrupted coat draw", () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const group = new T.Group(),
    light = new T.DirectionalLight();
  const body = new T.Mesh(),
    fur = new T.Mesh();
  fur.name = "shells";
  group.add(body, fur);
  group.position.z = -3;
  scene.add(group, light);
  scene.updateMatrixWorld();
  const pass = new MultisampledRenderPass(scene, camera, 4);
  pass.prepareWildlife(group);
  const buffer = new T.WebGLRenderTarget();
  let active = buffer;
  const draws: number[] = [];
  let interrupted = true;
  const renderer = {
    autoClear: true,
    extensions: { has: () => false },
    getRenderTarget: () => active,
    setRenderTarget: (target: T.WebGLRenderTarget) => {
      active = target;
    },
    render(s: T.Scene, c: T.Camera) {
      expect(c).toBe(camera);
      draws.push(active.samples);
      if (s === scene) {
        expect(active.resolveDepthBuffer).toBe(group.visible);
        expect(body.visible).toBe(true);
        if (group.visible) expect(fur.visible).toBe(false);
      } else {
        expect(s.children).toEqual([light, fur]);
        expect(fur.visible).toBe(true);
        expect(this.autoClear).toBe(false);
        if (interrupted) throw new Error("interrupted");
      }
    },
  };
  const prime = () =>
    pass.prime(renderer as unknown as T.WebGLRenderer, buffer);
  try {
    expect(prime).toThrow("interrupted");
    expect(fur.visible).toBe(true);
    expect(fur.parent).toBe(group);
    expect(light.parent).toBe(scene);
    expect(active).toBe(buffer);
    expect(renderer.autoClear).toBe(true);
    interrupted = false;
    prime();
    group.visible = false;
    prime();
    expect(draws).toEqual([4, 0, 4, 0, 4]);
  } finally {
    pass.dispose();
    buffer.dispose();
  }
});
