import finishes from "./finishes.json";
import { directions } from "./venue";
import { relief, surface, streamFinish } from "./surfaces";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { RangeEnvironment, RangeOptions } from "../kit";
import type { RangeMapId } from "../mapList";

type Mount = [x: number, y: number, z: number, yaw?: number, scale?: number];
type Layout = { mounts: Mount[]; indoor?: boolean };

// Origin is the bearing for Backwater and the waterline for Atoll. Interior
// locations follow individual girders, vault centres and suspension points.
export const landmarks: Record<RangeMapId, Layout> = {
  foundry: {
    indoor: true,
    mounts: [
      [-2.52, 4.68, -4.4, 0.28],
      [2.48, 4.68, -16.8, -0.4],
    ],
  },
  courtyard: {
    mounts: [
      [-11, 0, -33, 0.28, 1.34],
      [14.1, 0, -20.6, -0.31, 1.18],
    ],
  },
  reactor: {
    indoor: true,
    mounts: [
      [0, 8.18, -5],
      [0, 8.18, -21],
    ],
  },
  piazza: { mounts: [[-11.4, 0, -40, 0.12, 1.41]] },
  rooftop: { mounts: [[7.7, 0, -32.4, 0.22, 1.18]] },
  metro: {
    indoor: true,
    mounts: [
      [4.51, 5.75, -3.58, -0.34],
      [-4.51, 5.75, -16.2, 0.28],
    ],
  },
  docks: { mounts: [[-23, -4, -57, 0.18, 1.27]] },
  hangar: { indoor: true, mounts: [[-4.31, 7.92, -6, 0.23]] },
  bazaar: {
    indoor: true,
    mounts: [-2, -8, -14, -20].flatMap((z): Mount[] => [
      [-3.72, 4.91, z],
      [3.72, 4.91, z, 0.22],
    ]),
  },
  outpost: { mounts: [[13, 0, -33, -0.66, 1.21]] },
  yard: { mounts: [[-9, 0, -40, 0.34, 1.46]] },
  vault: {
    indoor: true,
    mounts: [-3, -14, -25].flatMap((z): Mount[] => [
      [-5, 6.43, z],
      [5, 6.43, z],
    ]),
  },
  canal: { mounts: [[-6, 21, -36, 0.37, 1.1]] },
  ruin: {
    mounts: [
      [-11.8, 4.46, -16.7, 0.1, 0.42],
      [11.8, 4.46, -7, -0.07, 0.41],
    ],
  },
  glasshouse: {
    indoor: true,
    mounts: [-2, -11, -20].flatMap((z): Mount[] => [
      [-5.37, 5.29, z],
      [5.37, 5.29, z, 1.86],
    ]),
  },
  dam: { mounts: [[-34, 57.96, -96, -Math.PI / 2]] },
  cinema: {
    indoor: true,
    mounts: [
      [-6.25, 6.8, -5, 0.81],
      [6.25, 6.8, -5, 2.38],
    ],
  },
  office: {
    indoor: true,
    mounts: [
      [-4.65, 5, -3],
      [4.65, 5, -3, 0.82],
      [-4.65, 5, -16, 1.1],
      [4.65, 5, -16],
    ],
  },
  atoll: { mounts: [[32, 0.884, -34, -0.88, 0.84]] },
  hospital: {
    indoor: true,
    mounts: [
      [-4.86, 3.98, -3, 0.25],
      [4.97, 3.98, -15, -0.5],
    ],
  },
  jungle: { mounts: [[0, 0, -31.2, -0.04, 1.17]] },
  cathedral: {
    indoor: true,
    mounts: [
      [-4.6, 8.2, -4.5],
      [4.6, 8.2, -4.5],
      [-4.6, 8.2, -21.9],
      [4.6, 8.2, -21.9],
    ],
  },
  matsuri: {
    indoor: true,
    mounts: [8.8, -3.78, -15.8, -27.9].map((z) => [0, 5.91, z + 0.39]),
  },
  eclipse: {
    indoor: true,
    mounts: [
      [-6.86, 5.78, -1.3, 0.5],
      [6.86, 5.78, -13.1, -0.48],
    ],
  },
};

