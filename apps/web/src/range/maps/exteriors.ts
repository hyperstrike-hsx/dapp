import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Kit, RangeEnvironment } from "../kit";

// All vista meshes use world coordinates in the Blender source. Their
// fixtures arrive after the initial scene inventory.
export function exterior(
  kit: Kit,
  manager: T.LoadingManager,
  name: "cathedral-vista" | "lantern-quarter" | "lagoon-club",
  range?: RangeEnvironment,
  finishes?: Record<string, T.MeshStandardMaterial | T.MeshBasicMaterial>,
) {
  let retired = false;
  const group = new T.Group();
  group.name = name;
  kit.scene.add(group);
  kit.track({
    dispose() {
      retired = true;
      group.removeFromParent();
    },
  });
  const compact =
    name === "lantern-quarter" &&
    globalThis.matchMedia?.("(pointer: coarse)").matches;
  new GLTFLoader(manager).load(
    "/scenery/" + name + (compact ? "-mobile" : "") + ".glb",
    ({ scene }) => {
      scene.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        for (const m of [o.material].flat()) m.dispose();
        if (retired) {
          o.geometry.dispose();
          return;
        }
        const geo = kit.track(o.geometry);
        // The GLB contains one centred prototype per design. Keep all copies
        // in a single draw while retaining independent hit IDs and fragments.
        if (o.name.startsWith("Fixture_")) {
          const coords: number[] = o.userData.placements;
          const sites: import("../kit").Transform[] = [];
          for (let i = 0; i < coords.length; i += 3)
            sites.push({ position: [coords[i], coords[i + 1], coords[i + 2]] });
          const light = kit.track(
            new T.MeshBasicMaterial({
              vertexColors: true,
              side: T.DoubleSide,
              color: new T.Color(2.6, 1.52, 0.94),
            }),
          );
          const fixtures = kit.instances(geo, light, sites, true, false);
          fixtures.name = o.name;
          kit.late.register?.([fixtures], "bulb");
          return;
        }
        const baked = name === "cathedral-vista" || o.name === "Shoji";
        const material =
          finishes?.[o.name] ??
          kit.track(
            baked
              ? new T.MeshBasicMaterial({
                  vertexColors: true,
                  side: T.DoubleSide,
                  fog: false,
                  color:
                    o.name === "Shoji"
                      ? new T.Color(2.6, 1.52, 0.94)
                      : new T.Color(1.05, 0.94, 0.98),
                })
              : new T.MeshStandardMaterial({
                  vertexColors: true,
                  side: T.DoubleSide,
                  roughness: 0.79,
                }),
          );

        if (name === "lagoon-club") {
          const positions = [1.95, -2.35, -22.35].flatMap((z) =>
            o.name === "Chaise"
              ? [-0.88, 0.88].map((dz) => ({
                  position: [-7.15, 0, z + dz] as T.Vector3Tuple,
                }))
              : [{ position: [-7.55, 0, z] as T.Vector3Tuple }],
          );
          const m = kit.track(
            kit.instances(geo, material, positions, true, true),
          );
          m.name = o.name;
          // This export finishes after dressVenue has drained the initial targets.
          range?.registerBreakable?.([m], "timber");
          return;
        }
        material.vertexColors = true;
        material.side = T.DoubleSide;
        const mesh = new T.Mesh(geo, material);
        mesh.name = o.name;
        mesh.userData.walkThrough = true;
        mesh.userData.infrastructure = true;
        kit.shootable.push(mesh);
        if (o.name === "Glazing" || o.name === "Shoji" || material.userData.fixtureKind) {
          mesh.userData.fixtureKind = "pane";
          mesh.userData.penetrable = mesh.userData.fragile = true;
        }
        group.add(mesh);
      });
    },
  );
}
