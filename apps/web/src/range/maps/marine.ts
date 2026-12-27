import { offshore } from "./offshore";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Kit } from "../kit";
import type { Cue } from "../cues";
import { tidePool } from "./tidePool";

type V = [number, number, number];
type Clock = { value: number };
// Each species shares one indexed skin and one swimming cycle. Per-vertex
// weights isolate the flexible fins, legs, sucker rows and muscular tail.
export function anatomy(kit: Kit, time: Clock) {
  const parts: T.BufferGeometry[] = [];
  function skin(
    g: T.BufferGeometry,
    c: number | ((x: number, y: number, z: number) => number),
    weight = 0,
    phase = 0,
  ) {
    const p = g.attributes.position,
      rgb = new T.Color(),
      cols = new T.Float32BufferAttribute(new Float32Array(p.count * 3), 3),
      motion = new T.Float32BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) {
      rgb.setHex(
        typeof c === "number" ? c : c(p.getX(i), p.getY(i), p.getZ(i)),
      );
      cols.setXYZ(i, rgb.r, rgb.g, rgb.b);
      motion.setXY(i, weight, phase);
    }
    g.setAttribute("color", cols);
    g.setAttribute("flex", motion);
    parts.push(g);
    return motion;
  }
  function oval(c: number, p: V, r: V, rx = 0, ry = 0, w = 0, phase = 0) {
    skin(
      new T.SphereGeometry(1, 10, 7)
        .scale(...r)
        .rotateX(rx)
        .rotateY(ry)
        .translate(...p),
      c,
      w,
      phase,
    );
  }
  function batch(
    name: string,
    n: number,
    bend: string,
    detail = "",
    rough = 0.34,
    tideShader = "",
  ) {
    const g = kit.track(mergeGeometries(parts));
    parts.forEach((p) => p.dispose());
    parts.length = 0;
    const m = kit.track(
      new T.MeshStandardMaterial({
        roughness: rough,
        vertexColors: true,
        metalness: 0.09,
        side: T.DoubleSide,
      }),
    );
    if (tideShader)
      g.setAttribute(
        "tide",
        new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(
          T.DynamicDrawUsage,
        ),
      );
    m.customProgramCacheKey = () => bend + detail + tideShader;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.seconds = time;
      shader.vertexShader =
        (tideShader ? "attribute vec3 tide;varying float response;" : "") +
        "uniform float seconds;attribute vec2 flex;varying vec3 skinAt;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        skinAt=position;
        ${tideShader ? "response=tide.y;" : ""}
        float id=float(gl_InstanceID);
        float beat=seconds*(8.+fract(id*.37)*4.)+id*2.4;
        ${bend}
      `,
        );
      shader.fragmentShader =
        (tideShader ? "varying float response;" + tideShader : "") +
        "varying vec3 skinAt;uniform float seconds;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `
        #include <color_fragment>
        ${detail}
      `,
        );
    };
    const mesh = kit.track(new T.InstancedMesh(g, m, n));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name = name;
    mesh.userData.animal = true;
    mesh.frustumCulled = false;
    kit.probeHidden.push(mesh);
    kit.scene.add(mesh);
    return mesh;
  }
  return { skin, oval, batch };
}

export function marineLife(kit: Kit, time: Clock, cue?: Cue) {
  const pool = tidePool(kit, anatomy(kit, time)),
    sea = offshore(kit, time, anatomy(kit, time), cue);
  return {
    scare: pool.flee,
    update(dt: number) {
      pool.update(time.value, dt);
      sea();
    },
  };
}
