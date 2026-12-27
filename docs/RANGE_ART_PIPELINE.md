# Art tools for the ranges

Use the [range art playbook](RANGE_ART_PLAYBOOK.md) for camera positions and visual review. The highest priority is detail that survives a close approach, a fast turn and a change of light. Spend the heavy rendering time during asset creation. Keep the existing Three.js renderer, collision, physics and hit testing.

## In the game

- [Filament's material guide](https://google.github.io/filament/main/materials.html) describes filtering bright highlights to reduce shimmer. [Range lighting](../apps/web/src/range/pointLights.ts) uses an independent implementation. It estimates how quickly the normal map changes across adjacent pixels, then slightly broadens the highlight where that variation is high. The correction is capped at seams. It adds shader arithmetic, with no extra textures, draw calls or screen pass. Check a slow inspection of a polished receiver and wet paving at a grazing angle on both presets.
- HyperStrike already uses 2K floor and brick maps from [Poly Haven](https://polyhaven.com/). Expand the material library where close surfaces still look uniform. Start with bamboo nodes, salt-weathered timber and chipped gilding. Keep albedo free of direct shadows. Match the size of the grain to the prop in metres and store roughness and normal data in linear space.

## First asset trial

**Atoll's waterline** offers one view of near, middle and distant detail. Record the current view from spawn, the shallow water beside the skiff and the opposite beach. Use the same time of day, lens, exposure and camera path after each change.

1. Make a small set of undercut limestone outcrops and exposed root clusters in Blender using [Infinigen](https://github.com/princeton-vl/infinigen) for variation. Pick three different silhouettes by hand. Keep crevices and overhangs in the silhouette mesh. Bake small pits and grain from a high-resolution sculpt. Put the wet band in world space at the tide line so rotating an instance cannot rotate the waterline.
2. Clean the meshes with [MeshLab](https://www.meshlab.net/) or Blender. Inspect UV edges, backfaces, normals and the underside visible through the water. Export the render meshes and simple collision shapes separately. Keep every destructible prop, pivot and material identity separate from the rock batch.
3. Prototype a sun-aligned sky using [Three Geospatial's precomputed scattering](https://github.com/takram-design-engineering/three-geospatial). Bake the distant sky to HDR and refresh the matching reflection probe. Keep the nearest islands as geometry so their overlap changes during a strafe. Check that the sun glint on the sea and the shadows share one direction.
4. Apply the same process to broken trunks in Jungle and irregular branches in Matsuri. Preserve the existing wind controls and avoid duplicating a complete tree mesh for every variation.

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

Record the source, license, model version, input rights and attribution with each asset. The projects above are candidates for evaluation. This change installs no external tools, weights or runtime packages.

- Compare a single replacement with the original on the same machine and power source. Alternate the order across runs. Keep camera, GPU background activity and drawing buffer comparable.
- Inspect seams, mip transitions and highlights while moving. Check market controls, aiming, collision, flashlight, reflection and destruction after export.
- Compare cold entry, uploaded bytes, draw calls, p95, p99, worst frame and late frames using the [range benchmark](RANGE_FRAME_TIMES.md). Investigate any repeatable regression before expanding the kit to more rooms.
