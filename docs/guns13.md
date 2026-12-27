# Field Kit • first-person firearms

Use **B** in local combat and select **Model** below a supported gun to choose a visual variant. The selector also updates the wheel silhouette. Settings persist per browser and apply to the same first-person loadout elsewhere. The classic model remains available. Slots, ammo, damage, cooldowns, reload times, and network gun IDs stay the same. A model substitution is cosmetic and does not rename the gun.

| Game slot | Imported models | Default |
| --- | --- | --- |
| AK-47 | AK-47 | Pack |
| M4A4, M4A1-S | M4A1, with added suppressor on the S | Pack |
| M249 | M249 | Pack |
| XM1014 | M1014 | Pack |
| Sawed-Off | M1873 | Pack |
| Dual Berettas | Pair of M9 pistols | Pack |
| Glock-18 | G18 | Pack |
| Desert Eagle | Desert Eagle | Pack |
| AWP | DJMaesen sniper, pack AWP | Animated sniper |
| SSG 08 | M24, KAR98K | Classic |
| SCAR-20, G3SG1 | SCAR-L, M82B respectively | Classic |
| Galil AR, SG 553, AUG, FAMAS | AN94, G36, GROZA, M14 respectively | Classic |
| MAC-10, R8 Revolver | Mini Uzi, M1917 respectively | Classic |

## Sources and adaptation

- [Weapons Pack Lowpoly Pro](https://skfb.ly/pR7MV) by 00amza under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). All 19 firearms from 30 static meshes. The remaining 11 are melee weapons and props. Separate by mesh, center on the grip, rescale, quantize coordinates, normals and UVs, and compress albedo to WebP up to 768 pixels. Split magazine and slide components where separable. Some parts are welded and stay fixed. The M9 here is a handgun.
- [sniper animated](https://skfb.ly/o6SME) by DJMaesen under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). One 6.5-second allanims clip, 30 fps. Sampled gun channels for frames 0–11 fire, 12–60 bolt and 61–115 magazine, blended at subframes, retimed to 0.16 s, 1.12 s and game reload duration. Converted root motion, bolt, boltback, trigger, release and magazine channels. Tied AZ gloves to the moving parts instead of doubling the source arm rig. Uses a reduced 1024px albedo with game material and scope, omitting the source arm mesh, lens shader, reticle, additional maps and bullet. The alternative static pack AWP does not have this action.

The pack's original UV islands support game paint replacement but patterns may break at seams. Grips are approximations, with some finger overlaps possible. Opponent and dropped gun models have not been replaced. These are optimized third-person assets adapted for first-person distances.

## Reproduce

Run `python tools/fieldkit.py` from the project root with both original GLBs in the sibling upload directory, Python, NumPy, SciPy and Pillow. Converted assets are already included. Run `CHROMIUM=/path/to/chromium node tests/guns13.mjs` to exercise the wheel and weapon scene in Chromium with SwiftShader. The test renders 21 assignments covering 20 distinct imported models, checks images load, changes and restores skins and asserts actual action transforms. Run `node --experimental-transform-types --test tests/firearms.test.mjs` to test all 34 gameplay weapons.
