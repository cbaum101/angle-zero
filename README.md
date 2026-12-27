<div align="center">

<img src="docs/home.jpg" alt="ANGLE ZERO • NOVA versus ROGUE • Tactical browser FPS" width="100%">

**PUBLIC ALPHA  0.9** 　/　 **DESKTOP** 　/　 **SINGLE PLAYER + BOTS**

[**Download the game**](https://github.com/cbaum101/angle-zero/raw/refs/heads/main/AngleZero.html)　 ·　 [Controls](#controls)　 ·　 [Run the server](cloud/README.md)　 ·　 [Report a bug](https://github.com/cbaum101/angle-zero/issues/new)

</div>

## Play your first match

Save **AngleZero.html** and open the downloaded file in Chrome or Edge with graphics acceleration enabled. Choose **Play local**, pick NOVA or ROGUE, then **Deploy**. For a quick match, open the 5v5 setup and drag the target down to 25.

| Mode | Objective |
| --- | --- |
| **Team deathmatch** | Race to 25, 50, 75 or 100 kills on Crossline or Relay Yard. Review squad stats and replay the last elimination. |
| **Competitive C4** | Plant or defuse the bomb. The first team to win three rounds takes the match. |
| **Warm-up** | Practice tracking, reaction time and recoil with no score pressure. |
| **Highline** | Chain jumps through ten stages and improve your split times. |

<img src="docs/crossline.jpg" alt="A first-person view of a bot match on Crossline" width="100%">

## Controls

| Movement | Combat | Equipment |
| --- | --- | --- |
| **W A S D** Move | **Left mouse** Fire | **B** Weapon wheel |
| **Space** Jump | **R** Reload | **E** Pick up a weapon |
| **Ctrl** Crouch | **Tab** Scoreboard | **F** Inspect |
| **P** Pause | **T** Cycle training drills | **H** Switch hands |

## Arsenal

Equip a finish, rotate your weapon and inspect the pattern up close. Cases use earned game currency. Items have no cash value.

<img src="docs/arsenal.jpg" alt="Bayonet finish and pattern preview in the Arsenal" width="100%">

## Saves and online features

The download saves to the current browser. Keep the file in the same location to help preserve access to the save. A deployed Cloudflare Worker adds passkey registration and sync for levels, inventory, settings and the last match. Matches run locally against bots, including when signed in.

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
| [cloud](cloud/) | Passkey API, D1 schema and deployment guide |
| [tests](tests/) | Simulation, progression, browser and account checks |
| [AngleZero.html](AngleZero.html) | Self-contained guest game with third-party notices |

The public edition uses original arenas and procedural weapon models. Private Map Lab conversions are excluded. Rebuild after editing source. The build writes to `dist/` and refreshes the committed client files.

[Third-party notices](online/NOTICE.txt)