export function sheet(id: RangeMapId) {
  return finishes[id];
}

function finish(atlas: T.Texture) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map: atlas,
    bumpMap: atlas,
    bumpScale: 0.012,
    roughness: 1,
    metalness: 1,
    side: T.DoubleSide,
  });
  // GLB UVs have their origin at top left. The four isolated islands
  // select the physical finish without a material switch per fitting.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <roughnessmap_fragment>",
        `
      #include <roughnessmap_fragment>
      bool metal = vMapUv.y < .5;
      bool leftCell = vMapUv.x < .5;
      float grain = dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722));
      roughnessFactor = (metal ? (leftCell ? .43 : .55) : (leftCell ? .9 : .65)) - .18*grain;
    `,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `
      #include <metalnessmap_fragment>
      metalnessFactor = metal ? (leftCell ? .81 : .58) : .025;
    `,
      );
  };
  return material;
}

export function addLandmarks(
  id: RangeMapId,
  options: RangeOptions,
  range: RangeEnvironment,
  heads: T.Group[],
) {
  const { scene, loadingManager, renderer } = options;
  const layout = landmarks[id];
  const url = "/scenery/details/";
  const atlas = new T.TextureLoader(loadingManager).load(
    url + sheet(id) + ".webp",
  );
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.flipY = false;
  atlas.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const body = finish(atlas);
  const glow = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.27,
    side: T.DoubleSide,
    metalness: 0.1,
  });
  // Tint luminous parts with the painted vertex colour, keeping room fog.
  glow.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 2.45;",
    );
  };
  const group = new T.Group();
  group.name = "Architecture / " + id;
  const geometry = new Set<T.BufferGeometry>();
  const extras: T.Material[] = [];
  const tanks: T.InstancedMesh[] = [];
  const wallSources: T.Texture[] = [];
  function wall(copper: boolean) {
    const map = copper
      ? surface(options, "copper", 24 / 0.472, 4 / 0.472)
      : surface(options, "ashlar", 16 / 0.472, 8 / (0.028 * 22.9));
    map.flipY = false;
    const m = relief(
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: copper ? 0.43 : 0.88,
        metalness: copper ? 0.64 : 0,
        side: T.DoubleSide,
      }),
      map,
      copper ? 0.006 : 0.026,
    );
    extras.push(m);
    wallSources.push(map);
    return m;
  }
  let disposed = false;
  streamFinish(options, atlas, url + sheet(id), 0.0012, true)?.add(body);
  let rotor: T.Mesh | undefined;
  new GLTFLoader(loadingManager).load(
    url + id + ".glb",
    (gltf) => {
      const defaults = new Set<T.Material>();
      gltf.scene.traverse((part) => {
        if (!(part instanceof T.Mesh)) return;
        for (const m of [part.material].flat()) defaults.add(m);
        if (disposed) {
          part.geometry.dispose();
          return;
        }
        geometry.add(part.geometry);
        const name = part.name;
        const liquid = name === "Water" || name === "Wine";
        const lamp = name === "Glow";
        if (lamp || liquid || ["Pottery", "Case", "Pressure"].includes(name)) {
          const sites: [number, number, number][] =
            id === "foundry"
              ? [
                  [-5.34, 1.3, 0],
                  [6, -2, 0.25],
                ]
              : directions[id].sites;
          let material = lamp ? glow : body;
          if (liquid) {
            material = new T.MeshStandardMaterial({
              color: name === "Wine" ? 0x42552a : 0x78c3bc,
              transparent: true,
              opacity: 0.76,
              roughness: 0.14,
              metalness: 0.26,
              side: T.DoubleSide,
              vertexColors: true,
            });
            extras.push(material);
          }
          const mesh = new T.InstancedMesh(
            part.geometry,
            material,
            lamp ? layout.mounts.length : sites.length,
          );
          mesh.name = lamp ? id + " / Glow" : "Stock / " + name;
          mesh.receiveShadow = !lamp;
          if (name === "Case") {
            const white = new T.Color(0xffffff);
            for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, white);
          }
          const matrix = new T.Matrix4();
          if (lamp) {
            layout.mounts.forEach(([x, y, z, a = 0, k = 1], i) =>
              mesh.setMatrixAt(
                i,
                matrix
                  .makeRotationY(a)
                  .scale(new T.Vector3(k, k, k))
                  .setPosition(x, y, z),
              ),
            );
            mesh.userData.hazard = "electric";
          } else {
            sites.forEach(([x, z, a], i) => {
              const dx = id === "metro" ? 0 : Math.sign(x) * 1.12,
                dz = id === "metro" ? 1.1 : 0.38;
              const k = 1 + (i % 3) * 0.09;
              mesh.setMatrixAt(
                i,
                matrix
                  .makeRotationY(a + 0.18 * i)
                  .scale(new T.Vector3(k, k, k))
                  .setPosition(
                    x + dx * Math.cos(a) + dz * Math.sin(a),
                    0,
                    z - dx * Math.sin(a) + dz * Math.cos(a),
                  ),
              );
            });
          }
          if (liquid)
            Object.assign(mesh.userData, {
              hazard: "liquid",
              contents: name.toLowerCase(),
            });
          if (name === "Pressure") {
            mesh.userData.hazard = "pressure";
            mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
            range.shootable.push(mesh);
            tanks.push(mesh);
          } else
            range.registerBreakable?.(
              [mesh],
              lamp
                ? "bulb"
                : liquid
                  ? "glass"
                  : name === "Case"
                    ? "timber"
                    : "ceramic",
            );
          group.add(mesh);
          return;
        }
        const shell =
          name === "Copper" || name === "Drum" ? wall(name === "Copper") : body;
        // Share the castings across all displays. They must rise and turn
        // with the head, clear of the skin preview and the stationary dial.
        if (part.name === "Crown") {
          for (const head of heads) {
            const trim = new T.Mesh(part.geometry, body);
            trim.name = id + " / Crown";
            trim.receiveShadow = true;
            trim.userData.trim = trim.userData.walkThrough = true;
            head.add(trim);
          }
          return;
        }
        for (const [x, y, z, yaw = 0, k = 1] of layout.mounts) {
          const lit = part.name === "Glow";
          const mesh = new T.Mesh(part.geometry, lit ? glow : shell);
          mesh.name = id + " / " + part.name;
          mesh.position.set(x, y, z);
          mesh.rotation.order = "YXZ";
          mesh.rotation.y = yaw;
          mesh.scale.setScalar(k);
          mesh.userData.infrastructure = mesh.userData.walkThrough = true;
          mesh.castShadow = !!layout.indoor && !lit;
          mesh.receiveShadow = !lit;
          if (lit) {
            mesh.userData.fixtureKind = "bulb";
            mesh.userData.penetrable = mesh.userData.fragile = true;
          }
          range.shootable.push(mesh);
          if (part.name === "Wheel") rotor = mesh;
          group.add(mesh);
        }
      });
      for (const m of defaults) m.dispose();
      if (!disposed) scene.add(group);
    },
    undefined,
    (error) => console.warn("Could not load architecture", id, error),
  );
  const update = range.update,
    dispose = range.dispose;
  if (id === "atoll" || id === "canal") {
    range.update = (now) => {
      update(now);
      const t = now * 0.001;
      if (rotor) rotor.rotation.z = -t * 0.144;
      if (id === "atoll") {
        for (const boat of group.children) {
          if (boat instanceof T.InstancedMesh || boat.name.startsWith("Stock /")) continue;
          boat.position.y =
            0.884 + 0.087 * Math.sin(1.02 * t) + 0.031 * Math.sin(1.91 * t);
          boat.rotation.z = 0.018 * Math.sin(0.85 * t);
          boat.rotation.x = 0.034 * Math.sin(1.17 * t + 0.8);
        }
      }
    };
  }
  range.dispose = () => {
    disposed = true;
    group.removeFromParent();
    for (const g of geometry) g.dispose();
    for (const tank of tanks) tank.dispose();
    for (const source of wallSources) source.dispose();
    for (const mat of extras) {
      mat.dispose();
    }
    atlas.dispose();
    body.dispose();
    glow.dispose();
    dispose();
  };
}
