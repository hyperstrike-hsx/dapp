# HyperStrike range art playbook

Use one playable map and one weapon as the unit of review. Foundry and the AK are the worked example. Keep the camera, interactions, and light direction reproducible. Approve the result while moving, aiming and firing in the browser.

[Art tools and asset trials](RANGE_ART_PIPELINE.md) · [Original capture](art/foundry/gameplay-v1.jpg) · [Generated target](art/foundry/visual-target-v1.png) · [Exact prompt](art/foundry/visual-target-v1.md) · [Playable result](art/foundry/gameplay-v2.jpg)

![Foundry in Chrome at the firing line](art/foundry/gameplay-v2.jpg)

[AK and gloves](art/foundry/inspect-v2.jpg) · [Concrete impact](art/foundry/impact-v2.jpg) · [Breaking cargo](art/foundry/crate-v2.jpg) · [Puddle hit](art/foundry/water-v2.jpg)

## 1. Capture the reference

From the repository root with dependencies installed, start the web app.

```sh
cd apps/web
pnpm exec vite --host 127.0.0.1 --port 5147
```

Open [Foundry](http://127.0.0.1:5147/?map=foundry), enter the range and deploy in demo mode. For another venue replace the map ID from [mapList.ts](../apps/web/src/range/mapList.ts). Use a 1440 × 840 CSS viewport at device scale 1. The 64 px header leaves a 1440 × 776 scene. Record the actual canvas resolution and preset separately.

- Start with a full HUD capture from the firing line. Foundry starts at (0, 1.62, 7.2) m, facing −Z with zero pitch. Vertical FOV is 76° for the world and 54° for the viewmodel at rest. The 2.5× weapon scale belongs to the viewmodel scene.
- Save matching frames in skylight, shadow, by the furnace and alongside a station. Record right-click aim, F inspect, firing, R reload, a fast turn and a walk across the light boundary. Check the sides of each prop as well as the front. Keep the normal game exposure throughout.
- Save the original, edit prompt, visual target and latest real captures in `docs/art/<map>/`. Give the lobby a separate clean 1280 × 640 capture of the live room before deployment. Keep generated art out of the playable scene and lobby preview.

### Make an image target the team can implement

Use a single-image edit on the actual spawn capture. Name the landmarks, light sources and visible hand contacts. Adapt the following prompt to the map.

> Preserve the entire screenshot, aspect, camera, horizon, firing lane, station positions, UI, weapon silhouette, grip and muzzle location. Relight this exact playable frame as a high-end photoreal first-person game. Show [key source] crossing [actual opening] and [local light] reflecting off [surface]. Resolve [construction details], place wear where people touch or walk, and preserve clean negative space around interactive screens. Give [weapon] distinct [finishes], readable sights, fitted gloves, credible thumb contact and sleeve folds. Keep gameplay focus everywhere. Preserve every label and reticle. No crop, blur, new character or overlay.

Review at thumbnail size for composition, then full size for materials. Generated text, reflected geometry, finger counts and moving joints need independent verification. Use the actual application for all numbers, hit areas, HUD and market state. Turn each image difference into a concrete change and test it from a second angle.

| What to compare | Foundry change | Check in motion |
| --- | --- | --- |
| Roof grid and diagonal shafts | Real roof apertures and steel bars, warm sun, cool glass and shadowed dust | Trusses and ducts interrupt the light shafts. Look back toward the entrance to check exposure. |
| Blank red side walls | Reduced red albedo, lamp pools in a second UV set, mesh galleries, conduit and safety fittings | Brick scale stays consistent near the door. Fittings have supports. |
| Flat reflective floor | Slab joints, painted wear, rough aggregate, localized puddles and glancing reflections | Dry shoulders stay rough. Reflected shapes stay attached while strafing. |
| Flat gun and hands | Rolled cover, ribs, inset seams, metallic pattern, leather grain and woven cuff | Highlights travel along the receiver. The thumb stays planted through the inspect. |
| Static dressing | Shippable cargo stacks, bottle targets, breakable panes and reactive water | The next shot passes through a broken target and can strike its backing. |

## 2. Build the room around play

Use the [builder registry](../apps/web/src/range/maps/index.ts), [map kit](../apps/web/src/range/kit.ts), [prop library](../apps/web/src/range/props.ts) and [Foundry implementation](../apps/web/src/range/environment.ts).

1. Block out the spawn cone, station rows, control desk, doors, cover, wave routes and the return walk. Save the sightlines from each outer lane before dressing. Walk them again after collision generation.
2. Build large shapes that explain the light. Cut real apertures, give decks thickness and run supports to the ground. Model rail returns, pipe bends, duct collars and joints where they silhouette against bright areas. Reserve bevel segments for surfaces close enough to catch highlights.
3. Give each cluster a purpose. Put pallets at a loading bay, larger boxes on the deck, light cargo on top, handling labels facing the aisle and scuffs along the travel path. Place breakable props on stable bases. Keep the center lane, sight pictures and screen edges clear.
4. Batch repeated hardware by material with instances or merged geometry. Keep interactive parts in separate batches. Use a fixed seed for variations. Assign per-object impact types when unrelated props share a material. Check raycast, player collision, shadow, reflection and probe inclusion independently.
5. For [stations](../apps/web/src/range/foundryStation.ts), attach vents, bolts, guards and conduit to the moving cabinet. Leave the screen emissive and legible. Rotate the dial and verify the headline, threshold, date, side and staged demo contract agree. A shot must never submit a transaction. Test offline with paper data only.

## 3. Light and surface in order

1. Set the key first. Foundry uses a warm directional light travelling along (−9, −16, 1.8), intensity 16.4, and three framed skylights. Align the shadow camera to the playable area. Verify an unobstructed patch, a narrow bar and a deep corner before raising fill.
2. Establish the sky and room reflection probe. Capture twice to include reflected light from the first capture. Exclude the viewmodel, transient effects and the reflecting floor. Use local sources for the furnace, screens and gallery doors. Paint the repeating lamp wash into wall lightmaps. Keep dark recesses visible.
3. Use real dimensions for UVs. Treat base color and color artwork as sRGB, normal, roughness, metallic and occlusion data as linear. Keep lighting out of albedo. Add construction seams first, hand and wheel wear second, microdetail last. Check roughness in glancing light. Reserve clearcoat for lacquer. Distinguish worn steel from painted steel even in grayscale.
4. Add [volumetrics](../apps/web/src/range/volumetric.ts) after the opaque scene. Foundry High marches 18 steps through the sun shadow at 40% resolution per axis, uses a 32 KiB wrapping density texture and filters against scene depth. Match the 1.15 m pane spacing. Tune the ceiling, density and fade for each room. Disable the roof pattern outdoors.
5. Apply [the grade](../apps/web/src/range/foundryLook.ts) in linear light before ACES output. Protect LED whites, expose dark gloves and limit bloom around small type. Compare the same camera with bloom, haze and AO toggled individually. Check for halos on wire mesh and disappearing lettering.
6. Keep each shader variation identifiable with a distinct program cache key, including array sizes. Compile both presets. Register texture, material and instanced buffer cleanup at creation and test repeated map changes.

## 4. Author the weapon, hands and animation together

Use [weapon specs](../apps/web/src/range/arsenalSpec.ts) for timing and [arsenal.ts](../apps/web/src/range/arsenal.ts) for rigs, moving parts, pose tracks and sound events. Follow the [Foundry AK](../apps/web/src/range/foundryAk.ts) for geometry, [hands.ts](../apps/web/src/range/hands.ts) for contact and [World.tsx](../apps/web/src/World.tsx) for camera projection and input.

1. Work in metres, Y up, forward along −Z. Define a unit-scale root, sight axis, grip and support hand contact points, muzzle and ejection port. Separate moving parts before surfacing. Keep a low-cost dropped model aligned to the same root. Check the near plane at the narrowest aspect ratio.
2. Spend geometry on the first-person outline and moving gaps. On the AK, the crown of the dust cover, stamped ribs, pins, cooling gaps, sight leaf, magazine curve and rounds stay legible in inspection. Merge static parts by finish. Use normal detail or an atlas for machining lines, serials and minute scratches.
3. Separate blued steel, exposed edges, clear lacquer, enamel and gold. Fit the pattern across panel boundaries and keep it off moving seams. Follow the reflection while turning from a cool station to warm furnace light. Check both skin and glove against the grip in shadow.
4. Pose the palm first, then wrist, elbow, thumb and individual fingers. Check bent wrists from both sides. Paint a material mask for new arms. Foundry uses the existing DJMaesen rig and its specific UV islands to separate leather, skin and twill. Rebuild that mask if the atlas changes. Filter the weave with screen derivatives to prevent shimmer.
5. Animate the magazine and supporting hand from the same reference. Key contact, release, travel, seating, return and settle. Add wrist rotation and body overshoot last. Keep breathing, motion lag, recoil and camera shake additive. Reduce them while aiming. Check the aligned sights on a distant point with the HUD reticle hidden.
6. Trigger the shot from the gameplay ray. Project the viewmodel muzzle and port into the world for flash, tracer, smoke and casing origin. Check a wall at arm's length and a distant station. Sync foley to contact. Fire, interrupt, switch, drop and re-equip. Every moving part must return to its resting transform.

### Weapon reference

Each weapon links to a real inspect frame. The [weapon configuration](../apps/web/src/range/weaponDetails.ts) sets the sight axis, recoil impulse and recovery, flash size, duration and case scale. The [skin shader](../apps/web/src/range/skins.ts) assigns finishes by material. Cycle times for automatic actions occupy about 91% of one shot interval so the mechanism can return to rest before the next round.

| Weapon | Geometry and materials | Motion and acceptance |
| --- | --- | --- |
| [AK-47](art/range/ak.jpg) · 2.50 s reload | Foundry reference, green and gold receiver, rolled cover and separate magazine | Check 91 ms bolt travel within the 100 ms shot interval, bore alignment, 3.40 s inspect and reload recovery. |
| [M4A1](art/range/m4.jpg) · 2.25 s | Marine anodizing, silver contours, reinforced rail, knurled optic and elevation dial | Preserve 2.5× optic center through a three-shot burst. Check support hand clearances and magazine seating. |
| [FAMAS F1](art/range/famas.jpg) · 2.60 s | Porcelain shell, red chevrons, vent slots, folded bipod hinges and sight bridge | Track the rear magazine and elbow through the bullpup reload. Check the sight channel at 1.35× and the fastest burst cadence. |
| [UZI](art/range/uzi.jpg) · 2.05 s | Hazard stripes, folded steel seams, top handle, aperture and compact grip | Keep hands separate around the grip magazine. Shorten movement arcs and check the muzzle stays outside the support hand. |
| [Bolt-action 7.62](art/range/rifle.jpg) · 3.10 s | Walnut stock on the credited rifle, bronze fittings, scope collars and turret graduations | Review the 1.15 s cycle frame by frame. Hand follows the knob, brass ejects on opening and the clip clears the port. Check 4× aim. |
| [Desert Eagle](art/range/deagle.jpg) · 2.30 s | Burgundy and gold folded pattern, moving slide serrations, pearl grip and brass sight | Verify both thumbs clear the slide through its 220 ms cycle. Check the support hand clears the slide after the magazine change. |

### Optional artist or motion-capture handoff

The current motion is procedural and keyed in code. For a higher-detail rig, commission one pair of gloved arms and one synchronized reload as a pilot. Ask for a first-person reel, named contributors, revision milestones, editable sources and explicit commercial browser distribution and modification rights. Record third-party sources and credits alongside [models](../apps/web/public/models/README.md) and [textures](../apps/web/public/textures/README.md).

- Export a reference GLB with Three.js GLTFExporter from the unscaled rig. Substitute plain named materials for runtime shaders. Retain the magazine, bolt, muzzle and port nodes. Add Hip and Aim cameras using the inverse of each resting weapon pose and divide their translations by the runtime scale. Re-import with GLTFLoader, check the bounding box and project the front sight into the Aim camera. It should land at screen center.
- Supply matching browser captures and timing. Request a Blender or equivalent source scene, clean deformation skeleton, bone map, rest pose, twist controls, fingertip endpoints and baked glTF 2.0 animation. Start with four joint influences per vertex, 4K editable texture masters and 2K desktop / 1K mobile exports. Include base color, OpenGL normal, metallic, roughness, AO and material masks. Review download and resident memory on the device.
- Compare hand-keyed and captured options using the same camera. For capture, use an inert prop, finger tracking, retargeting and a hand cleanup pass for occlusion and slipping. Keep camera movement separate. Request event times in seconds for release, insertion, seating, action return and ready. Review an early wrist twist, finger curl and blocked reload in the browser before paying for the remaining clips.

## 5. Make the room respond

Process one nearest hit. Let the map consume a special interaction through `range.struck(object, point, hit)` before generic effects. A consumed hit still gets muzzle and tracer feedback. Keep smoke, sparks, fragments and decals out of the hit list.

| Contact | Response | Failure to check |
| --- | --- | --- |
| Steel | Small exposed rim, reflected sparks, metallic ring | Sparks travelling into the surface, misplaced marks on rotating metal |
| Concrete and brick | Distinct chipped edges, cracks, dust tint, fragments and stone sound | Identical holes on every surface or a floating decal at a corner |
| Fixed timber | Elongated splinter scar, wood debris and snap | Sparks from a wooden face sharing a prop material |
| Screens and buttons | Dedicated dial and vote feedback | Scars obscuring live numbers or a shot activating two targets |
| Shallow water | Rings, glints, droplets and splash sound | Dry dust on water or rings on a dry slab |
| Breakable targets | Remove all parts together, show shards or boards | Floating labels, invisible blockers, stale shadows or a second hit on empty air |

**Impacts.** In [ballistics](../apps/web/src/range/ballistics.ts), transform the face normal by the inverse transpose of the combined object and instance matrix. Flip it toward the incoming ray. Use `mesh.userData.impact` for object overrides, then [material or texture classification](../apps/web/src/range/foundryFx.ts). Explicitly tag new surfaces. Every range uses [a lit atlas](../apps/web/src/range/impactMarks.ts) with four variants per material and 160 recycled slots. Save a local transform for moving cabinet marks and clear ownership on slot reuse. Planar marks can overhang very narrow edges. For thin trim, prefer a spark-only response or clipped geometry.

**Water.** [Puddles](../apps/web/src/range/puddles.ts) and the [floor shader](../apps/web/src/range/floor.ts) sample the same single-channel field. Match the world transform, texel centers, bilinear filtering and 0.635 wet threshold. Locate basins under real leaks and depressions. Feed shots, steps, landings and drips into a common splash function with different energies. High supports eight simultaneous rings and 144 droplets, Performance four and 52. Surface normals distort reflected light as rings decay. Use [water.ts](../apps/web/src/range/water.ts) for deeper water, currents, caustics and foam. Define a matching hit surface for the water level on each map.

**Destruction.** Register matching submeshes in [breakables.ts](../apps/web/src/range/breakables.ts). A bottle or pane takes one hit. A slatted crate sheds chips and darkens on the first hit, then breaks on the second. Swap the last live instance into the retired slot, including tint, UV shift and health. Decrement every part's count. Keep disappearing objects out of permanent collision and static sun shadows. Jagged glass stays in the frame. Fragments bounce on the floor and expire. Large crates, barriers, structural supports and stations stay solid. If opening a route is intentional, update navigation, player collision and shadows together.

**Sound and life.** Use [spatial cues](../apps/web/src/range/ambience.ts) at the contact point. Vary pitch slightly, bound voice counts and test sustained fire. Retain quiet idle cues such as the leak, fans and swinging lamps. Check a silent run too. Each material should remain identifiable visually.

## 6. Review the other ranges

[Original 18 previews](art/range/maps.jpg) · [Piazza water impact](art/range/fountain.jpg) · [Siding wave one in a production build](art/range/horde.jpg)

Open each preview by map name. Use `?map=<id>` to play it. [Venue settings](../apps/web/src/range/maps/venue.ts) tune the key, rim, shadow tint, bloom, haze, sun and reflected fill. The [fixture builder](../apps/web/src/range/maps/fixtures.ts) merges fixed pieces by finish and places three assemblies per map. Removable pieces share a batch by shape. To add a venue, register its builder, define the direction and sites, and check that all three assemblies clear stations and wave paths.

| Range | Light and material focus | Interaction check |
| --- | --- | --- |
| [Dust Court](../apps/web/public/maps/courtyard.webp) · `courtyard` | Hard sun, cool shade, chalk plaster and sand | Break striped pottery on the spoked cart. Fire into sand for dry dust. |
| [Core Hall](../apps/web/public/maps/reactor.webp) · `reactor` | Cold skylight, cyan practicals and wet steel | Shoot a coolant gauge lens. Check the surviving dial and other two lenses. |
| [Piazza](../apps/web/public/maps/piazza.webp) · `piazza` | Warm stone and low sun after rain | Shatter individual labelled bottles on the café table. Fire into the fountain. |
| [Nightline](../apps/web/public/maps/rooftop.webp) · `rooftop` | Pink neon against a cool skyline | Break the beacon and packing crate over the twin fan grilles. |
| [Underline](../apps/web/public/maps/metro.webp) · `metro` | Sodium light, cool tile reflections | Knock out the green turnstile beacon. Check the gate body stays solid. |
| [Quayside](../apps/web/public/maps/docks.webp) · `docks` | Violet dusk and amber work lights | Splinter the crate and break the lamp on a mooring spool. |
| [Airframe](../apps/web/public/maps/hangar.webp) · `hangar` | Bright door, blue shadows, worn red enamel | Break a tool trolley lamp and shipping crate. Inspect the drawer pulls. |
| [Bazaar](../apps/web/public/maps/bazaar.webp) · `bazaar` | Warm cloth-filtered sun and terracotta | Shoot decorated vessels under the striped canopy. |
| [Whiteout](../apps/web/public/maps/outpost.webp) · `outpost` | Snow bounce and blue shadows | Break medical supplies on the rescue sled. Verify powder on snow hits. |
| [Siding](../apps/web/public/maps/yard.webp) · `yard` | Wet ballast, red signals and rain | Shoot the top signal lens. Compare exposed pavement with the dry shed. |
| [Vault](../apps/web/public/maps/vault.webp) · `vault` | Warm brass against cool veined stone | Shatter the two sides of the bullion case separately. Check the bars behind them. |
| [Backwater](../apps/web/public/maps/canal.webp) · `canal` | Dawn mist and wet masonry | Break delivery crates independently. Check the wake below the quay. |
| [Canopy](../apps/web/public/maps/ruin.webp) · `ruin` | Dappled light, green glaze and stone | Shoot offering jars on stepped altars and splash the trough. |
| [Glasshouse](../apps/web/public/maps/glasshouse.webp) · `glasshouse` | Pale sky, iron ribs and irrigation | Shoot through a low palm house pane, a clerestory pane and a vault pane. Inspect the jagged perimeter, then shoot through the same opening again. |
| [Spillway](../apps/web/public/maps/dam.webp) · `dam` | Blue spray, concrete and safety orange | Shoot the lens beside the sluice wheel and fire over the kerb into the river. |
| [Matinee](../apps/web/public/maps/cinema.webp) · `cinema` | Projector beam, red enamel and carpet | Shatter the concessions case and hit bottles inside. Check carpet dust. |
| [After Hours](../apps/web/public/maps/office.webp) · `office` | Amber dusk, dark desks and cool screens | Destroy a demo chart screen. The adjacent screen and trading stations stay live. |
| [Atoll](../apps/web/public/maps/atoll.webp) · `atoll` | Reef caustics, a timber jetty and an island horizon | Feed the reef, recall the skiff and signal the pilot. Shoot both sides of each market and its dial from standing and crouched positions near the surf. |
| [Hospital](../apps/web/public/maps/hospital.webp) · `hospital` | Failing fluorescents and reflections on wet tile | Switch to backup power, cycle the city shutters and trigger lockdown. Fire through a curtain twice and break a gurney and a skyline window. |
| [Jungle](../apps/web/public/maps/jungle.webp) · `jungle` | Filtered sun through bamboo and layered canopy | Crouch in the reeds and walk back to a console. Start the fan, lower the reeds and light the beacons. |
| [Cathedral](../apps/web/public/maps/cathedral.webp) · `cathedral` | Stained glass, a backlit rose and jewel-coloured light on the nave floor | Ring the bell, close the sun blind and douse the votives. Check the light cast across the aisle and break a lit candle. |

When there is no wall, give each display a physical support and follow its load down to the floor. Check the base from behind and at crouch height. Place the controls above moving water or vegetation and test all eight sightlines after changing the height.

Open water uses its own mesh height and shader clock. [Water materials](../apps/web/src/range/water.ts) reserve five projectile wakes on High and two on Performance, independent of ambient rings. The spray pool stores the impact elevation per droplet. Check the fountain in Piazza at 0.64 m and Backwater at −1.6 m. Floor splashes use the shared wet mask and local drainage instead.

### Range equipment and lighting checks

Face back toward the chart at spawn. Aim at the spotting scope to adjust FOV and at the speakers to adjust volume. Turn the wheel and check the readout changes without cycling weapons. Press **E** on the scope to select the graphics preset or on the monitor for precise audio controls. Touch players can tap the device prompt. Changing quality rebuilds the scene and clears temporary damage. Check that the player returns to the same position. Select a family at the finish bench, equip it and verify that the print updates. Open the mint review and stop before signing.

Attach local actions to their working props. In Cathedral, ring the bell by its rope, pull the blind winch and extinguish the candles. Check that lowering the blinds dims the side light. Fire through a lit west lancet and look for the unfiltered light on the stone. In Hospital, restore power at the backup unit, engage lockdown at the alarm and raise the shutters by the chain. Walk along the windows to check parallax between traffic and towers. In Atoll, use the feed pail, marine radio and rescue beacon. In Jungle, use the fan, grass sickle and trail lamps.

Nightline and Hospital share [one city](../apps/web/src/range/maps/city.ts). Edit building geometry, window interiors, sky and haze there. Check both views after changing the district. The ward sits 69.6 m above the Nightline viewpoint, so a change to the expressway must move the road, traffic and lights together. Refresh both reflection probes.

On Atoll, watch a full 56-second cycle from shore. Dolphins should breach one at a time with quiet water between passes. Watch the whale surface, breathe and dive. Scatter feed and follow the pellets from the pail to their splash rings before checking the fish response.

Use **L** near a coloured wall, move the beam onto a prop and destroy it. Check the return light follows the new surface. The flashlight samples one diffuse bounce from the live scene. High also renders a shadow map from the bounce point. Glass uses the range reflection probe for reflection and refraction. Refresh the probes after editing geometry or lighting.

### Walk up and use the scenery

[Foundry from spawn](art/range/workshop-foundry.jpg) · [Pump and task lamp](art/range/workshop-pump.jpg) · [Piazza record player](art/range/workshop-piazza.jpg)

In the regular range, walk up to the bench on the left. Aim at the machine and press **E** or tap its prompt. Aim at the lamp separately. On the right, vent the air line where fitted. In planted rooms, break one ceramic pot and check that its neighbours stay upright. Check that the normal market prompt returns when you turn away and that using a prop keeps the pointer locked.

| Mechanism | Maps | What to check |
| --- | --- | --- |
| Pump | Foundry, Spillway, Siding | The piston follows the crank as the flywheel coasts to a stop. |
| Desk fan | Core Hall, Airframe, Glasshouse, Underline | Blades spin inside a fixed guard as the head swings. |
| Dish | Nightline, Quayside, Whiteout | The dish sweeps clear of the lamp. |
| Record player | Piazza, After Hours, Backwater | The tonearm returns on stop. Walk around the playing record and listen for the sound to move. |
| Film projector | Matinee | Reels turn and the lens lights up. |
| Orrery | Dust Court, Bazaar, Vault, Canopy | The planets follow separate orbits. |

Add a map's mechanism, finish, light tint and nameplate in [workshop.ts](../apps/web/src/range/maps/workshop.ts). Group small parts by finish and moving pivot. Keep the lamp and machine aim boxes separate and within 3.25 m of a clear standing position. Check both benches against player collision and the sightlines to the first stations.

[Room lighting](../apps/web/src/range/roomLight.ts) captures the clearance under shadow casters once at load. Keep temporary effects and removable parts out of that pass. Check for tight contact under wheels and softer shade under shelves. On High, walk sideways past glossy trim to check the room probe's parallax. In [wet reflections](../apps/web/src/range/floor.ts), a foot should meet its reflection sharply while the distant roof blurs. The task lamp updates its shadow at up to 10 Hz during motion. Performance keeps the floor shade and lamp without the extra mirror or lamp shadow pass.

### Check the environment from the floor

The original visual review covered the first 18 ranges from spawn, the left and right aisles looking up, and the rear looking back. For repeatable captures, call `window.__hsRange.view(x, z, yaw, pitch)` in a development build. Use `[0,7,0,0]`, `[0,-4,1.34,.4]`, `[0,-12,-1.34,.24]` and `[0,-18,Math.PI,.17]`. Wait two frames after each move. Then check anything that looked detached from closer to ground level.

| Detail | What to verify |
| --- | --- |
| [Backwater hoist](art/range/backwater-roof.jpg) | From `[-3,-11,.911,.838]`, the underside, brickwork and projecting timber meet. Walk past it and check both slopes against the sky. |
| [Siding goods shed](art/range/siding-canopy.jpg) | Follow the roof from the high wall to the low gutter. The sheet edges, fascia and posts meet and there are no strips of daylight between boards. |
| [Nightline expressway](art/range/nightline-traffic.jpg) | This close inspection camera is outside the play area. From the east railing, check that headlights point along travel and a passing van sounds from that side. Watch for overtaking within a lane or flashing blocks on the lower streets. |
| [Backwater mallards](art/range/backwater-mallards.jpg) | This close inspection camera is over the canal. From the quay, look past the barge and watch the pair paddle, dip and leave rings. Check that they stay clear of both boats. |
| [Use prompt](art/range/use-prompt.jpg) · [Compact HUD](art/range/use-compact.jpg) | With a usable target, the key sits 42 CSS pixels below the crosshair. Check both the short machine label and a long market label against the weapon slots at 944 × 548. Keep the passive instruction off the aiming point. |

### Listen while moving

Use the range volume control. In a quiet run, follow a sound from the centre to a side aisle, pause, turn around and return. Check the reflected sound against the room materials in [acoustics.ts](../apps/web/src/range/acoustics.ts). Underline and Vault should return bright, short echoes. Whiteout should sound subdued. The sound of the bench mechanism should rise and fall with its speed and drop away with distance. Listen for interruptions when leaving the range.

Follow the [wildlife guide](RANGE_WILDLIFE.md) to check resident and visiting species. Butterflies should rise on approach. Follow a rat along a clear aisle in Underline and listen for a scurry when you approach. Keep non-interactive wildlife out of permanent shadows and probe captures.

For the [ambience mixer](../apps/web/src/range/ambience.ts), render eight seconds of stereo output with an OfflineAudioContext at both 24 and 48 kHz. Await the sound bank, activate playback and update the listener every 100 ms while rendering. Check both channels for finite samples, audible beds and headroom. Sample filter responses below Nyquist. A single invalid response can mute a whole noise layer.

### Check the Horde assets

[Motion study](art/range/infected-motion.mp4) · [First five characters](art/range/infected-1.jpg) · [Second five characters](art/range/infected-2.jpg) · [Walking close-up](art/range/infected-close.jpg) · [Mid-swipe](art/range/infected-attack.jpg) · [Short curls](art/range/infected-curls.jpg)

The lineups and motion study use the game's skinned meshes and shaders under studio lights. Check the [officer](art/range/infected-foundry.jpg), [logger](art/range/infected-logger.jpg) and [medic](art/range/infected-medic.jpg) under Foundry's alarm lights. Compare the eyes, mouth and hairline at arm's length, hand size during a reach, then silhouette at ten metres. Turn each body around to check the back of the helmet, the pack and the shoulder seams.

- Start with a build, posture and occupation. The [mesh generator](../apps/web/infected.mjs) shapes the skull, jaw, shoulders, waist and limbs in the bind pose. Match stature and torso radius in the [runtime loader](../apps/web/src/range/zombieModels.ts). Fit the palm and knuckles to the rig's own wrist and finger pivots. The five female builds use 68–75% of each garment’s base sleeve radius and 74–79% of the hand template scale. Check the arm hit regions in [Horde](../apps/web/src/range/horde.ts) after changing the build.
- Place the eyes, nose, mouth and chin using pixel landmarks. Each of the five face sheets holds two 887 × 887 portraits, in female A–E then male A–E order. Keep the two halves of the bite on opposite sides of the jaw weight transition. The head's `eyeCenter` records the cornea's bind position. Mirror it for the other socket. Check the gaze during a blink, lunge and recoil.
- Use the garment sheets for folds and stitching, then build out tanks, radios, hoods and pockets in geometry. The [material](../apps/web/src/range/infectedSurface.ts) reads the finish, coverage, sheet number and eye mask from the four bytes of `_FINISH`. UVs start at the top left. The face and torso projections fade to the base material on the sides.
- Keep the six named skinned sections and the hierarchy intact. The [Vite plugin](../apps/web/zombieAssets.mjs) packs eight actions on each A body and sparse position and normal deltas for each corrective shape. Use elbow and knee angles to drive compression through a crossfade. Leave rigid gear out of the cloth shapes.
- The [physics solver](../apps/web/src/range/infectedPhysics.ts) reads the guide chains embedded on the trunk. Keep the 31 motion joints and the same 84 guide slots on every body so a detached section can reuse any pooled skeleton. The hem has twelve columns, each sleeve has six, and each column has two free particles. A hairstyle can use up to twelve independent guides with three free particles each. Bind the roots to the scalp. Share each guide between a lock and its fine edge fibres. Only active guides enter the simulation.
- Check gravity and inertia in a fast turn and a sudden stop. Each solver step is at most 10 ms. Garment edges constrain stretch and diagonal shear. The body contact approximation limits inward travel near the rest surface. Inspect hair at the collar and cuffs on bent elbows since the solver omits triangle-level collision. Teleports, respawns and long pauses clear momentum.
- The [motion layer](../apps/web/src/range/infectedMotion.ts) restores the prior mixer pose before applying reach, flinch, injury and fall offsets. Check planted feet while turning, the transition to a limp, and the lead hand on a grab, swipe or overhead strike. The contact cue stays at 0.36 s. Detached sections keep their skinned pose and morph weights at impact. Retain the [credits and publication note](../apps/web/public/models/README.md).

1. Run the [asset integration test](../apps/web/zombieAssets.test.mjs). Build from `apps/web` and serve the full output. Check for 20 GLBs in `dist/models/zombies/crew` and eight JPEGs each in `dist/models/zombies` and its `lean` directory.
2. Enter the development range and call `window.__hsRange.toggleHorde()`. Expect ten GLBs and eight sheets, about 30.8 MB before HTTP compression. Repeat with `?touch=1&lean=1` for the smaller set at about 9.6 MB. Check that the first body has ten live hit regions and subsequent spawns cycle through the roster.
3. On a fresh load block one A file and check that the other family spawns. Block all GLBs and verify the retry prompt. Restore requests and press Enter to reach wave one, or Backspace to leave. A missing sheet falls back to vertex colors.
4. Hit a forearm repeatedly, injure a calf, then try lethal head and lower leg hits. Check the affected side, the missing hit region, the early limp and the debris clearing after 4.5 seconds. Check that reused bodies have all their parts and no old wounds.
5. The [impact capture](art/range/infected-impact.jpg) shows graphic blood effects. The [effects pool](../apps/web/src/range/infectedDebris.ts) limits droplets and fragments to 920, mist billboards to 48 and cut surfaces to 80. Check that bleeding follows the moving joint and stops within 2.65 seconds. Large pools have 36 reserved slots among the 260 floor marks. Floor marks fade after 25 seconds and clear at 29 seconds or on reset.

## 7. Repeatable sign-off

In the deployed range on the local Vite development server, open the browser console. Use the dev-only hook below in an offline demo session with the AK equipped. Run one view or shot at a time and allow for recoil to settle. Refresh between destructive takes. Ambient motion and the exact debris pattern vary.

```js
const r = window.__hsRange
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
async function frame(x, z, yaw, pitch) {
  r.hold(false)
  r.scope(false)
  r.inspect(false)
  r.view(x, z, yaw, pitch)
  await wait(450)
}
async function hit(x, z, a, y, b) {
  await frame(x, z, Math.atan2(x - a, z - b), Math.atan2(y - 1.62, Math.hypot(a - x, b - z)))
  r.shoot()
  await wait(160)
}
const count = name => r.scene.getObjectByName(name)?.count
await frame(0, 7.2, 0, 0)
```

| Check | Console action | Pass condition |
| --- | --- | --- |
| Aim | `await frame(0,3.8,0,.06); r.scope(true)` | Sights center, HUD reticle fades, target remains readable. |
| Inspect | `await frame(.9,2,-.54,-.055); r.inspect()` | At about 0.85 s, check grip, receiver highlights and sleeve seams. |
| Roof | `await hit(0,4,.63,6.26,1.72)` | `count("Roof glass")` goes from 70 to 69. Shards fall and the frame remains. |
| Bottle | `await hit(5.62,2.4,5.622,1.115,-.07)` | `count("Bottle glass")` goes from 18 to 17. Barrier remains solid. |
| Slatted box | `await hit(-4.3,1.1,-7.62,1.202,1.1)` twice | `count("Foundry crateSlat")` stays at 5 then drops to 4. Large crate survives. |
| Water | `await hit(0,3.9,-.24,0,.83)` | Rings and spray, no new dry scar. Walk and jump through the same patch. |
| Brick and concrete | `await hit(7,1.85,9.54,2.1,1.35)` then `await hit(6.7,1.95,6.7,.73,0)` | `count("Impact marks")` increases by two. Compare chip color and shape. |
| Reload after firing | `r.reload(); r.freeze(.39)` then `r.freeze(null)` | Support hand follows the magazine. Both arms and action return to rest. |
| Collision and inventory | `r.hasSolids()` and `r.state()` | Solids enabled. Cycle keys 1–6, drop and recover. Walk to each station and enter a wave. |

Run `pnpm test && pnpm build` from `apps/web`. Extend [rig and effects tests](../apps/web/src/range/foundry.test.ts) and [interaction tests](../apps/web/src/range/rangeEffects.test.ts) with each new behavior. Test sustained fire past pool capacity, then wait for the transient draw counts to return to zero. Repeat with an unaffected map.

### Frame cost and delivery

- Measure at the same actual drawing-buffer width. Record GPU, browser, preset, cold load, texture count, frame time at the 95th percentile, draw calls and triangles. Measure walking, turning, firing and idle separately. When profiling Three.js, disable automatic counter resets for one whole frame, count mirror and composer passes together, then restore the setting.
- Foundry reference on Apple M1 Max, headless Chrome via Metal, High, 1800 px drawing-buffer width, short two-second samples. Spawn averaged 48.5 FPS, forward movement 37, sustained puddle fire 50 and idle looking at the floor 57.5. The 95th percentile was 33.4 ms for the first three and 16.8 ms for the last. One frame reusing the mirror took 795 draws and 648,959 triangles. A fresh mirror costs an additional scene pass. These readings vary with view and load.
- For a 60 FPS target, budget 16.7 ms per frame. Foundry still exceeds this while moving. First profile the mirror and AO normal pass. Reduce repeated bevels, batch trim, skip minor fittings in those passes and retain bright emitters and major silhouettes. Foundry reuses a nearly stationary mirror for up to 52 ms, keeping its matching projection. Check fast turns, zoom changes and resizes for stale reflections.
- Repeat at 915 × 460 with [touch controls and capped textures](http://127.0.0.1:5147/?map=foundry&touch=1&lean=1&texcap=512) and on a physical phone before mobile sign-off. Check hand placement, touch targets, first-shot hitching, sustained temperature and memory after map changes. Browser emulation covers layout and shader compatibility only.
- Attach the capture set, timings, attribution, known gaps and next change to the review. Update the lobby preview after accepting the playable frame.

### Lighting cache and interaction checks

The lighting in `public/probes` is the two-bounce room capture with its original half-float values and roughness levels. Rebuild the affected maps after changing permanent architecture, lighting or surface finishes. Run Vite, install Playwright with Chrome in your tooling environment and point `NODE_PATH` at that environment’s node_modules directory if necessary. From the repository root run `RANGE_URL=http://127.0.0.1:5147 node apps/web/bake-probes.mjs foundry cinema`, substituting your dev server port. Omit the IDs to rebuild all 22. Compare to `?map=foundry&liveProbe=1`. The client falls back to live lighting when a capture is missing or unusable. Destruction updates local shadows, contact shading and floor reflections. The room capture stays static.

- Use **E** on the lamp, mechanism, centre breaker and orange target button separately. Check the flashlight with **L** and the LIGHT control on touch. Confirm the full range of motion clears the lamp.
- Start the eight-target drill with the orange button. Move to the centre lane behind the orange line and face downrange. Check that all eight silhouettes rise once each in a shuffled sequence. Check the far gaps, left and right flanks, and high centre stand. The chevron should track the next target or point toward it at the edge of a narrow view. Each plate rises in 0.33 seconds and holds still for 2.28 to 3.4 seconds before folding back. The counter should advance once per target, even under automatic fire. At 8/8 the range finish should equip on all six weapons. Check the medal, collection progress, audio sting and weapon inspection. The reward stays open while the player reviews minting. Dismiss the review, return to the range and confirm the pointer and touch controls work. Press K and Shift+K to cycle in either direction, or tap SKINS on touch. Only owned families and Standard issue should appear. Check the finish selector in the briefing, switch back to Standard issue and reload. Unlocks and the selected finish persist in this browser.
- Miss a target or exit with **E**. Neither should grant a finish. During the drill, stray shots must never stage a paper vote.

### Authoring damage

Choose the physical assembly first. A material determines the chip, mark and sound. The assembly determines what stays bolted down, what moves and what can fail. The [damage handler](../apps/web/src/range/fracture.ts) groups parts by a parent with `userData.fracture` or by `uniteParts` for batches with matching instance slots. Give each independent failure its own group. Keep shared cabinets and controls fixed.

| Assembly | How to test |
| --- | --- |
| Walls, paving and permanent structure | Fire a magazine at one spot. Check for small impacts and intact collision. |
| Loose crate or ceramic pot | Break one. Check every part, its shadow, reflection and collision. The adjacent prop, any overlapping prop and the last member swapped into the empty slot must stay solid. |
| Powered mechanism | Set `hazard` to `electric`. Jam its own pivot in `onBreak`, stop its motor, light or sound, and leave the housing solid. Check for a single discharge, sparks and trailing smoke. Test the nearby drill button again. |
| Compressed air | Use `pressure` and vent through the relief valve. Check for a hiss and no ignition. |
| Liquid | Tag the vessel `liquid`. Use `retain` for a punctured container. Check jet direction and the delay before the spill appears. Fragile bottles should shatter and splash. |
| Fuel and vehicles | Mark the fuel compartment with `fuel` or `vehicle`. Use [hazardBody](../apps/web/src/range/hazards.ts) for a compartment in a static batch. Check ignition, flames, fading smoke and no second explosion. On Nightline, check headlights and following traffic after a car stops. |

### Reproducing frame timings

See the [22-map fire and traversal report](RANGE_FIRE_CHECK.md) for the sustained-fire scenario, separate turn measurements and strict frame budget checks. The default benchmark below covers lamp damage and sightlines.

With local Vite and Playwright set up as for probe baking, close other GPU workloads and run `RANGE_URL=http://127.0.0.1:5147 node apps/web/benchmark-range.mjs` from the repository root. Append IDs such as `foundry metro` for a subset. Set `PRESET=HIGH` or `PRESET=PERFORMANCE` to measure one preset. This needs the development camera hooks. The script blocks external requests and runs uncapped Chrome with full assets on both presets.

Run `node apps/web/check-instruments.mjs` to exercise the scope and monitor with actual keyboard and wheel events, switch rendering presets, equip a test unlock and open the mint review. The script uses a new browser session, blocks external requests and exits before wallet connection.

For an offline gameplay check run `SIGHTLINES=1 PRESET=PERFORMANCE node apps/web/benchmark-range.mjs`. It traces to the market buttons and visible dials from both crouch and standing height, checks all eight drill lanes, runs the drill hit logic, checks for all three devices and cycles the local interactions. This mode skips timing. Omit the preset to run both.

Each JSON line covers one fresh page. Entry time runs from opening the range to the deploy button. Browser, OS and driver caches can remain warm. Before timing the sweep, the script tests sightlines to all eight silhouettes from three points behind the orange line. This also warms the shot query. The script then shoots the lamp and sweeps through the room, attempting up to 30 shots at 10 Hz. It checks the failed lamp, active effects, collision survey and WebGL status. Review the 95th percentile, worst frame and frames over 16.67 ms on High or 8.33 ms on Performance. Compare runs at the same drawing buffer size. Also test a cold browser launch, real controls, repeat loads and longer firefights at display refresh.
