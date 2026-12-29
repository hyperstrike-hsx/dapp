import { readFileSync as read, writeFileSync, existsSync } from "node:fs";
import { RANGE_MAPS } from "../../apps/web/src/range/mapList";
import finishes from "../../apps/web/src/range/maps/finishes.json";
const base = "apps/web/public/scenery/",
  src = "apps/web/src/range/";
const text = (name: string) => read(name, "utf8");
const inventory = new Map(
  text("docs/RANGE_LANDMARKS.md")
    .split("\n")
    .filter((l) => l.startsWith("| "))
    .map(
      (l) =>
        l
          .split("|")
          .slice(1, 3)
          .map((s) => s.trim()) as [string, string],
    ),
);
function glb(path: string) {
  const buf = read(base + path + ".glb");
  const json = JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
  let faces = 0;
  for (const mesh of json.meshes)
    for (const p of mesh.primitives)
      faces += json.accessors[p.indices].count / 3;
  return {
    faces,
    names: json.nodes
      .filter((n: any) => n.mesh !== undefined)
      .map((n: any) => n.name) as string[],
  };
}
const extra: Record<string, string[]> = {
  atoll: ["shell_sand", "weathered_brown_planks", "corrugated_iron_02"],
  jungle: [
    "grass_ground",
    "sandstone_cracks",
    "weathered_brown_planks",
    "corrugated_iron_02",
  ],
  hospital: [
    "tiled_floor_001",
    "green_metal_rust",
    "corrugated_iron_02",
    "painted_plaster_wall",
  ],
  cathedral: [
    "tiled_floor_001",
    "green_metal_rust",
    "choir_ashlar",
    "sandstone_cracks",
  ],
  matsuri: [
    "cobblestone_floor_04",
    "weathered_brown_planks",
    "lacquered_cherry_wood",
    "sandstone_cracks",
    "kawara",
  ],
  eclipse: ["metal_plate", "green_metal_rust"],
};
const specials: Record<string, string> = {
  atoll: "Shell sand, limestone and coral polyps",
  jungle: "Bark colour and normal",
  piazza: "Ashlar drum and copper roof",
  cathedral: "Choir ashlar, two openable roses and six lancet designs",
  matsuri: "Glazed kawara and fluted lanterns",
  vault: "Procedural marble chequer",
  rooftop: "Shared city plaster",
  hospital: "Shared city plaster",
};
const structure: Record<keyof typeof finishes, string> = {
  foundry: "Cladding, truss chords and splice columns",
  courtyard: "Buttresses and plaster piers",
  reactor: "Wainscot panels and joint uprights",
  piazza: "Block façades and upper courses",
  rooftop: "Board and tank supports",
  metro: "Concourse walls and dado",
  docks: "Quay face and shed lintel",
  hangar: "Steel columns and wall piers",
  bazaar: "Oak beam and shopfront uprights",
  outpost: "Fence posts and rails",
  yard: "Brick lane wall and shed supports",
  vault: "Gallery piers, balusters and dado",
  canal: "Bridge parapet piers and coping",
  ruin: "Recessed masonry courses",
  glasshouse: "Back wall and nave plinth",
  dam: "Concrete wall and coping",
  cinema: "Auditorium wall and frame rails",
  office: "Recessed wall panels",
  atoll: "Stilt hut supports and roof returns",
  hospital: "Curtain wall mullions and end panels",
  jungle: "Hut supports, roof returns and signposts",
  cathedral: "Clustered nave piers",
  matsuri: "Torii beams and returned eaves",
  eclipse: "Bulkhead panels and framing ribs",
};
const rows = RANGE_MAPS.map(({ id, name, code }) => {
  const model = glb("details/" + id);
  const detail = ["atoll", "jungle", "matsuri"].includes(id) ? glb(id) : null;
  if (
    !inventory.has(id) ||
    ["normal", "orm", "colour"].some((tag) =>
      ["", "-mobile"].some(
        (size) =>
          !existsSync(
            base + "details/" + finishes[id] + "-" + tag + size + ".ktx2",
          ),
      ),
    ) ||
    !model.names.includes("Crown") ||
    !existsSync(base + "details/" + finishes[id] + ".webp") ||
    !existsSync("apps/web/public/probes/" + id + ".bin")
  )
    throw Error(id);
  const meshes = model.names.filter((n) => !["Body", "Crown"].includes(n));
  const sources = extra[id] ?? [
    ...new Set(
      [
        ...text(
          src + (id === "foundry" ? "environment" : "maps/" + id) + ".ts",
        ).matchAll(/\/textures\/([a-z0-9_-]+)/gi),
      ].map((m) => m[1].replace(/-2k$/, "")),
    ),
  ];
  const mesh =
    inventory.get(id) + (detail ? " + " + detail.names.join(", ") : "");
  return (
    "| " +
    [
      code + " " + name,
      "[" + mesh + "](../" + base + "details/" + id + ".glb)",
      structure[id],
      model.faces + (detail?.faces ?? 0),
      meshes.join(", "),
      finishes[id],
      specials[id] ?? "—",
      sources
        .map((n) => n.replace(/_0+\d*$/, "").replaceAll("_", " "))
        .join(", "),
    ].join(" | ") +
    " |"
  );
});
writeFileSync(
  "docs/RANGE_INVENTORY.md",
  `# HyperStrike range art inventory

All 24 ranges load a Blender landmark, a matching market display crown and jambs and local props. The three extra files for [Atoll](../apps/web/public/scenery/atoll.glb), [Jungle](../apps/web/public/scenery/jungle.glb) and [Matsuri](../apps/web/public/scenery/matsuri.glb) bring the shipped total to 27 scenery GLBs. These additions coexist with procedural buildings, vegetation and effects.

The numbers count source triangles once per mesh, before instancing. Each range also ships a reflection probe. The table lists exported parts by mesh name. Glow is a luminous part and Wheel is the turning windmill assembly. The last column covers the main builder's named photo textures and the shared expansion builders. It excludes generated canvas art, shared prop libraries and shader-only finishes. This is a source and file audit. It does not measure rendered image quality.

| Range | Blender additions | Structural replacements | GLB triangles | Other parts | Landmark sheet | Special surfaces | Main photo sets |
|---|---|---|---:|---|---|---|---|
${rows.join("\n")}

## What is actually unique

- [Four shared families](../apps/web/public/scenery/details) use 1,254 × 1,254 WebP previews. Each complete KTX2 set adds colour, tangent normals, and packed occlusion, roughness, metallic and height. Desktop sheets have 4,096 pixels per side, 2,048 per quadrant and 13 mip levels. Touch and smaller profiles use 1,024 pixels and 11 levels. The original colour art is resampled and enriched with registered grain and weathering. High uses parallax occlusion for relief.
- The [Blender structural library](../apps/web/src/range/joinery.json) ships normalized closed meshes. The builders cut them to the intended span, orient them and project UVs before batching. Their triangles are separate from the GLB counts. The surrounding procedural shells, arches and functioning glass remain in use.
- Each local breakable export includes a vessel-specific mark, stamped trade plate or raised ceramic ornament. Cases have interior bottom boards. These fittings break with their host.
- [Six grain sheets](../apps/web/public/scenery/grain) are 1,254 × 1,254 each. The [surface shader](../apps/web/src/range/grain.ts) selects among concrete, brick, plaster, marble, brushed metal, painted metal, iron, brass, oak, timber, bark, leaf, canvas, felt, leather, paper, sand, snow, asphalt, soil, rubber, polymer, ceramic and enamel. These are shared microdetail overlays selected by material hints and heuristics.
- [Atoll and Piazza tiles](../apps/web/public/scenery/surfaces) stream 2,048 or 1,024 pixel sets over a 620 pixel preview. Coral cups, limestone pits, oxidised standing seams and recessed ashlar joints use different height and roughness functions. Decoding is queued per renderer. The previous material remains visible until all three textures are decoded.
- Matsuri uses glazed kawara and raised ceramic discs around the bell house. Cathedral separates metal came reflections and emissive glass by a luminance mask on the rose and lancets.
- The [photo library](../apps/web/public/textures) is separate. Its 2K sets generally have independent colour, normal and roughness maps. A reference to a set does not guarantee its highest mip is resident.

## Offline builds

- Use the Python environment specified in scripts/scenery/requirements.txt. Run scripts/scenery/landmarks.py for the 24 Blender exports.
- Run scripts/scenery/regional.py to reproduce shell sand, glazed tile and ashlar colour, OpenGL normal and roughness at 2048, 1024 and 512 pixels. These original procedural maps use the same quality selection as the photo library.
- Run scripts/scenery/relief.py with basisu 1.16.3 on PATH for the four architectural sets. Run scripts/scenery/patina.py with the same tools for the coastal and Piazza sets. The decoder comes from Three.js.
- Run scripts/scenery/joinery.py in the Blender Python environment to regenerate the structural library.

Regenerate from the repository root with \`node --import tsx scripts/scenery/inventory.mts\`. The expanded ranges and special-surface notes are curated from the builder code. Validate those notes again when changing builders.
`,
);
