# Range landmarks and station trim

The [Blender generator](../scripts/scenery/landmarks.py) builds one [GLB per range](../apps/web/public/scenery/details). Each includes a landmark and matching trim for the market displays. [Mounts and materials](../apps/web/src/range/maps/landmarks.ts) are defined in the game. See [the full inventory](RANGE_INVENTORY.md) for additional scenery and the fitted structural meshes.

| Range ID | Landmark |
| --- | --- |
| foundry | Twin-sheave hoist, forged hook and linked chain |
| courtyard | Slatted windcatchers with projecting timber beams |
| reactor | Steam headers with bolted flanges and valve wheels |
| piazza | Ribbed copper cupola with a limestone lantern |
| rooftop | Rooftop communications mast with signal beacons |
| metro | Suspended station clocks with enamel faces |
| docks | Striped harbour lighthouse with a lantern gallery |
| hangar | Nine-cylinder radial engine with a twisted propeller |
| bazaar | Pierced brass pendants with coloured glass |
| outpost | Parabolic antenna with a lattice base |
| yard | Grain silos with a roof gallery and access ladder |
| vault | Stepped brass and opaline glass chandeliers |
| canal | Canal windmill with turning cloth sails |
| ruin | Mossy stepped sanctuaries on the terraces |
| glasshouse | Woven hanging baskets with cascading vines |
| dam | Paired transmission towers and suspended conductors |
| cinema | Reel projectors with flared brass lenses |
| office | Tilted architectural light rings |
| atoll | Port channel buoy with a caged Fresnel light |
| hospital | Cantilevered surgical lamps with reflector pods |
| jungle | Lacquered pavilion with swept green tiled roofs |
| cathedral | Tiered chandeliers with gold branches and pendants |
| matsuri | Twisted shimenawa with paper streamers and tassels |
| eclipse | Suspended survey optics with luminous concentric rings |

## Artist workflow

Use the [Blender environment](RANGE_ART_PIPELINE.md#rebuild) from the scenery pipeline. These commands create a fresh editable collection, then export a single revised asset to a review directory.

```sh
output/sculpt/bin/python -B scripts/scenery/landmarks.py --editable output/artist-landmarks --output output/landmark-review
output/sculpt/bin/python -B scripts/scenery/landmarks.py metro --source output/artist-landmarks --output output/landmark-review
```

Open the file in Blender 4.5 and switch to Material Preview. The packed texture and preview materials travel with the file. The game supplies its own lighting, metalness and roughness. The display trim sits in the same file at its own local origin. Hide the other objects when editing one piece.

- Keep metres, Z up, front facing negative Y. Apply modifiers and transforms. Preserve the active colour layer and UVs. Repaint cavity shading after edits.
- Keep `Body` and `Crown` separate. The crown rotates with each display. Its geometry must stay above the active screen and inside the width of the existing casing. `Wheel` rotates about the mill bearing. `Glow` uses vertex colour for emission. Keep these special parts where present.
- The limit is 40,000 source triangles per file. Interior architecture participates in the shot query. Distant scenery is outside the playable lanes. The large structural assemblies stay intact. The game registers each local stock mesh separately for pressure, liquid, timber or ceramic response. Interior Glow meshes can shatter independently at each mount.
- Keep each face within one material quadrant with a UV margin of at least 0.01. The game uses the atlas for colour, bump detail and roughness variation. Select one sheet per range in [finishes.json](../apps/web/src/range/maps/finishes.json). Piazza uses separate tiled stone and copper on Drum and Copper. Drum uses continuous vertical coordinates outside the quadrant rule.

Remove the review output argument to write to the local game after reviewing the asset. Archive edited Blender sources separately. Regenerating from code without `--source` replaces edits in the exported GLBs. To check the files and refresh a changed room's reflections, run the following with the local server available.

```sh
pnpm --filter @hyperstrike/web test src/range/landmarks.test.ts
RANGE_URL=http://127.0.0.1:5147 node apps/web/bake-probes.mjs metro
```

## Artwork provenance

Blender bakes cavity shading into the original parametric meshes. The [architectural sheets](../scripts/scenery/relief.py) and [surface tiles](../scripts/scenery/patina.py) generate the colour, normals and packed material channels directly at 4096 × 4096. Each architectural quadrant is 2048 × 2048. Only the mobile and preview outputs are downsampled. These generators use no input artwork.

## Close-up material library

The six shared [detail sheets](../apps/web/public/scenery/grain) use [native microrelief synthesis](../scripts/scenery/grain.py). Each contains four different 2048-pixel fields in reading order. Desktop loads the 4096-pixel KTX2 over a 1024-pixel WebP preview. Coarse pointers and devices below the texture limit retain the preview. The shader removes the local average before modulating pigment, roughness and normal slope. It uses object-space coordinates and fades out unresolved detail. It preserves the authored base materials. Transparent panes, luminous signs, water and moving characters use their own shaders. These are approximate surface details, not independently measured PBR channels.

| Sheet | Upper left | Upper right | Lower left | Lower right |
|---|---|---|---|---|
| mineral | Pitted concrete | Fired clay | Lime plaster | Marble |
| metal | Brushed steel | Powder coat | Cast iron | Brass |
| organic | Oak | Weathered timber | Palm bark | Leaf veins |
| soft | Linen | Felt | Leather | Paper |
| ground | Sand | Snow | Asphalt | Soil |
| manufactured | Rubber | Polymer | Ceramic | Enamel |

Each range also loads one of eight [local grain sheets](../scripts/scenery/district.py). Each sheet contains stone, wood, metal and cloth in that order. The [range assignments](../apps/web/src/range/grain.ts) cover every map once. The coastal village and the Jungle longhouses use an additional full-width cedar material. The awnings and flags use a separate sailcloth set.
