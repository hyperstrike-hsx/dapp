import * as T from "three";
import type { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// renderer.compile(scene) doesn't see the composer's full-screen materials.
// Compile the blur kernels, AO, shafts and output in one driver batch, with
// the same output colour space and lights as their actual pass.
export function warmPasses(renderer: T.WebGLRenderer, composer: EffectComposer, scene: T.Scene, camera: T.Camera) {
  const before = renderer.getRenderTarget();
  const g = new T.PlaneGeometry(2, 2);
  const empty = new T.Scene();
  const seen = new Set<T.Material>();
  try {
    for (const pass of composer.passes) {
      if (!pass.enabled) continue;
      renderer.setRenderTarget(pass === composer.passes.at(-1) ? null : composer.renderTarget1);
      for (const field of Object.values(pass).flat()) {
        const m = field instanceof FullScreenQuad ? field.material : field;
        if (!(m instanceof T.Material) || seen.has(m)) continue;
        seen.add(m);
        if (m instanceof T.MeshNormalMaterial) {
          renderer.compile(new T.Mesh(g, m), camera, scene);
          const instance = new T.InstancedMesh(g, m, 1);
          renderer.compile(instance, camera, scene);
          instance.dispose();
        } else if (m instanceof T.ShaderMaterial) {
          renderer.compile(new T.Mesh(g, m), camera, empty);
        }
      }
    }
  } finally {
    renderer.setRenderTarget(before);
    g.dispose();
  }
}
