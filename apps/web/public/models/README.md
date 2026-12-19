# Weapon models

`bolt-action-rifle/` is **Bolt Action Rifle 7.62** by Mateusz Sadek, the bolt-action rifle (slot 5).

- Source: https://polyhaven.com/a/bolt_action_rifle_7_62
- License: CC0
- glTF with 2K maps for the rifle and 1K maps for its accessories (about 12 MB).
  Reproduce with `node scripts/fetch-range-rifle.mjs`, which verifies each file's MD5.

`ak-platform.glb` is **Stylized AK-47** by GoldbergR, retained as a legacy asset. The current ranges do not request it.

- Source: https://www.getglb.com/combat-assets/stylized-ak-47/
- License: Creative Commons Attribution

Every range builds the AK-47 in `src/range/foundryAk.ts`. The magazine, bolt,
sights, and ejection port share the grip frame used by the animations in
`src/range/arsenal.ts`. All six weapons use the credited arms below.

`arms/` is **First Person arms** by DJMaesen, the first-person arms and gloved hands.
Its skeleton is posed in code (`src/range/hands.ts`); the file ships no animations.

- Source: https://sketchfab.com/3d-models/first-person-arms-e3c42c05b22944e5839deb8e003f0987
- License: CC BY 4.0 (see `arms/license.txt`)
- glTF with 2K base colour, normal and roughness maps (about 13 MB).

## Horde characters

The character meshes are built by `apps/web/infected.mjs` in the bind pose of the two A rigs
from **Free Zombies** (v0.98, glTF) by Denys Almaral. The game uses eight clips per skeleton.

- [Source pack](https://denysalmaral.com/gamedev/free-zombies/)
- The pack's `ReadMe_FreeZombies.txt` does not specify the license. Confirm terms with the author before publishing the rigs or clips.
- The eight original image-generated sheets in `zombies/*.jpg` supply gear, trousers, surface details and ten faces. Each of `face-0.jpg` through `face-4.jpg` holds two 887 × 887 portraits, ordered female A–E then male A–E. Keep them in sync with the pixel landmarks and tile order in `infected.mjs`. No CGTrader or Valve models or textures are included in this set.
- For each sheet regenerate its mobile copy with `sips -Z 768 -s formatOptions 90 zombies/NAME.jpg --out zombies/lean/NAME.jpg` from this directory.
- Vite serves and emits the complete and lighter versions in `models/zombies/crew/` via `apps/web/zombieAssets.mjs`. A carries the clips for each family and quality. The runtime downloads ten GLBs and eight sheets on entering Horde. Each character samples one face sheet plus the three shared sheets. Both detail levels include facial and garment morph targets, plus skinned guides for simulated hair, sleeves and hems. Keep the identity guide joints and the trunk’s `simulations` metadata together. Both skeletons reserve the same guide slots for detached sections. Run `pnpm test` and `pnpm build` from `apps/web` to validate and regenerate the exported set.

The M4A1, FAMAS, UZI and Desert Eagle are built in `src/range/arsenal.ts` with fittings in `src/range/weaponDetails.ts`.


Phones and tablets fetch lighter copies of the first-person textures (`leanUrl` in `src/range/touch.ts`):
`arms/textures-lean/` is `arms/textures/` at 1024 pixels as JPG (`sips -Z 1024 -s format jpeg -s formatOptions 88`),
and `bolt-action-rifle/textures-lean/` is `bolt-action-rifle/textures/` at half size under the same file names
(`-s formatOptions 86`). Same licences as their sources. Regenerate them after replacing a source texture.
