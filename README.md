<div align="center">

<img src="docs/home.jpg" alt="ANGLE ZERO • NOVA versus ROGUE • Tactical browser FPS" width="100%">

**PUBLIC ALPHA  0.25.1** 　/　 **DESKTOP** 　/　 **BOTS + PRIVATE DUELS + CO-OP**

[**Play online**](https://angle-zero.pages.dev)　 ·　 [Controls](#controls)　 ·　 [Run the server](cloud/README.md)　 ·　 [Report a bug](https://github.com/cbaum101/angle-zero/issues/new)

</div>

## 0.25.1 Footwork timing fixes

Movement and firing follow input timestamps even when several presses arrive in a single frame. Short directional taps get at least one physics step. Crouch jumps preserve the takeoff boost and a quick Space tap now lets go of a ladder.

Dedicated LAN hosts should restart with the updated code for ladder taps and compatibility with clients that repeat reload requests. Run `node tests/frame-input.mjs` with `CHROMIUM` pointing to Chromium to replay the low-FPS input test in a temporary guest profile.

## 0.25.0 Footwork

Select **Warm-up** and press **X**. Strafe with **A** or **D**, briefly tap the opposite key to brake, then release and fire when the meter turns green. Land a hit within 240 ms to build your streak. The timer starts when you reach accurate speed. Press **X** again to return to free practice.

White marks confirm hits, gold marks confirm headshots and double marks confirm eliminations. Warm-up also shows how much health each shot took off the target. Turn off **Hit markers** to hide both.

Dedicated LAN hosts should restart with the updated server code to pick up short jump taps. Run `node tests/footwork-browser.mjs` with `CHROMIUM` pointing to your browser to exercise the drill and feedback.

## 0.24.1 Reels

Open **Cases** and choose **Enable animations** if results appear instantly. This turns on horizontal case reels and the live upgrader wheel, even on devices with reduced motion. To follow your device again, choose **Settings → Audio & cases → Case animations → Follow device**.

The gold marker lands on your saved item. In **Upgrader**, drag **Win zone** before spinning to position the green arc. Your odds stay the same. **Replay reel** and **Replay spin** show the same result again for free.

## 0.24.0 Pulse

Open **Cases → Flux or Overdrive → Inspect 3D**. Rotate the drop, switch between all 34 guns and use **Play shot** to hear each finish. The preview is free and leaves your loadout untouched. Each opening costs 100 earned credits.

| Case | Animated gun finishes | Sport gloves | Returning knife |
| --- | --- | --- | --- |
| Flux | Ion Cascade, Phase Shift | Ice Circuit, Orchid Volt | Blue Crescent |
| Overdrive | Solar Flare, Reactor Bloom | Solar Rush, Acid Sprint | Solar Wing |

Use **Locker** to equip a finish across all guns, or **Arsenal** to set individual team and weapon overrides. Press **F** to inspect during a match. Cosmetic sounds play locally.

## 0.20.1 Showdown

Try **Showdown** with AWP-only or Desert Eagle-only rules, or pick **Firing Range** for three timed aim drills. For a ranked Bunny Hop time, sign in, finish Highline II and choose **Submit time**. The top ten show each account's fastest submitted run. Finishing earns a level and beating a standing server record earns another, up to the level cap.

Local WebGL matches prepare shaders during deployment. The graphics preset, texture resolution and shadow settings are unchanged. See the [release notes and validation limits](docs/showdown.md).

## 0.19.0 Surface detail

AK-47, M4A4, M4A1-S, Glock and USP-S factory finishes now use locally baked roughness and metalness on a separate UV channel. Existing color textures and inventory finishes are retained. Display → Lightweight materials uses 1024px maps. Disable it for on-demand 4096px maps. Existing weapon geometry, motion, and decal anchors stay in place.

Run node tests/surface19.mjs and HD=1 node tests/surface19.mjs with CHROMIUM set to the Chromium executable. Generated maps are included. To regenerate from source, create /tmp/azprep and /tmp/azatlas, run node tests/preflight19.mjs, blender -b -P tools/detail19/atlas.py, python tools/detail19/verify19.py and python tools/detail19/bake.py on Linux with Blender 4.3, NumPy, g++ and FFmpeg.

## 0.18.0 Loadouts

Switch Commander and Anime under Audio & cases for round wins, completed plants and defuses. Choose your team and weapon in Arsenal to equip owned finishes separately. Adds distinct recoil curves, weaker shotguns, scope-only sniper reticles and M4A4 fire and reload recordings.
Arsenal → Customize gun saves one local craft per profile, team and firearm. Select one of four slots, upload a browser-readable image, then click the surface to place it. Drag to rotate the model. Enter a name and click again to place its tag. Size and rotation affect the selected layer. Transparent PNGs work well. Images are rasterized to 256px and stay in browser storage. Clearing site data removes them. Model variants have different surfaces, so check placement after changing models.


## 0.17.0 Command

The commander calls the winning team once per scored round. The two standalone clips use the first ElevenLabs take by Jacob L. The game uses a local audio bank without any API calls. Run node tests/voice17.mjs for alternating browser rounds.

Customize offers Vector, the restored S.W.A.T. operator and two variations of the TopNotch Assets elf. The new M4A4 keeps the existing rif_m4a1 save ID. Its magazine moves separately and M4A1-S remains a separate suppressed rifle. The [gettan listing](https://skfb.ly/oSJtM) credits Valve and states [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Game-use rights are unverified. Geometry was separated, repositioned and quantized and maps downsampled.

## 0.16.0 Live Fire

Six firearm recordings and a knife draw follow actual weapon events. See [recording credits and tests](docs/audio16.md) and [original operator credits](docs/swat-credits.txt). Select S.W.A.T. in Customize. The third-person operator retains the original Vector prop.

## 0.15.0 Vertical Routes

Walk up stairs with W. Catwalks, ramps and trenches now support movement at different heights. Hold C or Ctrl when pressing Space for a slightly higher jump.

City has two ladders, Winter has two on the bunker and Paradise has one at the watchtower. Face the rungs and hold W to climb, release to stop or press S to reverse. Keep moving to step onto the platform. Walk toward the ladder from above to descend. Follow the on-screen direction hints or press Space to let go.

Private duels synchronize vertical movement and ladder stops. The LAN server supports the five new arenas. Run `npm test` for regression tests. For two scripted WebGL clients run `WALK=1 ROUNDS=25 CHROMIUM=/path/to/chromium node tests/play15.mjs`. This accelerated test uses a local mock relay mailbox. It does not measure public internet latency.

## 0.14.0 operator and arenas

Choose **Customize → S.W.A.T. → Equip** for SpatialNeglect’s S.W.A.T. Operator - Remastered. The game saves this choice, shows it in deployment and results, and shares it with private peers. The rig retains the supplied Vector as a cosmetic prop. First-person hands, actual loadout, hit volumes and damage stay the same. The source has no animation clips, so aim, crouch, walk and recoil are procedural. See ARM_CREDITS.txt for all component credits and license details.

City, Jungle, Winter, Paradise (Desert Outpost) and Construction (Warehouse Yard) join Crossline and Relay Yard. These maps adapt Shuriken Studio’s PvP Battle Maps.

## Play your first match

Save **AngleZero.html** and open the downloaded file in Chrome or Edge with graphics acceleration enabled. Choose **Play local**, pick NOVA or ROGUE, then **Deploy**. For a quick match, open the 5v5 setup and drag the target down to 25.

| Mode | Objective |
| --- | --- |
| **Team deathmatch** | Race to 25, 50, 75 or 100 kills on a combat map. Review squad stats and replay the last elimination. |
| **Search & Destroy** | Plant or defuse the bomb. The first team to win three rounds takes the match. |
| **Warm-up** | Practice counter-strafing, tracking, reaction time and recoil with no score pressure. |
| **Zombies** | Defend Depot 17 for five waves or survive endless waves on Last Broadcast and Signal Vault. Play solo or with a friend. |
| **Highline II** | Chain jumps through ten stages and improve your split times. |
| **Firing Range** | Play Bullseye, Tile Frenzy and Moving plates. Each drill has a separate leaderboard. |

<img src="docs/crossline.jpg" alt="A first-person view of a bot match on Crossline" width="100%">

## Controls

| Movement | Combat | Equipment |
| --- | --- | --- |
| **W A S D** Move | **Left mouse** Fire | **B** Buy menu |
| **Space** Jump | **R** Reload | **E** Pick up a weapon |
| **C** Crouch | **Tab** Scoreboard | **F** Inspect |
| **P** Pause | **T** Cycle drills · **X** Counter-strafe | **H** Switch hands |

Use **4** for HE, **5** for smoke and **6** for flash where grenades are enabled. Hold **C** when crouch-walking. Some browsers reserve **Ctrl + W** for closing the tab.

## Arsenal

Equip a finish, rotate your weapon and inspect the pattern up close. Cases use earned game currency. Items have no cash value.

<img src="docs/arsenal.jpg" alt="Bayonet finish and pattern preview in the Arsenal" width="100%">

## Saves and online features

The download saves to the current browser. Keep the file in the same location to help preserve access to the save. [Play online](https://angle-zero.pages.dev) for username and password registration, synced profiles and private 1v1 rooms. No email required. Choose Multiplayer to host Crossline or Relay Yard and share the code privately.

## Build from source

Use Node.js 24. Run the following commands from the project root.

```sh
npm ci
npm test
npm run build
npm run preview
```

| Path | Contents |
| --- | --- |
| [src](src/) and [assets](assets/) | TypeScript game, rendering, audio, UI and original public art |
| [online](online/) | Prebuilt web client for the Worker, including fonts and bundled assets |
| [cloud](cloud/) | Profile and duel API, D1 schema and deployment guide |
| [tests](tests/) | Simulation, progression, browser and account checks |
| [AngleZero.html](AngleZero.html) | Self-contained guest game with third-party notices |

The public edition uses original arenas and procedural weapon models. Private Map Lab conversions are excluded. Rebuild after editing source. The build writes to `dist/` and refreshes the committed client files.

[Third-party notices](online/NOTICE.txt)

## Outbreak testing

Use Node 24, npm ci, npm test, npm run build. Run node --experimental-transform-types tests/rounds.mjs for two scripted duels. For browser tests, install Chromium at /tmp/chromium. Run node tests/local-browser.mjs for fault recovery. Start Vite preview on localhost port 4166 before running node tests/qa11.mjs. The network test needs a disposable local Pages + D1 instance on port 8801 and TEST_TEMP set to the local developer setup password. Never point the test at production. The public package uses original gun geometry. Keep the supplied mesh pack separate.

Avatar changes are stored with your profile. Your avatar is visible to the other player in a private match. The green square on the Zombies radar marks the generator. In a duel, hold Tab to compare round-trip times. Relay connections may have significantly higher latency than direct connections. C is the recommended crouch key.


## Depot 17

Log in on two devices using separate accounts. Choose Zombies → Co-op, then Create room. Your teammate enters the eight-character code in Multiplayer. For a targeted invitation, add a username to Friends & invites and select Invite instead. Both players choose Play again for a rematch. Friends are local to the device. If a direct connection breaks the game attempts the polling relay. A tab reload or prolonged disconnection ends the session. Use trusted friends. Hits are client reported in online private rooms.

Start with a pistol and $500 per player. Press E by a cyan wall outline to buy a gun or refill its ammo. The purple Overdrive machine doubles primary damage for $2,000 until you swap guns. Repair 30 generator points for $250. Bring a downed teammate back by finishing a wave. Brutes appear on waves 3 and 5. Match cash is independent of profile credits.

## Stability and multiplayer

Settings → Display → Performance & crash reports keeps five recent records locally. Unexpected exits can also be reloads. Reports are not transmitted. Hold Tab to see round-trip latency. Direct mode estimates motion loss from sequence gaps. Relay mode replaces superseded snapshots and shows the connection type instead.

See [Dedicated LAN 1v1](server/README.md) for the optional local server. No dedicated internet host is provisioned. Test with node --experimental-transform-types --test server/test.mjs. Browser tests need CHROMIUM set to the executable path. Use tests/depot-browser.mjs for the warehouse HUD and purchase flow.

## 0.13.0 stability and Field Kit
WebGL 2 and lightweight materials are the new defaults, including the first launch after older saves. Display preferences made after this migration persist. Toggle lightweight materials in Settings → Display. Reload after changing presets to update multisampling. WebGPU remains experimental via ?renderer=webgpu. Use C to crouch because Ctrl+W is a browser close command.

Open the Field Kit tile for update highlights, Career for completed combat statistics and achievements, or the profile name for XP and prestige. Customize changes the local menu portrait. The free pass has 100 tiers. The leaderboards use unverified registered saves. Cases includes virtual gifts, upgrades and exchanges. No player-to-player trading or cash transactions. Developer → Backend & development combines backend counters with a static build log.

See [measurements](docs/perf13.md), [weapon conversion notes](docs/guns13.md) and [knife inspection notes](docs/knives13.md). Tool scripts require the separately supplied original assets to regenerate data. Generated game assets are included.
