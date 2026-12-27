import * as T from "three";
import type {
  Animal,
  CreateAnimalOptions,
  Quality,
  SpeciesId,
} from "procedural-animals";
import type { CoatLevels } from "./coatGeometry";
import { localAnimalLights } from "./animalLights";
import { coatPose } from "./coatPose";
import { probeLight } from "./probes";
import type { Cue, CueName } from "./cues";
import type { Solids } from "./solids";
import type { RangeMapId } from "./mapList";
import { castFor, habitat, type Habitat, type Resident } from "./habitats";

const calls: Partial<Record<SpeciesId, CueName>> = {
  rat: "scurry",
  chicken: "chickenSquawk",
  crow: "crowCaw",
  frog: "treeFrog",
  rabbit: "leafRustle",
  snake: "leafRustle",
  boar: "leafRustle",
};
const rest: Partial<Record<SpeciesId, string[]>> = {
  cat: ["groom", "slowblink"],
  rat: ["rear", "groom"],
  fox: ["listen"],
  dog: ["sniff"],
  chicken: ["eat"],
  frog: ["croak"],
  rabbit: ["periscope"],
  goat: ["chew"],
  boar: ["sniff"],
  deer: ["alert"],
  crow: ["eat"],
  bear: ["sniff"],
  lion: ["yawn"],
};

// Skinned bodies and fur shells are positioned in the skinning shader. A normal
// override would render the unposed animal at (0,0,0). Use a contact patch at
// the moving root for both presets and keep these meshes out of that pass.
function footprint(id: SpeciesId, wet: boolean) {
  const small = ["frog", "rat", "spider"].includes(id);
  const large = [
    "lion",
    "cow",
    "horse",
    "deer",
    "bear",
    "cheetah",
    "shark",
  ].includes(id);
  const w = small ? 0.14 : large ? 0.65 : 0.34;
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: { density: { value: wet ? 0.2 : 0.48 } },
    vertexShader: `varying vec2 p;
    void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform float density;
    void main(){gl_FragColor=vec4(.014,.009,.006,density*pow(max(0.,1.-dot(p,p)),2.2));}`,
  });
  const patch = new T.Mesh(
    new T.PlaneGeometry(2 * w, 3.8 * w).rotateX(-Math.PI / 2),
    mat,
  );
  patch.renderOrder = -2;
  return patch;
}

type Rig = Animal & {
  render: {
    setEnvironmentLight: (sh: T.SphericalHarmonics3, intensity: number) => void;
  };
};
// Two longer waves shift the route from pass to pass while keeping the
// whole swept path inside the surveyed rectangle. Tangent also drives IK.
export function route(
  h: Habitat,
  angle: number,
  seed: number,
  p: T.Vector3,
  v: T.Vector3,
) {
  const u = 1.41 * angle + seed,
    w = 1.67 * angle - seed;
  p.set(
    h.x + h.rx * (0.84 * Math.cos(angle) + 0.16 * Math.sin(u)),
    h.y,
    h.z + h.rz * (0.88 * Math.sin(angle) + 0.12 * Math.cos(w)),
  );
  v.set(
    h.rx * (-0.84 * Math.sin(angle) + 0.16 * 1.41 * Math.cos(u)),
    0,
    h.rz * (0.88 * Math.cos(angle) - 0.12 * 1.67 * Math.sin(w)),
  );
  return Math.atan2(v.x, v.z);
}

// A land rig advances its own hips and plants its feet. Move a point ahead
// along the path only when the animal catches up. A pause, hop or tight
// turn cannot drag a planted foot to a prescribed world position.
export function groundPatrol(
  a: Pick<Animal, "seed" | "position" | "heading" | "move" | "stop">,
  h: Habitat,
  angle: number,
) {
  const aim = new T.Vector3(),
    tangent = new T.Vector3();
  return (pace: number) => {
    if (pace <= 0) {
      a.stop();
      return;
    }
    const lead = Math.min(h.rx * 0.62, 0.13 + pace * 0.39);
    for (let i = 0; i < 8; i++) {
      route(h, angle, a.seed, aim, tangent);
      const gap = Math.hypot(aim.x - a.position.x, aim.z - a.position.z);
      if (gap >= lead * 0.97 || i === 7) break;
      angle += Math.min(0.33, (lead - gap) / tangent.length());
    }
    const heading = Math.atan2(aim.x - a.position.x, aim.z - a.position.z);
    const alignment = Math.cos(heading - a.heading);
    // Brake before pivoting. The rig handles acceleration, stride frequency,
    // support changes and the transition out of grooming or a crouch.
    const speed = pace * T.MathUtils.smoothstep(alignment, -0.35, 0.96);
    a.move({ speed, heading });
  };
}

