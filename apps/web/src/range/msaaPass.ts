import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { CopyShader } from "three/addons/shaders/CopyShader.js";

/**
 * The scene pass, multisampled. The composer's own buffers stay single-sampled: making those
 * multisampled would resolve the full frame again after every post effect, which costs far more
 * than the scene itself. Here the scene is drawn once into a multisampled target, resolved once,
 * and handed to the rest of the chain as an ordinary texture.
 *
 * Without this, anything thinner than a pixel (cables, railings, lattices, distant edges) crawls
 * and flashes as the camera moves; the edge filter at the end of the chain cannot bring back
 * coverage that was never sampled.
 */
export class MultisampledRenderPass extends RenderPass {
  // A downstream composite that reads the resolve directly can skip the HDR blit.
  directResolve = false;
  get resolvedColor() {
    return this.target?.texture ?? null;
  }

  // Strand coverage is analytic (fwidth in the coat shaders). Draw those
  // layers into the full-size resolved HDR colour/depth pair, keeping MSAA
  // on the opaque animal, eyes, room and foliage. No second colour copy.
  private readonly coat = new THREE.Scene();
  private readonly view = new THREE.Frustum();
  private readonly lens = new THREE.Matrix4();
  private readonly visibleCoats: THREE.Mesh[] = [];
  private lights: THREE.Light[] = [];
  private layers: THREE.Mesh[] = [];

  prepareWildlife(group: THREE.Group) {
    if (!this.target) return;
    this.layers = [];
    this.lights = [];
    this.coat.matrixWorldAutoUpdate = false;
    this.scene.traverse((o) => {
      if (o instanceof THREE.Light) this.lights.push(o);
    });
    group.traverse((o) => {
      if (o instanceof THREE.Mesh && (o.name === "fins" || o.name === "shells"))
        this.layers.push(o);
    });
  }

  // The secondary scene borrows meshes without reparenting them.
  private inScene(obj: THREE.Object3D) {
    for (let p = obj.parent; p; p = p.parent) {
      if (!p.visible) return false;
      if (p === this.scene) return true;
    }
    return false;
  }

  private drawScene(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget,
    draw: () => void,
  ) {
    if (
      !this.layers.length ||
      !target.samples ||
      renderer.extensions.has("WEBGL_multisampled_render_to_texture")
    ) {
      draw();
      return;
    }
    const camera = this.camera,
      visible = this.visibleCoats;
    this.view.setFromProjectionMatrix(
      this.lens.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    for (const obj of this.layers) {
      if (
        !obj.visible ||
        !this.inScene(obj) ||
        (obj.frustumCulled && !this.view.intersectsObject(obj))
      )
        continue;
      visible.push(obj);
      obj.visible = false;
    }
    target.resolveDepthBuffer = target.storeMultisampledDepthBuffer =
      visible.length > 0;
    const samples = target.samples,
      clear = renderer.autoClear,
      coat = this.coat;
    try {
      draw();
      if (!visible.length) return;
      for (const obj of visible) obj.visible = true;
      // Borrow references for one pass. Preserve parents, matrices and the
      // exact lights (including live shadow maps) from the current frame.
      coat.fog = this.scene.fog;
      for (const light of this.lights) {
        if (this.inScene(light)) coat.children.push(light);
      }
      coat.children.push(...visible);
      renderer.autoClear = false;
      target.samples = 0;
      renderer.setRenderTarget(target);
      renderer.render(coat, camera);
    } finally {
      for (const obj of visible) obj.visible = true;
      visible.length = coat.children.length = 0;
      target.samples = samples;
      renderer.autoClear = clear;
      target.resolveDepthBuffer = target.storeMultisampledDepthBuffer = false;
    }
  }

  private readonly target: THREE.WebGLRenderTarget | null;
  private readonly quad: FullScreenQuad | null;

  constructor(scene: THREE.Scene, camera: THREE.Camera, samples: number) {
    super(scene, camera);
    // Resolve depth only on frames with visible coats. GTAO and shafts
    // use the separate normal pass depth.
    this.target =
      samples > 0
        ? new THREE.WebGLRenderTarget(1, 1, {
            type: THREE.HalfFloatType,
            samples,
            resolveDepthBuffer: false,
            storeMultisampledDepthBuffer: false,
          })
        : null;
    this.quad = this.target
      ? new FullScreenQuad(
          new THREE.ShaderMaterial({
            uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms),
            vertexShader: CopyShader.vertexShader,
            fragmentShader: CopyShader.fragmentShader,
            blending: THREE.NoBlending,
            depthTest: false,
            depthWrite: false,
          }),
        )
      : null;
  }

  // Submit actual draws with the final attachment formats. Metal constructs
  // distinct pipelines for the mirror, single-sample and multisampled passes.
  prime(renderer: THREE.WebGLRenderer, fallback: THREE.WebGLRenderTarget) {
    const target = this.target ?? fallback;
    const before = renderer.getRenderTarget();
    const rect = target.scissor.clone(),
      scissor = target.scissorTest;
    target.scissorTest = true;
    target.scissor.set(0, 0, 4, 4);
    try {
      renderer.setRenderTarget(target);
      this.drawScene(renderer, target, () =>
        renderer.render(this.scene, this.camera),
      );
    } finally {
      target.scissor.copy(rect);
      target.scissorTest = scissor;
      renderer.setRenderTarget(before);
    }
  }

  override setSize(width: number, height: number) {
    this.target?.setSize(width, height);
  }

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ) {
    if (!this.target || !this.quad || this.renderToScreen) {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      return;
    }
    const target = this.target;
    this.drawScene(renderer, target, () =>
      super.render(renderer, writeBuffer, target, deltaTime, maskActive),
    );
    if (this.directResolve) return;
    (this.quad.material as THREE.ShaderMaterial).uniforms.tDiffuse.value =
      this.target.texture;
    renderer.setRenderTarget(readBuffer);
    this.quad.render(renderer);
  }

  override dispose() {
    this.target?.dispose();
    this.quad?.dispose();
  }
}
