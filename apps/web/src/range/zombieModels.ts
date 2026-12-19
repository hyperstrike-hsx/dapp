import * as THREE from "three";
import { leanAssets } from "./touch";
import { infectedSurface, infectionMap } from "./infectedSurface";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

// Skinned zombies for the wave mode: twelve bodies on two skeletons, each skeleton
// with its own retargeted clips. Files are in centimetres, Z-up under a rotated
// rig root, and animate in place. See public/models/README.md for the source.

const BASE = "/models/zombies";
/** Rig units are centimetres; this also brings the ~1.65 m bodies up to the height the mode is tuned for. */
export const MODEL_SCALE = 0.0105;

export type Skeleton = "male" | "female";
const CLIPS = ["attackLeft", "attackRight", "alert", "run", "shamble", "walk", "aggressive", "limp"] as const;
export type ClipKey = (typeof CLIPS)[number];
export const GAITS: ClipKey[] = ["shamble", "limp", "walk", "aggressive", "run"];

export type ZombieLibrary = {
  noise: THREE.Texture;
  atlases: THREE.Texture[];
  texture: (name: string) => THREE.Texture;
  variants: Array<{
    scene: THREE.Object3D;
    skeleton: Skeleton;
    stature: number;
    girth: number;
    faceSheet: number;
    sculpt?: "hollow" | "wasting";
  }>;
  clips: Record<Skeleton, Record<ClipKey, THREE.AnimationClip>>;
  /** Ground speed each gait covers at normal playback, in metres per second at scale 1. */
  pace: Record<Skeleton, Record<ClipKey, number>>;
  dispose: () => void;
};

export type ZombieModel = {
  object: THREE.Object3D;
  stature: number;
  girth: number;
  surface: ReturnType<typeof infectedSurface>;
  pieces: Map<string, THREE.SkinnedMesh>;
  dispose: () => void;
  skeleton: Skeleton;
  mixer: THREE.AnimationMixer;
  bone: (name: string) => THREE.Bone;
};

/** Bone names as GLTFLoader stores them ("bip L Forearm" becomes "bip_L_Forearm"). */
const node = (name: string) => THREE.PropertyBinding.sanitizeNodeName(name);
let shared: Promise<ZombieLibrary> | null = null;

/**
 * The bodies and their clips. Fetched and parsed once for the page: `dispose` on the result only
 * gives back what a renderer holds for it, so the next range (which has a renderer of its own)
 * gets the same library without the wait.
 */
export function loadZombies(): Promise<ZombieLibrary> {
  shared ??= fetchZombies().catch((error) => {
    shared = null;
    throw error;
  });
  return shared;
}

