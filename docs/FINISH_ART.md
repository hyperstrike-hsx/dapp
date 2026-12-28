# Range illustrations

The original 18 unlockable families use original artwork generated with the built-in imagegen tool. The six square sheets each contain three edge-to-edge panoramas. Each 1254 × 418 row is trimmed by four pixels at the top and bottom to prevent bleed and encoded as 1254 × 410 sRGB WebP with `cwebp -sharp_yuv -m 5 -q 93`. Ship only the individual panoramas in `apps/web/public/finishes`. Keep filenames in sync with `families.ts`. Renaming a map in the UI does not change its ID.

Event Horizon uses a vector panorama. Kitsune uses a 2172 × 724 generated panorama with a matching stencil and enamel palette. Event Horizon centres a dark disc inside a tilted accretion ring. Align these landmarks with the receiver when checking the six weapon fits.

## Applying a family

Keep the full panorama for preview surfaces. The in-game weapon pairs it with a linear stencil in `finishStencil.ts`. Draw the figure facing left in a 600 × 200 coordinate space. Trace the outline and any negative spaces in `cut` with the even-odd fill rule. Extend selected contours onto the enamel with fine open paths in `pen`. Design a matching 100 × 32 ornament in `repeat`. Align the end heights so it can continue along a curved magazine or a scope ring.

In `finishComposition.ts`, register the visual center, scale and slope of the subject. Trace a smaller element in the same coordinates and give its center and span in `motif`. Check where the figure's eye lands on each rig. Hardware should remain visible without covering the eye.

The stencil carries the silhouette in red and the fine strokes in green. The blue channel holds the companion outline in its top 70% and the repeat in its bottom 28%, separated by a gutter. The illustration and stencil share a cache entry across the six rigs. No separate image download is needed for either motif.

Panel coordinates in `finishProjection.ts` are millimetres in the assembled weapon. Use a single frame across adjoining panels, such as the AK housing and cover. Position secondary details in local coordinates and run ornament along the curvature of the fittings. The shader changes roughness and perturbs normals for shallow relief. Check both sides in the F inspection, the normal firing pose and a reload. Watch for bright trim across controls, artwork cut by the edges of moving parts and stretching at the top of a curved surface.

## Fitting a portrait

Use `fits` in `finishComposition.ts` to adjust the family on just one weapon. Enter horizontal offset in millimetres toward the stock, vertical offset upward, a scale multiplier and an optional slope correction. `portraitFocal` folds these values into the material at equip time. Keep the receiver and cover in one coordinate system. Never switch transforms between poses. A length change to a barrel also needs a check of the sight, flash origin, fore-end collar and companion motif.

Review the 24 families on each of the six rigs under consistent Foundry lighting at 76° vertical FOV. Wait for the loaded art and stencil on the current rig. Compare the idle firing pose and the fully turned inspection side by side. Prioritize readable eyes and mouths, allowing the secondary ink to wrap off the panel. Inspect narrow gaps at native resolution. Recheck all affected pairs after changing the geometry or a shared frame.

## Final generation prompts

For each sheet, concatenate this common brief, one space and the corresponding three-part prompt below.

> Create one square high resolution texture atlas for a premium collectible fantasy game. EXACT LAYOUT: divide the square into THREE equal-height full-bleed horizontal panoramic illustration strips stacked vertically edge to edge, each exactly 3:1. No borders, no labels, no lettering whatsoever. No objects outside the artwork, no guns, no mockup, no signatures. Three completely independent original illustrations. Each strip is a single lavishly detailed 2D screenprint in crisp Japanese tattoo and banknote engraving style with high-impact comic-book contrast, immaculate bold black contour hierarchy, hairline hatching, flowing ornamental filigree, broad flat fields of saturated jewel color, and bright ivory highlights. A striking iconic single LARGE animal HEAD in razor-sharp left-facing profile occupies the middle third of each strip. Center its eye at 48% of width and 43% of that strip's height. Snout reaches left toward 32% of width. Keep its whole expressive face inside the central 75% of each strip's height. Dynamic trailing forms sweep to the right past the frame. Ornaments and motion fill the sides of each strip all the way to both edges. Each background is graphic and designed, no landscape, no photographic texture, no 3D, no words. Prioritize a spectacular immediately legible silhouette and extraordinary detail on closer inspection.

### foundry / courtyard / reactor

