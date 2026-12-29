import { queueSurface } from "./maps/surfaces";
import * as T from "three";
import type { RangeOptions } from "./kit";

// Upper left, upper right, lower left, lower right. Keep all four samples in
// one upload. Roughness, hue and wear still come from the original material.
const sheets = {
  mineral: ["concrete", "brick", "plaster", "marble"],
  metal: ["brushed", "painted", "iron", "brass"],
  organic: ["oak", "timber", "bark", "leaf"],
  soft: ["canvas", "felt", "leather", "paper"],
  ground: ["sand", "snow", "asphalt", "soil"],
  manufactured: ["rubber", "polymer", "ceramic", "enamel"],
} as const;
export const districts = {
  lagoon: ["atoll", "docks", "canal"],
  temple: ["matsuri", "jungle", "glasshouse"],
  forge: ["foundry", "reactor", "hangar"],
  chapel: ["cathedral", "piazza", "cinema"],
  medina: ["bazaar", "courtyard", "ruin"],
  uptown: ["rooftop", "office", "hospital"],
  transit: ["metro", "yard", "dam"],
  alpine: ["outpost", "vault", "eclipse"],
} satisfies Record<string, import("./mapList").RangeMapId[]>;
type District = keyof typeof districts;
type Sheet = keyof typeof sheets | District;
const local: Partial<Record<Grain, number>> = {
  concrete: 0,
  marble: 0,
  timber: 1,
  oak: 1,
  painted: 2,
  iron: 2,
  canvas: 3,
};
type Grain = (typeof sheets)[keyof typeof sheets][number];
const cells = new Map<string, [Sheet, number]>();
for (const name of Object.keys(sheets) as (keyof typeof sheets)[])
  sheets[name].forEach((value, i) => cells.set(value, [name, i]));

export function grainFor(m: T.MeshStandardMaterial, hint: string): Grain {
  const type = m.userData.grain ?? m.map?.userData.grain;
  if (cells.has(type)) return type;
  const impact = m.userData.impact ?? m.map?.userData.impact;
  const label = [
    hint,
    m.name,
    m.map?.name,
    m.map?.userData.source,
    type,
    impact,
  ]
    .join(" ")
    .toLowerCase();
  if (/snow|powder ice/.test(label)) return "snow";
  if (/sandstone|limestone|marble|travertine/.test(label)) return "marble";
  if (/asphalt|tarmac/.test(label)) return "asphalt";
  if (/soil|jungle floor|mud|gravel|grass_ground/.test(label)) return "soil";
  if (/sand|beach/.test(label)) return "sand";
  if (/leather|upholstery/.test(label)) return "leather";
  if (/wicker|bark|trunk/.test(label)) return "bark";
  if (/foliage|leaf|leaves|grass|frond|petal/.test(label) || m.alphaTest > 0.15)
    return "leaf";
  if (/fabric|sack|cloth|drape|canvas|burlap/.test(label)) return "canvas";
  if (/carpet|felt/.test(label)) return "felt";
  if (/carton|cardboard|paper|kraft/.test(label)) return "paper";
  if (/ceramic|pottery|porcelain|glaze/.test(label)) return "ceramic";
  if (/plaster|stucco/.test(label)) return "plaster";
  if (/brick|terracotta/.test(label)) return "brick";
  if (/timber|planks|weathered/.test(label)) return "timber";
  if (/wood|oak|cherry/.test(label)) return "oak";
  if (/concrete|stone|paving|tile/.test(label)) return "concrete";
  if (/paintedsteel|green_metal|roofdeck/.test(label)) return "painted";
  if (/tyre|tire|rubber/.test(label)) return "rubber";
  if (/polymer|plastic/.test(label)) return "polymer";
  if (/brass|gold|copper/.test(label)) return "brass";
  if (/brushed/.test(label)) return "brushed";
  if (m.metalness > 0.38 || /iron|steel|metal/.test(label)) {
    if (m.color.r > m.color.b * 2 && m.color.g > m.color.b * 1.35)
      return "brass";
    return m.roughness < 0.42
      ? "brushed"
      : m.roughness > 0.69
        ? "iron"
        : "painted";
  }
  if (m.roughness < 0.32) return "enamel";
  if (
    m.color.g > 1.3 * m.color.r &&
    m.color.g > 1.45 * m.color.b &&
    m.roughness > 0.65
  )
    return "leaf";
  return m.roughness > 0.78 ? "concrete" : "polymer";
}

