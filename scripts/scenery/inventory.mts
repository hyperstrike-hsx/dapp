import { readFileSync as read, writeFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import galleryFinishes from "../../apps/web/src/range/galleryFinishes.json";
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
  atoll: "Shell sand, granite, limestone, coral polyps, cedar and sailcloth",
  jungle: "Bark and cedar",
  piazza: "Ashlar drum and copper roof",
  cathedral: "Choir ashlar, two openable roses and six lancet designs",
  matsuri: "Glazed kawara and fluted lanterns",
  vault: "Procedural marble chequer",
  rooftop: "Shared district and plaster",
  office: "Shared district and plaster",
  hospital: "Shared district and plaster",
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
  atoll: "Beach kiosks, lookouts, steps and shutters",
  hospital: "Curtain wall mullions and end panels",
  jungle: "Longhouses, palm thatch, lattice and signposts",
  cathedral: "Clustered nave piers",
  matsuri: "Torii beams and returned eaves",
  eclipse: "Bulkhead panels and framing ribs",
};
const rows = RANGE_MAPS.map(({ id, name, code }) => {
  const model = glb("details/" + id);
  const gallery = glb("galleries/" + id);
  const forms = base + "forms/" + id + ".json.gz";
  const assemblies = existsSync(forms) ? Object.keys(JSON.parse(gunzipSync(read(forms)).toString())).length : 0;
  const additional:Record<string,string[]> = {
    atoll:["atoll","lagoon-islets","lagoon-club","west-shore"],
    jungle:["jungle","longhouse"],
    matsuri:["matsuri","lantern-quarter"],
    cathedral:["cathedral-vista"],
  };
  const details=(additional[id]??[]).map(glb);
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
  const sections=base+"sections/"+id+".json";
  const fixed=existsSync(sections)?Object.keys(JSON.parse(text(sections))).length:0;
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
    [inventory.get(id), ...details.map(d=>d.names.join(", "))].join(" + ");
  return (
    "| " +
    [
      code + " " + name,
      "[" + mesh + "](../" + base + "details/" + id + ".glb)",
      structure[id] + (fixed?" + ["+fixed+" baked sections](../"+sections+")":""),
      "[" + galleryFinishes[id] + " gallery](../" + base + "galleries/" + id + ".glb)" +
        (assemblies ? " + [" + assemblies + " fitted parts](../" + forms + ")" : ""),
      model.faces + gallery.faces + details.reduce((sum,d)=>sum+d.faces,0),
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

All 24 ranges load a Blender landmark, a matching market display crown and jambs and local props. The additional files cover the reef, island chain, beach club, west village, longhouses, strangler figs, shrine, hillside district and Cathedral views. The table counts the desktop version of the village once. The scenery GLBs work alongside fitted Blender profiles, custom geometry, vegetation and effects.

The numbers count source triangles once per mesh, before instancing. Each range also ships a reflection probe. The table lists exported parts by mesh name. Glow is a luminous part and Wheel is the turning windmill assembly. The last column covers the main builder's named photo textures and the shared expansion builders. It excludes generated canvas art, shared prop libraries and shader-only finishes. This is a source and file audit. It does not measure rendered image quality.

| Range | Blender additions | Structural replacements | Display wall and fittings | GLB triangles | Other parts | Landmark sheet | Special surfaces | Main photo sets |
|---|---|---|---|---:|---|---|---|---|
${rows.join("\n")}

[View the matched before and after shots](range-review/index.html). Each room has a separate index wall with a counter, supporting structure and illuminated ornaments. The galleries share four finish sheets. Each 4096 × 4096 sheet contains four 2048 × 2048 materials. Touch devices use 1024 × 1024 sheets. Fitted parts count both detail settings and are excluded from the GLB triangle column.

## What is actually unique

- [Four shared families](../apps/web/public/scenery/details) use 1,024 × 1,024 WebP previews. Each complete KTX2 set adds colour, tangent normals, and packed occlusion, roughness, metallic and height. Desktop sheets have 4,096 pixels per side, 2,048 per quadrant and 13 mip levels. Touch and smaller profiles use 1,024 pixels and 11 levels. Each colour, normal and packed surface set is synthesized at native resolution from the same material fields. High uses parallax occlusion for relief.
- The [Blender structural library](../apps/web/src/range/joinery.json) ships normalized closed meshes. The builders cut them to the intended span, orient them and project UVs before batching. Their triangles are separate from the GLB counts. Blender profiles and masonry through-cuts cover structural spans and arch openings. [Fitted parts](../apps/web/src/range/bays.json) include 17 recessed panels, posts, pressed sections and window details. Maps without additional section packs use this shared library. Bespoke shells and functioning glass still use builder logic.
- Each local breakable export includes a vessel-specific mark, stamped trade plate or raised ceramic ornament. Cases have interior bottom boards. These fittings break with their host.
- [Fourteen grain sheets](../apps/web/public/scenery/grain) use fourteen native 4,096 × 4,096 scalar fields with four 2,048 × 2,048 quadrants per sheet. Each has a separate 1,024 × 1,024 WebP for touch and initial loading. The [surface shader](../apps/web/src/range/grain.ts) selects among concrete, brick, plaster, marble, brushed metal, painted metal, iron, brass, oak, timber, bark, leaf, canvas, felt, leather, paper, sand, snow, asphalt, soil, rubber, polymer, ceramic and enamel. These are shared microdetail overlays selected by material hints and heuristics.
- [Atoll, Jungle and Piazza tiles](../apps/web/public/scenery/surfaces) stream 4,096 or 1,024 pixel sets over a 1,024 pixel preview. Granite veins, coral cups, limestone pits, oxidised standing seams and recessed ashlar joints use different height and roughness functions. Decoding is queued per renderer. The previous material remains visible until all three textures are decoded.
- Matsuri uses glazed kawara and raised ceramic discs around the bell house. Cathedral separates metal came reflections and emissive glass by a luminance mask on the rose and lancets.
- The [photo library](../apps/web/public/textures) is separate. Its 2K sets generally have independent colour, normal and roughness maps. A reference to a set does not guarantee its highest mip is resident.

## Offline builds

- Use the Python environment specified in scripts/scenery/requirements.txt. Run scripts/scenery/landmarks.py for the 24 Blender exports.
- Run scripts/scenery/regional.py to reproduce shell sand, glazed tile and ashlar colour, OpenGL normal and roughness at 2048, 1024 and 512 pixels. These original procedural maps use the same quality selection as the photo library.
- Run scripts/scenery/relief.py with basisu 1.16.3 on PATH for the four architectural sets. Run scripts/scenery/patina.py with the same tools for the coastal and Piazza sets. Run scripts/scenery/coastal_finish.py, scripts/scenery/district.py and scripts/scenery/grain.py for the six microrelief sets. The decoder comes from Three.js.
- Run scripts/scenery/joinery.py in the Blender Python environment to regenerate the structural library. Run profiles.py, bays.py and masonry.py for fitted sections and apertures, coast.py for the islands, plant anchors, beach furniture and lantern district, and valley.py for the Cathedral exterior.

Regenerate from the repository root with \`node --import tsx scripts/scenery/inventory.mts\`. The expanded ranges and special-surface notes are curated from the builder code. Validate those notes again when changing builders.
`,
);