> TOP: A roaring black volcanic obsidian ram, enormous spiral bronze horns, white-hot fissures, molten orange eyes, white tusks, erupting crimson and yellow magma ribbons, sparks and blacksmith chains against a very dark wine black ground. MIDDLE: A proud crowned lapis-blue sacred ibis with dagger bill, brilliant gold eye blazing, ancient Egyptian gold sun disk, layered cobalt and turquoise feathers and gold lotus scrollwork against ivory porcelain. BOTTOM: A radioactive skeletal sabre-toothed viper, huge long ivory fangs, forked tongue, acid neon chartreuse and yellow-green energy plumes with toxic honeycomb hexagons on deep petrol black.

### piazza / rooftop / metro

> TOP: A furious charging white marble bull breaking into fragments, wide gilded horns, scarlet eyes, ancient Roman gold laurel sprays and vermilion silk drapery flying over blood-red and charcoal. MIDDLE: Screaming cyberpunk lynx with neon cyan eyes, razor edged black fur, electric magenta and cyan neon speed streaks and glitch shapes over midnight violet. BOTTOM: A snarling industrial mechanical tiger in bright construction yellow and black hazard stripes, exposed gears, ivory steel fangs, bright white lightning arcing along electrified train tracks over deep blue charcoal.

### docks / hangar / bazaar

> TOP: A stormy sea kraken, monstrous eye and curling sucker tentacles engulfed by enormous foaming white and turquoise woodcut waves, inky blue abyss. MIDDLE: A diving peregrine falcon wearing a streamlined vintage pilot helmet with red mirrored goggles, layered blue and white wings, flight instruments and graphic orange-red contrails on pale silver. BOTTOM: A majestic Persian elephant's head in gilded ruby jeweled ceremonial armor, curved ivory tusks, a riot of intricate saffron gold paisley, ornate red and burnt orange tapestry on deep burgundy.

### outpost / yard / vault

> TOP: A roaring arctic polar bear, glaring icy blue eyes against snow-white fur, shards of cracked glacier and blizzard breaking across the deep Prussian blue sky. MIDDLE: A vicious boar with huge ivory tusks in rusted racing armor, torn industrial stencil stars, hot sparks, rivets and chain links, rich oxidized copper-orange rust over olive green and black. BOTTOM: A majestic snarling lion head sculpted like an ancient golden coin, immense mane made of filigree and gold banknote guilloche braided with diamonds over polished pitch black.

### canal / ruin / glasshouse

> TOP: An elegant white crane with a sharp deep cobalt eye rising through curling cobalt peonies and blue floral Dutch porcelain scrollwork on warm ivory ceramic. MIDDLE: A fierce emerald jaguar in a spectacular gold and jade carved headdress, bared ivory teeth, turquoise quetzal plumes and angular glyph patterns over dark jungle greens. BOTTOM: A gorgeous jewel-like violet praying mantis, razor serrated claws, vivid hot pink orchid petals with chartreuse pollen and flowing mint-green vines over royal purple.

### dam / cinema / office

> TOP: An aggressive deep-water anglerfish with glowing cyan eyes, monstrous needle teeth with neon tangerine lure, orange pressure gauges and high pressure currents in electric blue over midnight navy. MIDDLE: An elegant theatrical ivory skull in a dramatic ornate gilded Venetian carnival mask, pearl teeth, flying strips of cinema film and ripped scarlet velvet against black and dark cherry red. BOTTOM: A futuristic chrome black raven, one brilliant coral red eye, beak open with a gemstone, angular mint emerald feathers dissolving into jagged financial chart lines and red candlesticks on pitch black.

### Matsuri revision

Original built-in image generation, WebP quality 96, sharp YUV. The AK places the turquoise eye above the action seam.

> Create an original horizontal 3:1 panoramic artwork for a premium Japanese festival lacquer finish, edge-to-edge flat textile print. A single arresting, elegantly fierce three-quarter ivory porcelain kitsune fox mask at the exact center of the image looking slightly LEFT with piercing luminous teal eyes, pointed upright ears, intricate vermilion kumadori brush markings, gilded raised gold chrysanthemum engraving and two braided shrine cords with tiny golden bells. Make this central mask occupy 82% of image height, surrounded by sweeping S-shaped wave ribbons of deep peacock turquoise and ink indigo, vermilion curling foxfire tails flowing left and right, scattered vivid blush cherry blossoms with detailed stamens, restrained delicate gold seigaiha and delicate gilded contours over midnight navy enamel. Brushwork of a master ukiyo-e woodblock print, bold layered flat spot-color silhouette, exquisite crisp razor-sharp ink microlinework, dramatic contrast, full bleed to both edges. Keep corners mostly midnight blue, no borders no writing no logos no mockup no weapon. Wide cinematic panoramic 3 to 1 aspect ratio.