// Scale coordinates with each instance, but keep the grain attached when a
// door rotates or a prop moves. No dependence on UV islands or baked repeats.
const vertex = `
#include <project_vertex>
vec3 hsScale = vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
#ifdef USE_INSTANCING
 hsScale*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
#endif
hsLocal=transformed*hsScale;
`;
const detail = `
#include <normal_fragment_maps>
{
 vec3 dx=dFdx(hsLocal),dy=dFdy(hsLocal);
 vec3 face=abs(cross(dx,dy));
 vec2 st=face.y>max(face.x,face.z)?hsLocal.xz:(face.x>face.z?hsLocal.zy:hsLocal.xy);
 st*=hsCell.z;
 vec2 footprint=fwidth(st);
 float fade=1.-smoothstep(.007,.052,max(footprint.x,footprint.y));
 float grain=0.;
 if(fade>0.){
   vec2 tile=1.-abs(mod(st,2.)-1.);
   vec2 at=hsCell.xy+.016+.468*tile;
   vec2 size=vec2(textureSize(hsSheet,0));
   float meanMip=log2(size.x)-6.;
   float mip=clamp(log2(max(1.,.34*length(footprint*size))),0.,meanMip);
   vec3 scan=textureLod(hsSheet,at,mip).rgb;
   vec3 mean=textureLod(hsSheet,at,meanMip).rgb;
   grain=clamp(dot(scan-mean,vec3(.3,.58,.12))*hsCell.w,-.32,.32)*fade;
 }
 diffuseColor.rgb*=1.+grain;
 roughnessFactor=clamp(roughnessFactor-grain*.33,.045,1.);
 vec3 gx=dFdx(-vViewPosition),gy=dFdy(-vViewPosition);
 vec3 bitan=cross(gy,normal),tanDir=cross(normal,gx);
 float det=dot(gx,bitan);
 vec3 slope=dFdx(grain)*bitan+dFdy(grain)*tanDir;
 normal=normalize(normal-sign(det)*slope*(.00032/max(abs(det),1e-8)));
}
`;

export function dressSurfaces(
  { renderer, loadingManager, scene }: RangeOptions,
  id?: import("./mapList").RangeMapId,
) {
  const district = (Object.keys(districts) as District[]).find((key) =>
    districts[key].some((range) => range === id),
  );
  const loader = new T.TextureLoader(loadingManager);
  const textures = new Map<Sheet, T.Texture>();
  const samplers = new Map<Sheet, { value: T.Texture }>();
  let disposed = false;
  const full =
    renderer.capabilities.maxTextureSize >= 4096 &&
    !globalThis.matchMedia?.("(pointer: coarse)").matches &&
    typeof WebAssembly !== "undefined";
  const seen = new Set<T.MeshStandardMaterial>();
  scene.traverse((object) => {
    const mesh = object as T.Mesh;
    if (
      !mesh.isMesh ||
      (mesh as T.SkinnedMesh).isSkinnedMesh ||
      mesh.userData.prime
    )
      return;
    for (const m of Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material]) {
      if (
        !(m instanceof T.MeshStandardMaterial) ||
        seen.has(m) ||
        m.transparent ||
        m.userData.water ||
        m.emissiveMap ||
        m.wireframe ||
        !m.depthWrite ||
        m.emissive.getHex() !== 0
      )
        continue;
      seen.add(m);
      const name = grainFor(
        m,
        mesh.name +
          " " +
          (mesh.userData.impact ?? "") +
          " " +
          (mesh.userData.breakKind ?? ""),
      );
      const slotIndex = local[name];
      const [sheet, index] =
        district && slotIndex !== undefined
          ? ([district, slotIndex] as const)
          : cells.get(name)!;
      let texture = textures.get(sheet);
      if (!texture) {
        texture = loader.load("/scenery/grain/" + sheet + ".webp");
        texture.flipY = false;
        texture.anisotropy = Math.min(
          8,
          renderer.capabilities.getMaxAnisotropy(),
        );
        textures.set(sheet, texture);
        const slot = { value: texture };
        samplers.set(sheet, slot);
        if (full)
          void queueSurface(renderer, async () => {
            if (disposed) return;
            const { KTX2Loader } = await import(
              "three/addons/loaders/KTX2Loader.js"
            );
            if (disposed) return;
            const decoder = new KTX2Loader()
              .setTranscoderPath("/basis/")
              .setWorkerLimit(1)
              .detectSupport(renderer);
            try {
              const atlas = await decoder.loadAsync(
                "/scenery/grain/" + sheet + ".ktx2",
              );
              if (disposed) {
                atlas.dispose();
                return;
              }
              atlas.anisotropy = slot.value.anisotropy;
              slot.value = atlas;
            } finally {
              decoder.dispose();
            }
          }).catch(() => {
            /* Keep the complete preview on unsupported devices. */
          });
      }
      const cell = new T.Vector4(
        (index % 2) * 0.5,
        index >= 2 ? 0.5 : 0,
        sheet === district
          ? [1.32, 1.8, 3.2, 4.2][index]
          : sheet === "soft"
            ? 6
            : sheet === "mineral"
              ? 1.8
              : sheet === "ground"
                ? 3
                : 3.8,
        m.map ? 1.38 : 2.1,
      );
      const base = m.onBeforeCompile,
        key = m.customProgramCacheKey();
      m.onBeforeCompile = (shader, r) => {
        base.call(m, shader, r);
        if (
          !shader.vertexShader.includes("#include <project_vertex>") ||
          !shader.fragmentShader.includes("#include <normal_fragment_maps>")
        )
          return;
        shader.uniforms.hsSheet = samplers.get(sheet)!;
        shader.uniforms.hsCell = { value: cell };
        shader.vertexShader =
          "varying vec3 hsLocal;\n" +
          shader.vertexShader.replace("#include <project_vertex>", vertex);
        shader.fragmentShader =
          "varying vec3 hsLocal; uniform vec4 hsCell; uniform sampler2D hsSheet;\n" +
          shader.fragmentShader.replace(
            "#include <normal_fragment_maps>",
            detail,
          );
      };
      m.customProgramCacheKey = () => key + "|surface-grain";
      m.needsUpdate = true;
    }
  });
  return () => {
    disposed = true;
    for (const [sheet, texture] of textures) {
      const atlas = samplers.get(sheet)!.value;
      if (atlas !== texture) atlas.dispose();
      texture.dispose();
    }
  };
}