function guide(
  a: Rig,
  h: Habitat,
  cue: Cue,
  high: boolean,
  angle: number,
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  sh?: T.SphericalHarmonics3,
  coat?: CoatLevels,
) {
  localAnimalLights(a.object);
  const skin = coatPose(renderer, a.object, coat);
  skin?.refresh();
  const shadow = footprint(a.id as SpeciesId, h.aquatic);
  const id = a.id as SpeciesId;
  const root = new T.Group();
  root.name = "Wildlife / " + id;
  root.add(a.object, shadow);
  root.traverse((o) => {
    o.userData.animal = true;
    o.userData.walkThrough = true;
  });
  const p = new T.Vector3(),
    v = new T.Vector3();
  const walk =
    a.gears.walk ||
    (id === "shark"
      ? 1.5
      : id === "fish"
        ? 0.22
        : id === "spider"
          ? 0.1
          : 0.38);
  const stride = Math.min(walk, h.rx * 1.16);
  const steer = groundPatrol(a, h, angle);
  let speed = 0,
    pause = 0,
    roam = 2 + (a.seed % 4),
    alarm = 0,
    interval = 0,
    elapsed = 0,
    resting = false,
    lod = -1,
    cycle = 0;
  let approached = false;
  let intensity = -1;
  // Shader skinning moves the vertices in world coordinates. Update the
  // conservative culling sphere for each draw, including the coat shells.
  const bounds: T.Sphere[] = [];
  const extent = Math.max(1.2, h.rx * 1.95);
  a.object.traverse((child: T.Object3D) => {
    if (
      child instanceof T.Mesh &&
      child.matrixAutoUpdate &&
      child.position.lengthSq() === 0
    ) {
      const sphere = new T.Sphere(a.position.clone(), extent);
      if (child instanceof T.InstancedMesh) child.boundingSphere = sphere;
      else child.geometry.boundingSphere = sphere;
      child.frustumCulled = true;
      bounds.push(sphere);
    }
  });
  const actions = rest[id]?.filter((name) => a.actions.includes(name));
  return {
    root,
    update(dt: number, eye: T.Vector3, shot: boolean) {
      if (sh && intensity !== scene.environmentIntensity) {
        intensity = scene.environmentIntensity;
        a.render.setEnvironmentLight(sh, intensity);
      }
      const distance = eye.distanceToSquared(a.position);
      const next =
        distance > (lod === 2 ? 169 : 196)
          ? 2
          : distance > (lod > 0 ? 25 : 36)
            ? 1
            : 0;
      if (next !== lod) {
        lod = next;
        a.setLod(next);
        a.setQuality(
          next === 2 ? "crowd" : next === 1 ? "low" : high ? "high" : "medium",
        );
      }
      elapsed += dt;
      if (shot || (!approached && distance < 5)) {
        if (alarm <= 0) {
          a.stopAction();
          const call = calls[id];
          if (call)
            cue(call, a.position, {
              gain: 0.49,
              pitch: 0.94 + 0.03 * (a.seed % 5),
            });
        }
        alarm = 1.35 + 0.09 * (a.seed % 7);
        pause = 0;
        resting = false;
        roam = 3;
      }
      approached = distance < (approached ? 9 : 5);
      // Never decimate a moving gait. Distant rigs already interpolate IK.
      if (elapsed <= 0 || (resting && next > 0 && elapsed < 1 / 36)) return;
      dt = Math.min(0.08, elapsed);
      elapsed = 0;
      alarm = Math.max(0, alarm - dt);
      interval += dt;
      if (pause > 0) pause = Math.max(0, pause - dt);
      else if (!h.aquatic && (roam -= dt) <= 0 && !alarm) {
        pause = 2.2 + 1.9 * Math.sin(++cycle * 2.7 + a.seed) ** 2;
        roam = 2.6 + 3 * Math.sin(cycle * 1.2 + a.seed) ** 2;
      }
      const target = alarm
        ? Math.min(stride * 2.7, h.rx * 1.95)
        : pause
          ? 0
          : stride * (0.9 + 0.15 * Math.sin(interval * 1.7 + a.seed));
      if (h.aquatic) {
        speed = T.MathUtils.damp(speed, target, alarm ? 7 : 5, dt);
        route(h, angle, a.seed, p, v);
        angle += (dt * speed) / v.length();
        const heading = route(h, angle, a.seed, p, v);
        p.y += 0.046 * Math.sin(interval * 0.71);
        a.follow(p, v.setLength(speed), { heading });
      } else {
        const stopped = pause > 0 && a.speed < 0.015;
        if (!pause && resting) a.stopAction();
        if (stopped && !resting && actions?.length)
          void a.play(actions[cycle % actions.length]);
        resting = stopped;
        steer(target);
      }
      a.lookAt(!h.aquatic && distance < 25 && !alarm ? eye : null);
      a.update(dt);
      skin?.invalidate();
      for (const sphere of bounds) sphere.center.copy(a.position);
      shadow.position.set(a.position.x, 0.006, a.position.z);
      shadow.rotation.y = a.heading;
      root.userData.at = a.position;
    },
    prepare(view: T.Frustum) {
      skin?.refresh(view);
    },
    dispose() {
      root.removeFromParent();
      skin?.dispose();
      a.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
}

// The upstream types expose Animal but omit its (species, data, options)
// constructor. Use the same entry point as createAnimal after worker transfer.
type Build = new (
  species: object,
  data: unknown,
  options: CreateAnimalOptions,
) => Rig;
export function rangeFauna(
  scene: T.Scene,
  map: RangeMapId,
  visit: number,
  high: boolean,
  cue: Cue,
  renderer: T.WebGLRenderer,
) {
  const roster = castFor(
    map,
    new URLSearchParams(location.search).get("animal"),
    visit,
  );
  const actors: ReturnType<typeof guide>[] = [];
  const view = new T.Frustum(),
    lens = new T.Matrix4();
  const group = new T.Group();
  group.name = "Range wildlife";
  group.userData.expected = roster.length;
  scene.add(group);
  let disposed = false,
    worker: Worker | undefined,
    cancel: (() => void) | undefined;
  let light: T.SphericalHarmonics3 | undefined;
  const quality: Quality = high ? "high" : "medium";
  async function spawn(spec: Resident, h: Habitat) {
    const engine = await import("procedural-animals");
    if (disposed) return;
    const source = await engine.loadSpecies(spec.id);
    if (disposed) return;
    const w = (worker ??= new Worker(
      new URL("./fauna.worker.ts", import.meta.url),
      { type: "module" },
    ));
    const payload = await new Promise<{
      data: unknown;
      levels?: CoatLevels;
    } | null>((resolve, reject) => {
      const deadline = setTimeout(
        () => reject(new Error("Wildlife build timed out")),
        15000,
      );
      cancel = () => {
        clearTimeout(deadline);
        resolve(null);
      };
      w.onmessage = ({ data: m }) => {
        if (m.type === "done" || m.type === "error") clearTimeout(deadline);
        if (m.type === "done") resolve(m);
        if (m.type === "error") reject(new Error(m.message));
      };
      w.onerror = (e) => {
        clearTimeout(deadline);
        reject(new Error(e.message));
      };
      w.postMessage({
        task: "all",
        species: spec.id,
        opts: { seed: spec.seed, variant: spec.variant, age: "adult", quality },
      });
    });
    if (disposed || !payload) return;
    const angle = (spec.seed % 7) * 0.81;
    const position = new T.Vector3();
    const heading = route(h, angle, spec.seed, position, new T.Vector3());
    const a = new (engine.Animal as unknown as Build)(source, payload.data, {
      position,
      quality,
      heading,
      water: h.aquatic ? () => 0.86 : undefined,
      ground: () => 0,
      castShadow: false,
      receiveShadow: high,
    });
    const actor = guide(
      a,
      h,
      cue,
      high,
      angle,
      scene,
      renderer,
      light,
      payload.levels,
    );
    if (map === "jungle" && spec.id === "boar") {
      const grass = scene.getObjectByName("Elephant grass");
      if (grass) grass.userData.forager = a.position;
    }
    actors.push(actor);
    group.add(actor.root);
  }
  return {
    group,
    async start(solids: Solids | null) {
      light = probeLight(scene.environment);
      const reserved: Habitat[] = [];
      try {
        for (const [i, spec] of roster.entries()) {
          const h = habitat(spec.id, solids, i ? 1 : -1, reserved);
          if (!h || disposed) continue;
          reserved.push(h);
          try {
            await spawn(spec, h);
          } catch (err) {
            worker?.terminate();
            worker = undefined;
            if (!disposed) console.warn("Wildlife build failed", spec.id, err);
          }
        }
      } finally {
        worker?.terminate();
        worker = undefined;
        cancel = undefined;
      }
    },
    prepare(camera: T.Camera) {
      view.setFromProjectionMatrix(
        lens.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
      for (const a of actors) a.prepare(view);
    },
    update(dt: number, eye: T.Vector3, alarm: boolean) {
      for (const a of actors) a.update(dt, eye, alarm);
    },
    dispose() {
      disposed = true;
      cancel?.();
      worker?.terminate();
      for (const a of actors) a.dispose();
      group.removeFromParent();
    },
  };
}
