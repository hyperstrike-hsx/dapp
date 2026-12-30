# Art tools for the ranges

Use the [range art playbook](RANGE_ART_PLAYBOOK.md) for camera positions and visual review. The highest priority is detail that survives a close approach, a fast turn and a change of light. Spend the heavy rendering time during asset creation. Keep the existing Three.js renderer, collision, physics and hit testing.

## In the game

- [Filament's material guide](https://google.github.io/filament/main/materials.html) describes filtering bright highlights to reduce shimmer. [Range lighting](../apps/web/src/range/pointLights.ts) uses an independent implementation. It estimates how quickly the normal map changes across adjacent pixels, then slightly broadens the highlight where that variation is high. The correction is capped at seams. It adds shader arithmetic, with no extra textures, draw calls or screen pass. Check a slow inspection of a polished receiver and wet paving at a grazing angle on both presets.
- HyperStrike already uses 2K floor and brick maps from [Poly Haven](https://polyhaven.com/). Expand the material library where close surfaces still look uniform. Start with bamboo nodes, salt-weathered timber and chipped gilding. Keep albedo free of direct shadows. Match the size of the grain to the prop in metres and store roughness and normal data in linear space.

## Offline Blender scenery

See [range landmarks and station trim](RANGE_LANDMARKS.md) for all 24 ranges. The following instructions cover the separate coastal, forest and shrine assets.

The [geometry generator](../scripts/scenery/bake.py) and [bark generator](../scripts/scenery/bark.py) are the original source for these assets. They use Blender 4.5.3 through its Python module. Only the baked files in [public/scenery](../apps/web/public/scenery) ship with the game. A normal web build requires neither Python nor Blender.

| Range | Blender mesh names | Triangles before instancing | Placement |
| --- | --- | ---: | --- |
| Atoll | Montipora | 3,584 | Coral shelves. The separate coast.py export provides the islands and tree anchors. |
| Jungle | StranglerFig, Epiphyte | 18,128 | Buttress roots, lianas, foliage and wind-driven rosettes with separate bark colour and normal maps |
| Matsuri | GiltPlumage, Lotus | 13,664 | Gilded feather relief on gate beams and pierced lotus screens on lamps |

### Rebuild

Run from the repository root. Omit the range name to export all three. Use a fresh directory for editable files. The generator refuses to replace an existing Blender file.

```sh
uv venv --python 3.11 output/sculpt
uv pip install --python output/sculpt/bin/python -r scripts/scenery/requirements.txt
output/sculpt/bin/python -B scripts/scenery/bake.py --editable output/artist-sources --output output/artist-build
# After review, regenerate the shipped set from the scripts
output/sculpt/bin/python -B scripts/scenery/bake.py
```

### Edit a source in Blender

Work in metres, Z up. Preserve the origin and names of the meshes. Apply transforms and modifiers, remove any helper objects and limit each range to 30,000 source triangles. Preserve the active colour layer including baked cavity shading. Keep UVs on Montipora and StranglerFig. The generator bakes occlusion into vertex colours when building the initial mesh. Exporting an edited file preserves those colours, so repaint shading after substantive shape changes. Save edited sources separately if they become the master for future releases.

```sh
output/sculpt/bin/python -B scripts/scenery/bake.py jungle --source output/artist-sources --output output/review
# Publish the reviewed mesh and textures to the local game
output/sculpt/bin/python -B scripts/scenery/bake.py jungle --source output/artist-sources
```

The [placement code](../apps/web/src/range/maps/sculpture.ts) owns the materials, crown anchors, wind, shadows and transforms. Update the anchors when moving a summit or branch. Each named part becomes one instanced batch. These pieces are decorative. Keep existing gameplay collision and destructible objects separate. The range loading manager waits for the selected room's geometry and textures before visibility setup.

After checking the live views and target lanes, refresh the map card and rebake the affected reflections with the local server running. See [bake-probes.mjs](../apps/web/bake-probes.mjs) for the capture settings.

```sh
pnpm --filter @hyperstrike/web dev --port 5147
# In another terminal with Playwright and Chrome
RANGE_URL=http://127.0.0.1:5147 node apps/web/bake-probes.mjs atoll jungle matsuri
SIGHTLINES=1 WILDLIFE=1 node apps/web/benchmark-range.mjs atoll jungle matsuri
```

## Other useful experiments

| Need | First experiment | Acceptance check |
| --- | --- | --- |
| Nightline and Hospital depth | Use [Blosm](https://github.com/vvoovv/blosm) for OpenStreetMap building massing where the source terms permit it. Author a shared kit of facade bays, mechanical floors, setbacks and roofs. | Two different window views show parallax, roofs and occlusion. Record attribution for the data separately from the tool. |
| A more convincing skiff | From owned imagery, compare [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) for mesh and material studies with [TripoSG](https://github.com/VAST-AI-Research/TripoSG) for shape. Rebuild the hull, outboard and fittings as separate parts. | Inspect the unseen side, deck thickness and scale against a hand. Align motor pivot, audio source and wake. |
| Wildlife and human movement | Test [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) on a compatible rig. Try [Kimodo](https://github.com/nv-tlabs/kimodo) for humanoid motion studies. Check checkpoint and data terms independently. | Match stride to travel and test foot contact through turns. Keep the existing [procedural animal rigs](RANGE_WILDLIFE.md) until a comparison passes in movement and at 1.6 m. |
| Reconstructing a location | Try [VGGT](https://github.com/facebookresearch/vggt) or [Depth Anything 3](https://github.com/ByteDance-Seed/Depth-Anything-3) on overlapping photos of an owned prop or space. Use measured landmarks to recover scale. | Check from a camera outside the photographed path. Build clean surfaces for raycasts, breakage and reflections. |
| Art direction | Use [HunyuanWorld](https://github.com/Tencent-Hunyuan/HunyuanWorld-1.0) for background studies, [Dream Textures](https://github.com/carson-katri/dream-textures) for weathering ideas and [MoonRay](https://github.com/OpenMoonRay/openmoonray) for a lighting reference. | Match a real gameplay camera. Inspect highlights and contact shadows against the live render. |
| Authoring workflow | Evaluate [Blender MCP](https://github.com/ahujasid/mcp-for-blender), [Blender Skills](https://github.com/EL4CTEO/blender-skills) and [Open 3D Skills](https://github.com/Moh4696/open-3d-skills) for repeatable exports and camera checks. | Keep export settings and scripts versioned. A build must still work without an agent or a running Blender session. |

Keep [Spark](https://github.com/sparkjsdev/spark) as a possible distant scenery experiment. Splats would still need collision proxies and independent breakable objects in the playable area. A [Babylon.js](https://github.com/BabylonJS/Babylon.js) migration would require porting custom materials, post-processing, probes and performance tests. Both are lower priority than improving the source assets.

## Shipping checks

Record the source, license, model version, input rights and attribution with each asset. The optional experiments above have separate tool, data and model terms. The baked scenery uses original geometry and procedural vertex paint, with existing game materials applied at runtime.

- Compare a single replacement with the original on the same machine and power source. Alternate the order across runs. Keep camera, GPU background activity and drawing buffer comparable.
- Inspect seams, mip transitions and highlights while moving. Check market controls, aiming, collision, flashlight, reflection and destruction after export.
- Compare cold entry, uploaded bytes, draw calls, p95, p99, worst frame and late frames using the [range benchmark](RANGE_FRAME_TIMES.md). Investigate any repeatable regression before expanding the kit to more rooms.

## Architectural sections

The shared Blender stock in `bays.py` is fitted inside the original building envelope. The room-specific section packs retain material groups, hard edges and UV seams. They are additional to the landmark GLBs. Layouts, movable fixtures, weather, glazing and shader-driven building details still belong to the game.

To rebuild from the repository root, start the web Vite server on 127.0.0.1 port 5158. Use a local installation of Playwright with Chrome. The capture script visits only the local map builders and writes the unplaced meshes into the ignored output directory.

```sh
mkdir -p output
node scripts/scenery/capture.cjs
output/sculpt/bin/python scripts/scenery/sections.py
FORMS=1 node scripts/scenery/capture.cjs
output/sculpt/bin/python scripts/scenery/sections.py --forms
node scripts/scenery/wall-colour.cjs
output/sculpt/bin/python scripts/scenery/bays.py
output/sculpt/bin/python scripts/scenery/grain.py
node --import tsx scripts/scenery/inventory.mts
```

The section key covers the measured outline, holes and extrusion settings or the lathe profile and angles. Regenerate after changing these. Missing sections use the original builder to keep maps accessible during edits or interrupted downloads. The 4K grain export requires basisu on PATH. The generator synthesizes at final resolution, then filters down for touch.

The second capture visits both quality settings. It exports building assemblies keyed by builder name and dimensions, including openings, shutters, buttresses, roof sections and grilles. Blender preserves mounting bounds and UV seams. The compressed packs in `public/scenery/forms` supplement individual lathe and extrusion sections. To rebuild one map after a full capture, run `FORMS=1 MERGE=1 node scripts/scenery/capture.cjs piazza` before the Blender forms pass. Keep `formRanges` in sync when adding a map. The original builders remain as the authoring source and offline fallback.

The wall export draws each material directly into a 4096 × 4096 sRGB target. The WebP keeps the original bottom-first row order, so the colour loader must leave flipY off. High uses these colour maps on devices with enough texture capacity. Touch and Performance keep the smaller shader bakes. Normal, height and packed surface channels stay at the original material resolution. Regenerate colour when changing a shader, palette or seed. Pass individual wall names after the command to select a subset.

## Placement review

Run `node scripts/scenery/walk.cjs` to capture five fixed camera views per range in `output/walk`. Append map IDs to limit the run, or set `TOUCH=1` for mobile emulation. Use `CLOSEUPS=1 node scripts/scenery/walk.cjs courtyard piazza bazaar` for the supported produce stands and bicycle baskets. These local captures hide the HUD and block external requests.


Run `node scripts/scenery/placement.cjs` for all touch layouts, or append individual map IDs. Set `DESKTOP=1` for desktop loading. Duplicate fragile instance poses and blocked market controls fail the check. The floating and overlap lists are review candidates. The test samples downward support rays and axis-aligned bounds for cargo, stock and beach furnishings. Rotated drums, nested goods, a pile of fruit and parts of one assembly can share bounding volume. Check the actual geometry before moving anything. The check does not cover every triangle or dynamic pose.

## Coastal village and shared district

Use the Blender Python environment and Basis Universal on PATH as above.
These exports use metres, with Y up in the game and Z up in Blender.

```sh
output/sculpt/bin/python scripts/scenery/village.py
output/sculpt/bin/python scripts/scenery/village.py --mobile
output/sculpt/bin/python scripts/scenery/longhouse.py
output/sculpt/bin/python scripts/scenery/district.py
output/sculpt/bin/python scripts/scenery/coastal_finish.py
node --import tsx scripts/scenery/city.mts
output/sculpt/bin/python scripts/scenery/city.py
node --import tsx scripts/scenery/inventory.mts
```

The village is a single world-space placement. Its touch variant reduces tessellation on the granite and pandanus. The Jungle longhouse uses four instances. Cedar and sailcloth each use a full 4,096-square colour, normal and packed material set with a separate 1,024-square set for phones. The eight district grain sheets each hold four independent 2,048-square fields. Each map selects one local sheet alongside the shared material library.

Nightline, Hospital and After Hours share the same world coordinates. The TypeScript authoring plan writes two intermediate files in output. Blender adds projecting courses at floor boundaries and preserves the per-window attributes. The packed files include the lamp locations after the eight material batches. The game applies the viewing height on a private copy. If the file cannot load, the original district layout remains available. The placement check fails when that fallback is active.

The placement report checks cargo, landmark stock and beach furnishings. Bounds can intersect for a basket and its contents, rotated objects and curved surfaces. A missed downward ray can also mean an item hangs from a bracket. Inspect flagged contacts before moving props. Perimeter meshes require separate visual checks.

## Index walls and fitted assemblies

Run these commands at the repository root with the Blender environment described above. The first two generate the four native finish sheets, mobile copies and the 24 index wall GLBs. The rest regenerate the venue-specific frames and panel packs with the local Vite viewer on port 5158.

```sh
output/sculpt/bin/python -B scripts/scenery/veneers.py
output/sculpt/bin/python -B scripts/scenery/galleries.py
FORMS=1 node scripts/scenery/capture.cjs
output/sculpt/bin/python -B scripts/scenery/sections.py --forms
node --import tsx scripts/scenery/inventory.mts
```

The counter and rear wall use the original local coordinate frame. The feet sit at zero. The display meshes and text stay live. The Blender pass casts short rays for cavity shading, while the game adds contact shading at the plinth and local light spill around the fins. Keep the two mesh names Body and Glow. The screen clearance test in gallery.test.ts checks the actual exported triangles. Run placement.cjs to test touch controls and the five visibility samples per LCD. Frame packs preserve the original material batches so detachable stock, glass and lights keep their own interactions. Rebuild them after changing the order of the material batches.

### Matched views

Use two checkouts with local Vite viewers on 5161 (before) and 5162 (after). From the newer checkout run `BEFORE=1 node scripts/scenery/compare.cjs` and `node scripts/scenery/compare.cjs`. Optional map IDs restrict captures. Review both angles in output/facade before copying the two subdirectories into docs/range-review. Keep the baseline revision in the gallery footer in sync. The static comparison lives outside the web bundle and opens directly from disk. Animation phases and weather vary.
