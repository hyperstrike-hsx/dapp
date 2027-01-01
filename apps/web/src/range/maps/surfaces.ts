import { pendingFinish } from "../finishCopies";
import { registerRelief, reliefMaterial } from "../relief";
import { FOCUS_GLSL } from "../water";
import * as T from "three";
import type { RangeOptions } from "../kit";

// One decode sequence per source, even when the reef has several tints.
// Queue the sequences on this renderer so a phone never needs three workers.
type Tiles = { add: (material: T.MeshStandardMaterial) => void };
const surfaces = new WeakMap<T.Texture, Tiles>();
const queues = new WeakMap<T.WebGLRenderer, Promise<void>>();
export function queueSurface(
  renderer: T.WebGLRenderer,
  decode: () => Promise<void>,
) {
  const pending = (queues.get(renderer) ?? Promise.resolve()).then(decode);
  queues.set(
    renderer,
    pending.catch(() => {}),
  );
  return pending;
}
export function streamFinish(
  options: RangeOptions,
  source: T.Texture,
  base: string,
  depth: number,
  landmark = false,
) {
  const renderer = options.renderer;
  const compact =
    renderer.capabilities.maxTextureSize < 4096 ||
    (typeof matchMedia === "function" &&
      matchMedia("(pointer: coarse)").matches);
  if (
    renderer.capabilities.maxTextureSize < 1024 ||
    typeof WebAssembly === "undefined"
  )
    return;
  const targets = new Set<T.MeshStandardMaterial>();
  const layers: T.Texture[] = [];
  let disposed = false,
    ready = false;
  const apply = (m: T.MeshStandardMaterial) => {
    const [colour, normal, packed] = layers;
    m.map = colour;
    m.bumpMap = null;
    m.normalMap = normal;
    m.normalScale.set(
      compact ? 0.82 : 0.66,
      (compact ? 0.82 : 0.66) * (source.flipY ? -1 : 1),
    );
    m.aoMap = m.roughnessMap = m.metalnessMap = packed;
    m.roughness = m.metalness = 1;
    if (landmark) m.onBeforeCompile = () => {};
    if (options.quality === "HIGH") {
      registerRelief(normal, packed, "a", depth);
      reliefMaterial(m, { steps: compact ? 6 : 12, far: compact ? 3 : 7 });
    }
    m.needsUpdate = true;
  };
  const entry: Tiles = {
    add(m) {
      if (disposed || targets.has(m)) return;
      targets.add(m);
      pendingFinish.set(m, entry.add);
      m.addEventListener("dispose", () => {
        targets.delete(m);
        pendingFinish.delete(m);
      });
      if (ready) apply(m);
    },
  };
  surfaces.set(source, entry);
  const release = () => {
    for (const layer of layers.splice(0)) layer.dispose();
  };
  source.addEventListener("dispose", () => {
    disposed = true;
    for (const target of targets) pendingFinish.delete(target);
    targets.clear();
    surfaces.delete(source);
    release();
  });
  const decode = async () => {
    if (disposed) return;
    const { KTX2Loader } = await import("three/addons/loaders/KTX2Loader.js");
    if (disposed) return;
    const loader = new KTX2Loader()
      .setTranscoderPath("/basis/")
      .setWorkerLimit(1)
      .detectSupport(renderer);
    try {
      for (const field of ["colour", "normal", "orm"]) {
        const layer = await loader.loadAsync(
          base + "-" + field + (compact ? "-mobile.ktx2" : ".ktx2"),
        );
        if (disposed) {
          layer.dispose();
          return;
        }
        layers.push(layer);
        layer.anisotropy = source.anisotropy;
        layer.wrapS = source.wrapS;
        layer.wrapT = source.wrapT;
        layer.repeat.copy(source.repeat);
        if (source.flipY) {
          layer.repeat.y *= -1;
          layer.offset.y = 1;
        }
        if (field === "colour") {
          layer.colorSpace = T.SRGBColorSpace;
          for (const material of targets) material.map = layer;
        }
      }
      ready = true;
      for (const m of targets) apply(m);
    } finally {
      loader.dispose();
    }
  };
  void queueSurface(renderer, decode).catch(() => {
    if (!ready) {
      for (const m of targets) m.map = source;
      release();
    }
  });
  return entry;
}

export function surface(
  options: RangeOptions,
  name:
    | "seigaiha"
    | "cedar"
    | "makuti"
    | "limewash"
    | "sailcloth"
    | "granite"
    | "limestone"
    | "polyps"
    | "ashlar"
    | "copper",
  x: number,
  y = x,
) {
  const texture = new T.TextureLoader(options.loadingManager).load(
    "/scenery/surfaces/" + name + ".webp",
  );
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
  texture.repeat.set(x, y);
  texture.anisotropy = Math.min(
    16,
    options.renderer.capabilities.getMaxAnisotropy(),
  );
  const depth = {
    cedar: 0.005,
    seigaiha: 0.003,
    makuti: 0.008,
    limewash: 0.003,
    sailcloth: 0.0015,
    polyps: 0.004,
    limestone: 0.012,
    granite: 0.013,
    copper: 0.003,
    ashlar: 0.008,
  };
  streamFinish(options, texture, "/scenery/surfaces/" + name, depth[name]);
  return texture;
}

export type Reef = {
  limestone: T.Texture;
  polyps: T.Texture;
  time: { value: number };
};

export function submerged(material: T.MeshStandardMaterial, reef: Reef) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.reefClock = reef.time;
    shader.vertexShader =
      "varying vec3 reefWorld;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      #include <project_vertex>
      vec4 coralPos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        coralPos=instanceMatrix*coralPos;
      #endif
      reefWorld=(modelMatrix*coralPos).xyz;
    `,
      );
    shader.fragmentShader =
      "varying vec3 reefWorld; uniform float reefClock;\n" +
      FOCUS_GLSL +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      float reefDepth=.884-reefWorld.y;
      float lightNet=wFocus((reefWorld.xz+vec2(.26,.17)*reefDepth)/.84,reefClock);
      diffuseColor.rgb*=1.+smoothstep(.01,.19,reefDepth)*(lightNet*vec3(.92,1.24,1.36)-.06);
    `,
      );
  };
  return material;
}
export function relief(
  material: T.MeshStandardMaterial,
  map: T.Texture,
  depth: number,
) {
  material.map = material.bumpMap = map;
  material.bumpScale = depth;
  surfaces.get(map)?.add(material);
  return material;
}
