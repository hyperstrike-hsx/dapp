# Range landmarks and station trim

The [Blender generator](../scripts/scenery/landmarks.py) builds one [GLB per range](../apps/web/public/scenery/details). Each includes a landmark and matching trim for the market displays. [Mounts and materials](../apps/web/src/range/maps/landmarks.ts) are defined in the game. This collection supplements the original three scenery files.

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
| atoll | Moored schooner with curved sails and rolling hull |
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

The geometry comes from the original parametric meshes in this repository. Blender bakes cavity shading into the vertex colours. [Atelier texture sheet](../apps/web/public/scenery/details/atelier.webp) was created with built-in image generation and encoded as WebP at quality 95.

### Texture prompt

> Create a single square ultra high resolution 2x2 grid PBR base color texture atlas for a high-end photorealistic video game. Exactly four equal seamless square material scans meeting at the very center. Full bleed edge to edge, NO padding NO gaps NO frames NO labels NO lettering. Orthographic macro photography viewed straight down, flat diffuse neutral light, sharp fine intricate realistic weathering, no directional shadows, no objects, no vignette. Upper left quadrant: antique honey gold gilded bronze sheet with extremely intricate repeating shallow engraved acanthus arabesque scrolling foliage and punched dot textures, dark patina in incised recesses, rubbed bright raised details. Upper RIGHT quadrant: pale silvery grey distressed brushed gunmetal sheet with richly detailed hairline scratches, tiny dark grease speckles, little nicks and chips and subtle streaks, no bolts, no panels, no seams. Lower LEFT quadrant: aged pale warm ivory travertine limestone slab with exquisite thin wandering amber-grey veins and tiny pitted pores, subtle mineral stains, no tiles. Lower RIGHT quadrant: richly detailed honey brown quarter-sawn teak wood grain, long flowing fine grain running horizontally left to right with a few tiny knots, no boards or edges. All four materials meet at center with hard boundaries. Square 1:1.

## Additional material sheets

Built-in image generation produced four more original sheets. The runtime samples colour, fine bump and reflectivity from the selected sheet with anisotropic filtering and mipmaps. The surface details approximate relief from colour and do not represent measured height scans. The Blender previews use the same material assignments.

### [Heritage](../apps/web/public/scenery/details/heritage.webp)

> Create a single square high-resolution game material atlas made of exactly four seamless photographic surface scans, perfectly equal square quadrants meeting at center with zero gaps, margins or labels. Pin sharp full bleed macro photography, flat neutral ambient light, straight on orthographic, no perspective, no shadows. Bright neutral mid-light values for tinting. All squares are edge to edge raw material samples, no objects. Top left pale antique brushed gold with chasing and fine scratches. Top right weathered silver pewter with tiny scattered oxidized specks. Bottom left creamy vein-cut travertine stone, minute pores and delicate striation. Bottom right honey oak intricate natural vertical fine grain and knots.

### [Industrial](../apps/web/public/scenery/details/industrial.webp)

> Create a single square high-resolution game material atlas made of exactly four seamless photographic surface scans, perfectly equal square quadrants meeting at center with zero gaps, margins or labels. Pin sharp full bleed macro photography, flat neutral ambient light, straight on orthographic, no perspective, no shadows. Bright neutral mid-light values for tinting. All squares are edge to edge raw material samples, no objects. Top left lightly scuffed champagne anodized aluminium with fine linear brushing. Top right hammered galvanized zinc with crystalline spangle and a few rust pits. Bottom left pale board formed concrete tiny bubbles and cast grain. Bottom right sanded light birch plywood with vertical flowing grain.

### [Marine](../apps/web/public/scenery/details/marine.webp)

> Create a single square high-resolution game material atlas made of exactly four seamless photographic surface scans, perfectly equal square quadrants meeting at center with zero gaps, margins or labels. Pin sharp full bleed macro photography, flat neutral ambient light, straight on orthographic, no perspective, no shadows. Bright neutral mid-light values for tinting. All squares are edge to edge raw material samples, no objects. Top left sun-faded maritime bronze patches of turquoise salt oxidation. Top right heavily weathered galvanized steel with rusty orange flecks. Bottom left sunbleached gritty pale sandstone irregular eroded surface. Bottom right pale weathered teak with splintered vertical grain and thin cracks.

### [Atoll and Piazza tiles](../apps/web/public/scenery/surfaces)

Separate crops of the fourth sheet are tiled with mirrored edges. Limestone and polyps have separate repeat scales. The Florentine masonry and oxidized copper wrap around the tower using whole numbers of repeats to close the seam.

> Create a single square high-resolution game material atlas made of exactly four seamless photographic surface scans, perfectly equal square quadrants meeting at center with zero gaps, margins or labels. Pin sharp full bleed macro photography, flat neutral ambient light, straight on orthographic, no perspective, no shadows. TOP LEFT: warm light grey rugged weathered tropical reef limestone, detailed erosive pitting and narrow dark fissures, patches of grey lichen, angular craggy relief. TOP RIGHT: extremely detailed macro of a pale cream living coral surface, hundreds of tiny raised rimmed polyp cups and radial ridges in organic meandering rows covering whole square, no visible edges. BOTTOM LEFT: historic ivory limestone ashlar wall of Florence, six horizontal courses of staggered rectangular cut stone blocks with thin grey mortar joints and worn chipped edges, subtle irregular pearly weather stains. BOTTOM RIGHT: aged hammered burnished copper with teal verdigris at scattered points, hairline scratches, gleaming orange hammered facets. High frequency micro-detail, no blur, no borders.

## Close-up material library

The six [detail sheets](../apps/web/public/scenery/grain) were created using built-in image generation. Each contains four macro photographs in reading order. The shader removes the local average before modulating pigment, roughness and normal slope. It uses object-space coordinates and fades out unresolved detail. It preserves the authored base materials. Transparent panes, luminous signs, water and moving characters use their own shaders. These are approximate surface details, not independently measured PBR channels.

| Sheet | Upper left | Upper right | Lower left | Lower right |
|---|---|---|---|---|
| mineral | Pitted concrete | Fired clay | Lime plaster | Marble |
| metal | Brushed steel | Powder coat | Cast iron | Brass |
| organic | Oak | Weathered timber | Palm bark | Leaf veins |
| soft | Linen | Felt | Leather | Paper |
| ground | Sand | Snow | Asphalt | Soil |
| manufactured | Rubber | Polymer | Ceramic | Enamel |