// Vite packs one rig per GLB. The first body of each family carries its
// animation set. No relative .bin URLs, duplicate clip meshes or palette stubs.
async function request(path: string) {
  for (let attempt = 0; ; attempt++) {
    const control = new AbortController();
    const timeout = setTimeout(() => control.abort(), 8000);
    try {
      const response = await fetch(BASE + "/" + path, {
        signal: control.signal,
        cache: attempt ? "reload" : "default",
      });
      if (!response.ok) throw Error(path + " returned " + response.status);
      const bytes = await response.arrayBuffer();
      const magic = new DataView(bytes).getUint32(0);
      const valid = path.endsWith(".webp")
        ? magic === 0x52494646 && new DataView(bytes).getUint32(8) === 0x57454250
        : path.endsWith(".jpg")
          ? magic >>> 8 === 0xffd8ff
          : magic === 0x676c5446;
      if (!valid) throw Error("Invalid asset " + path);
      return bytes;
    } catch (error) {
      if (attempt) throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}
async function fetchZombies(): Promise<ZombieLibrary> {
  const loader = new GLTFLoader();
  const suffix = leanAssets() ? "-lite.glb" : ".glb";
  const clips = { male: {}, female: {} } as ZombieLibrary["clips"];
  const pace = { male: {}, female: {} } as ZombieLibrary["pace"];
  const families: Skeleton[] = ["male", "female"];
  const stock = ["hollow0", "wasting0", "wasting1"];
  const names = [
    "gear",
    "trousers",
    "detail",
    "face-0",
    "face-1",
    "face-2",
    "face-3",
    "face-4",
    ...stock,
    ...stock.map((n) => n + "-normal"),
  ];
  const textures = Promise.all(
    names.map(async (name) => {
      const normal = name.endsWith("-normal");
      const webp = normal || stock.includes(name);
      try {
        const bytes = await request(webp ? name + ".webp" : (leanAssets() ? "lean/" : "") + name + ".jpg");
        const url = URL.createObjectURL(new Blob([bytes], { type: webp ? "image/webp" : "image/jpeg" }));
        try {
          const texture = await new THREE.TextureLoader().loadAsync(url);
          if (!normal) texture.colorSpace = THREE.SRGBColorSpace;
          texture.flipY = false;
          texture.anisotropy = 4;
          return texture;
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch (error) {
        console.warn("Missing infected texture", name, error);
        // Transparent texel leaves the vertex material in place.
        const blank = new THREE.DataTexture(normal ? new Uint8Array([128, 128, 255, 255]) : new Uint8Array(4), 1, 1);
        blank.needsUpdate = true;
        return blank;
      }
    }),
  );
  const bodies = await Promise.all(
    families.flatMap((skeleton) =>
      Array.from("ABCDEF", async (letter, i) => {
        try {
          const bytes = await request("crew/" + skeleton + "-" + letter + (letter === "F" ? ".glb" : suffix));
          const { scene, animations } = await loader.parseAsync(bytes, "");
          for (const joint of ["bip L Foot", "bip Head", "bip Pelvis", "bip Spine1"]) {
            if (!scene.getObjectByName(node(joint))) throw Error("Incomplete skeleton " + skeleton + letter);
          }
          for (const piece of ["trunk", "head", "arm0", "arm1", "leg0", "leg1"]) {
            const mesh = scene.getObjectByName(piece);
            if (
              !(mesh instanceof THREE.SkinnedMesh) ||
              !mesh.geometry.hasAttribute("_finish") ||
              !mesh.geometry.hasAttribute("uv")
            )
              throw Error("Missing infected section " + piece);
          }
          if (letter === "A") {
            const set = Object.fromEntries(animations.map((c) => [c.name, c]));
            if (!CLIPS.every((key) => set[key]?.duration > 0)) throw Error("Missing animations for " + skeleton);
            clips[skeleton] = set as ZombieLibrary["clips"][Skeleton];
          }
          if (letter === "F")
            return {
              scene,
              skeleton,
              faceSheet: 0,
              sculpt: skeleton === "male" ? ("hollow" as const) : ("wasting" as const),
              stature: skeleton === "male" ? 1.03 : 0.98,
              girth: skeleton === "male" ? 0.94 : 0.8,
            };
          const id = i + (skeleton === "female" ? 5 : 0);
          return {
            scene,
            skeleton,
            faceSheet: Math.floor(((id + 5) % 10) / 2),
            stature: [1.04, 1.02, 1.01, 1.05, 0.975, 0.95, 0.98, 1.02, 0.92, 1][id],
            girth: [1.02, 0.81, 0.89, 1.06, 0.94, 0.79, 0.86, 0.9, 0.82, 0.97][id],
          };
        } catch (error) {
          console.warn("Skipping unavailable body", skeleton, letter, error);
          return null;
        }
      }),
    ),
  );
  const variants = bodies.filter((body) => body !== null).filter((body) => !!clips[body.skeleton].walk);
  const atlases = await textures;
  if (!variants.length) {
    atlases.forEach((texture) => texture.dispose());
    throw Error("No animated zombie rigs available");
  }
  const noise = infectionMap();
  const geometries: THREE.BufferGeometry[] = [];
  for (const { scene } of variants) {
    scene.updateMatrixWorld(true);
    scene.traverse((child) => {
      if (!(child instanceof THREE.SkinnedMesh)) return;
      child.castShadow = true;
      child.frustumCulled = false;
      geometries.push(child.geometry);
    });
  }
  const skeletons = families.filter((skeleton) => !!clips[skeleton].walk);
  // How far a foot sweeps under the body tells how fast each gait really covers ground,
  // so playback can be matched to movement and feet do not slide.
  const foot = new THREE.Vector3();
  for (const skeleton of skeletons) {
    const sample = cloneSkinned(variants.find((variant) => variant.skeleton === skeleton)!.scene);
    const mixer = new THREE.AnimationMixer(sample);
    const feet = ["L", "R"].map((side) => sample.getObjectByName(node("bip " + side + " Foot"))!);
    for (const key of CLIPS) {
      const clip = clips[skeleton][key];
      const action = mixer.clipAction(clip);
      action.play();
      // A foot travels back under the body and forward again once per stride, however many strides the clip holds.
      const travel = [0, 0],
        lastZ = [0, 0];
      for (let i = 0; i <= 64; i += 1) {
        mixer.setTime((clip.duration * i) / 64);
        sample.updateMatrixWorld(true);
        feet.forEach((joint, j) => {
          joint.getWorldPosition(foot);
          if (i > 0) travel[j] += Math.abs(foot.z - lastZ[j]);
          lastZ[j] = foot.z;
        });
      }
      action.stop();
      pace[skeleton][key] = (Math.max(...travel) * MODEL_SCALE) / clip.duration;
    }
    mixer.uncacheRoot(sample);
  }

  return {
    noise,
    atlases,
    texture: (name) => atlases[names.indexOf(name)],
    variants,
    clips,
    pace,
    dispose() {
      geometries.forEach((geometry) => geometry.dispose());
      noise.dispose();
      atlases.forEach((texture) => texture.dispose());
    },
  };
}

/** An independent copy of one body, with its own skeleton and mixer. */
export function createZombieModel(library: ZombieLibrary, index: number): ZombieModel {
  const variant = library.variants[index % library.variants.length];
  const object = cloneSkinned(variant.scene);
  object.scale.setScalar(MODEL_SCALE);
  const pieces = new Map<string, THREE.SkinnedMesh>();
  const eyeCenter = object.getObjectByName("head")!.userData.eyeCenter;
  const { texture } = library;
  const surface = infectedSurface(
    library.noise,
    {
      face: texture(variant.sculpt ? variant.sculpt + "0" : "face-" + variant.faceSheet),
      gear: texture(variant.sculpt === "wasting" ? "wasting1" : "gear"),
      legs: texture("trousers"),
      detail: texture("detail"),
      normal: variant.sculpt ? texture(variant.sculpt + "0-normal") : undefined,
      shirtNormal: variant.sculpt === "wasting" ? texture("wasting1-normal") : undefined,
    },
    eyeCenter,
  );
  let skeleton: THREE.Skeleton | undefined;
  object.traverse((mesh) => {
    if (!(mesh instanceof THREE.SkinnedMesh)) return;
    // SkeletonUtils clones a skeleton per mesh. Share just one bone texture per body.
    skeleton ??= mesh.skeleton;
    mesh.skeleton = skeleton;
    mesh.material = surface.material;
    pieces.set(mesh.name, mesh);
  });
  return {
    object,
    surface,
    pieces,
    stature: variant.stature,
    girth: variant.girth,
    dispose() {
      surface.material.dispose();
      skeleton?.dispose();
    },
    skeleton: variant.skeleton,
    mixer: new THREE.AnimationMixer(object),
    bone: (name) => {
      const found = object.getObjectByName(node(name));
      if (!found) throw new Error(`Zombie rig has no bone "${name}"`);
      return found as THREE.Bone;
    },
  };
}
