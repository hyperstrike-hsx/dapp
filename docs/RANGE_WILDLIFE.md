# Wildlife in the ranges

[Procedural Animals](https://github.com/majidmanzarpour/threejs-procedural-animals/tree/c95ae49346aa8e140a924376cec6cf0073d99512) by Majid Manzarpour and contributors supplies the 24 rigged species. Its [MIT notice](../apps/web/public/procedural-animals-LICENSE.txt) ships with the game. Keep the revision pinned until the worker message format, vertex shaders and rig constructor have been checked together.

## Where to look

[Habitats](../apps/web/src/range/habitats.ts) lists the seeded residents. Visiting species rotate through some ranges when you switch away and return. To inspect one immediately, use the map ID and the animal ID together, for example `/?map=dam&animal=eagle`. A quality change keeps the current visitor. The other ambient birds, butterflies, schools and marine life are separate from this roster.

| Range | Residents | Visitors |
| --- | --- | --- |
| Foundry, Quayside, Backwater, After Hours | Tuxedo, ginger, mackerel and grey cats respectively | |
| Dust Court | Red chicken and Nubian goat | Horse, sheep, cheetah |
| Core Hall, Underline, Matinée, Hospital | Dark, agouti, wild and albino rats respectively | |
| Piazza, Airframe | Terrier and shepherd respectively | |
| Nightline, Cathedral | Hooded and carrion crows respectively | |
| Bazaar | Buff chicken and calico cat | Cow, pig |
| Whiteout, Siding | Silver and urban foxes respectively | Wolf at Whiteout |
| Vault | Wolf spider | |
| Canopy | Corn snake | Lion |
| Glasshouse | Bullfrog and rabbit | |
| Spillway | Deer | Bear, eagle |
| Atoll | Blacktip shark and clownfish | |
| Jungle | Young boar and frog | |
| Matsuri | Urban fox | |
| Eclipse | Grey cat | |

## Ground contact and rendering

Land animals steer toward a point just ahead of their current position. Only the motion engine advances the body. The steering point waits through turns, hops, and idle actions. A frightened animal requests a faster gait and slows before a tight turn. Avoid assigning the body position every frame, which can drag planted feet sideways. The two swimmers still follow their underwater paths directly.

The worker starts during range preparation. Close-up geometry is submitted to the actual color and reflection targets before play. During movement the coat reuses a full-precision pose for the shell layers and silhouette cards in both views. The [pose pass](../apps/web/src/range/coatPose.ts) reads the pinned library's skinning shader and falls back to inline skinning if the shader changes or float attachments are unavailable. When upgrading, check the vertex and instance IDs, material uniforms and the cut-off for hair length. Compare the same animal at the same pose on both paths.

### Coat rendering

The [worker](../apps/web/src/range/fauna.worker.ts) prepares alternate [triangle lists](../apps/web/src/range/coatGeometry.ts) for the repeated fur shells. It keeps existing vertices, locks borders and weights normals, coat properties, colour and joint influences. The original list remains available for close views and as a fallback if WebAssembly is unavailable. These extra lists cost memory and loading time. The body, eyes, membranes, silhouette cards and layer counts stay intact.

Each camera chooses its own list using its projection, render height and distance to the near side of the animal. The target is an estimated 0.42 pixels of geometric error. This is a rest-pose estimate. Animation and hair shading can change individual pixels. Check transitions in motion, especially across a scope zoom and in a reflection. The rig continues to move outside the camera view. The first view that needs the pose updates the GPU textures, even if a resting animal has not taken a new simulation step.

The pose texture stores the transformed position, normal and comb direction. Each of its three spare alpha channels carries one component of the force at the hair root. The layers still calculate their own displacement and tangent. Keep shell and fin transforms and wind uniforms aligned when changing rigs.

Chickens and crows have short down covering most of their body. The shader discards down above 30% of coat height. The renderer submits all triangles through the cutoff plus one guard layer. Above that height a second draw retains mixed boundaries and longer strands, preserving their original layer heights and triangle order. The base mesh and silhouette stay intact.

The silhouette cards retain the original pose texel indices. The renderer skips roots that the pinned shader rejects at every viewing angle, preserving the order of the surviving cards. On High, the [scene pass](../apps/web/src/range/msaaPass.ts) resolves depth when a coat is visible. It draws the shell layers and silhouette cards with shader strand smoothing at full resolution over that depth, before postprocessing. The opaque body, eyes and room stay multisampled. Devices with direct multisampled texture rendering keep the single scene pass.

Use `TRACK_WILDLIFE=1 node apps/web/benchmark-range.mjs` to follow each resident in turn. Add `FIRE_STRESS=1` to run the same camera movement after fire and traversal on each map. See the [frame-time results](RANGE_FRAME_TIMES.md).

## Building the next animal

1. **Establish its size and movement first.** Draw the silhouette from the front, side and above. Mark the shoulder, hip, jaw and eye positions, limb lengths, ground contacts, turn radius and water clearance in metres. Decide where the player can actually see those details. Plan the animal's reaction to a nearby player and to a shot.
2. **Choose a body plan.** For a close relative of a library animal, start with a seeded variant. For a new rig use the [upstream authoring guide](https://github.com/majidmanzarpour/threejs-procedural-animals/blob/c95ae49346aa8e140a924376cec6cf0073d99512/docs/AUTHORING.md). Register new species in both the worker and the game. Build volumes around the skeleton with signed distance fields. Blend flesh across shoulders and hips, keeping openings between toes and between the jaw and neck. Check the lowest detail tier for fused legs or missing ears.
3. **Choose how the skin bends.** Use the library's dual-quaternion skinning and planted-foot solver for articulated vertebrates. For a shell or tentacles see [the tide pool](../apps/web/src/range/maps/tidePool.ts). Match the weights of both pieces of a hinge. For a soft arm, taper rings along a curve, orient detail against the tangent and give every attached part the same deformation. Connect the roots with a web and keep the supporting section planted. Derive stride from signed distance travelled. Change velocity on a startle without changing position directly.
4. **Light and texture the surface.** Anchor pigment in the undeformed coordinates. Check the value pattern in silhouette before adding flecks, fine texture, feathers or fur. Compare the belly, eye, wet skin and coat in sun and under a roof. [Probe lighting](../apps/web/src/range/probes.ts) integrates the same room reflection atlas used by the scenery. Render a moving contact shadow and keep the bind pose out of depth overrides and stationary shadow maps.
5. **Budget the encounter.** [The range controller](../apps/web/src/range/fauna.ts) starts one worker during range preparation, builds one individual at a time and disposes it on range exit. Survey clear turning space against props. Reserve space between residents. Keep animals out of the market hit test. For a school or distant flock, prefer one instanced anatomy with per-individual poses and phases.
6. **Check it in motion.** Inspect the feet, joints, eyelids and underside from crouch height at rest, mid-stride, through a turn and after a shot. Check for texture swimming, foot sliding, clipping, detached eyes, visible detail transitions and lingering silhouettes after the animal leaves. Repeat with the flashlight and both graphics presets.

## Verification

Run the development server on port 5147. With Playwright and Chrome available, run the following from the repository root.

```sh
pnpm --filter @hyperstrike/web test src/range/fauna.test.ts src/range/coatPose.test.ts
TRACK_WILDLIFE=1 node apps/web/benchmark-range.mjs courtyard metro outpost bazaar jungle
WILDLIFE=1 SIGHTLINES=1 PRESET=PERFORMANCE node apps/web/benchmark-range.mjs
WILDLIFE=1 SIGHTLINES=1 PRESET=HIGH node apps/web/benchmark-range.mjs atoll jungle
WILDLIFE=1 SIGHTLINES=1 STUDY=horse PRESET=HIGH node apps/web/benchmark-range.mjs courtyard
```

The tracking run follows each resident for three seconds at horizontal distances from 4 to 1.6 metres and back. It records frame times and how often the main camera submitted the body for drawing. Submission alone cannot detect an intervening prop. A resident drawn on fewer than 95% of frames fails the test. Use `FRAME_BUDGET=1` to fail on any late frame as well.

The sightline checks wait for the animals and exercise all eight targets. For frame timing omit SIGHTLINES. Profile cold entry and the first appearance separately. Watch frame times during rapid map changes and sustained fire as well as standing still.
