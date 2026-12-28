# Showdown release checks

## Performance

Run `CHROMIUM=/path/to/chromium node tests/crosslineTiming.mjs` from the repository root. The harness accelerates round endings and samples 24 frames per round at full detail. The initial round's largest measured JavaScript frame callback fell from 313.9 ms to 10.8 ms in the comparison runs. The next two rounds of the final sample peaked at 7.6 ms and 21.5 ms. No 4K texture uploads repeated during the three sampled rounds. Other instrumented starts still had spikes. This small sample measures CPU callback cost, including any wait on the renderer, and cannot predict a player's FPS. Chromium used SwiftShader software rendering. Full frame intervals remained slow on that backend.

## Scope and testing

- Run `npm test` and `node --experimental-transform-types --test server/test.mjs`. Set CHROMIUM to a Chromium executable to run the browser scripts in tests, including rankedRuns.mjs, utility-browser.mjs and knife-browser.mjs.
- Highline II and the three 2D aim drills use authenticated, opt-in submissions. The server validates submitted values and Highline splits. It does not replay inputs. Local tests used simulated sessions and a SQLite database. No live player data was seeded.
- Search & Destroy uses local bot teams. Spectating switches between surviving teammates. The private duel replay uses an overhead view. The connection readout identifies the Cloudflare edge location. Only the separate Node LAN server rewinds targets.
- WebGL smoke opens temporary bullet paths. The alternate WebGPU path uses simplified smoke. Tests used local paired clients and accelerated rounds, without a public internet latency trial.
- The C4 and Hell Hound conversions retain attribution in ARM_CREDITS.txt and the packaged notices. Run `node tools/props20.mjs /path/to/models` with c4_bomb.glb and hell_hound.glb to rebuild the two model assets. The hound uses a retimed walk cycle with baked poses. The optional city file is analyzed only.
- Last Broadcast, Signal Vault and the added blades are original designs. The release excludes the supplied Counter-Strike ports, the generic knife, the city scene and external CrossFire code.
