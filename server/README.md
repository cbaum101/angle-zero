# Dedicated LAN duels

This optional Node server runs a private 1v1 match on the host computer. Both players open the **same server URL** in desktop browsers. The game uses local nicknames. It does not need an account, a paid hosting plan, Cloudflare or a database.

The LAN host keeps up to 150 ms of opponent positions to check delayed shots. Health and match rules always use the current tick. This rewind applies to the optional Node server only.

Use Node.js 24 and run these commands in the Angle Zero project root.

```sh
npm ci
npm run build
node --experimental-transform-types server/start.mjs
```

The default is [localhost](http://127.0.0.1:8788/) for testing two tabs. To play with a friend on the same trusted LAN, start the process with **HOST** set to your LAN address. For example, replace the example address with your machine’s local IPv4 address.

```sh
HOST=192.168.1.20 node --experimental-transform-types server/start.mjs
```

PowerShell equivalent

```powershell
$env:HOST = '192.168.1.20'
node --experimental-transform-types server/start.mjs
```

1. Both players visit the host address, such as [http://192.168.1.20:8788/](http://192.168.1.20:8788/).
2. Open **Multiplayer → Dedicated 1v1 · LAN**. The sign-in controls above this section apply only to the separate cloud service.
3. Enter nicknames. One player chooses a map and selects **Host dedicated duel**. Share the displayed eight-character code.
4. The second player enters the code and selects **Join dedicated duel**. The game starts when both clients are ready. Hold Tab to see the server round-trip time.

This server serves the built client from `online/` and runs the simulation from `src/`. Rebuild after code changes. It uses the `ws` package locked in the root development dependencies. Keep development dependencies installed. Change the listening port using **PORT** if needed. Stop the server with Ctrl+C.

The server runs movement, hits, ammunition, round timing, spawning and scoring at 120 simulation steps per second. It sends 30 snapshots per second. Clients predict movement locally, and the server reconciles positions. A disconnect ends the room. No reconnect, public matchmaking, account APIs, cloud saves, dedicated co-op or lag compensation are included here. This is plain HTTP and WebSocket for trusted LAN use only. Do not expose this process directly to the public internet. The free Cloudflare Pages site does not run this Node process.

Run the regression tests with

```sh
node --experimental-transform-types --test server/test.mjs
```

A lightweight Chromium integration test drives the dedicated lobby on two pages, checks map, name and ping synchronization, and disconnects without loading the full WebGL renderer.

```sh
CHROMIUM=/path/to/chromium node --experimental-transform-types server/browser.mjs
```
