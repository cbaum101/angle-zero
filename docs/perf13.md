# ANGLE ZERO input and frame profile

This experiment compares 0.12.1 with the input and rendering patch on the **same** game content before the new weapon models. It does not predict performance on a gaming PC. The shared test host used Chromium with WebGL2 and software SwiftShader, no physical mouse, and variable CPU contention.

## Method

Run `CHROMIUM=/path/to/chromium node tests/perf13.mjs` from the source root. For historical comparison run the same harness against the 0.12.1 source tree. Instrumentation lives only in the test build. The browser starts a local duel, checks pointer lock on the game canvas, then freezes the simulation and looks straight ahead in Crossline. The script uses an 800 × 460 viewport at half resolution, lightweight materials, shadows off and adaptive scaling off. It measures 16 animation frame intervals after warmup. With so few frames the p95 here is the maximum. Two earlier attempts using a polling wait timed out under software rendering. The completed comparison uses an in-page animation frame counter.

| Metric | Before | With patch |
|---|---:|---:|
| Mean FPS | 0.46 | 2.54 |
| Median frame interval | 1,350 ms | 383 ms |
| p95 interval | 5,217 ms | 867 ms |
| Median frame function time | 5.3 ms | 6.3 ms |
| Draw calls | 43 | 43 |
| Submitted triangles | 99,692 | 99,692 |
| Synthetic 1,000 event handler loop | 0.4 ms | 0.6 ms |
| Synthetic 4,000 event handler loop | 3.2 ms | 2.3 ms |

A repeat with a pitch reversal and simulated click before the next frame also passed the shot-direction check on both builds. That run measured 0.19 → 6.71 FPS, p50 3,200 → 83 ms, and p95 21,333 → 433 ms. Handler costs were 0.6 → 0.6 ms for 1,000 events and 3.0 → 2.1 ms for 4,000. The extreme run-to-run spread prevents any reliable estimate of the size of the change.

Both sets were too slow for play on this machine. Software rasterization, host contention and scheduling dominate these frame intervals. The data does not establish a speedup on real hardware or implicate polling rate. Lightweight launches now omit multisampling. Changing that part of the setting requires a reload. Normal launches retain anti-aliasing. Offscreen ally tags skip visibility raycasts and unchanged visibility avoids repeated DOM writes.

## Mouse

The test invokes the handler directly with simulated 1 kHz and 4 kHz event **counts**, 4,000 total horizontal units in each run, divided into 60 logical frames. Medians come from 13 trials after three warmups. Both builds turned exactly −8 radians within floating point tolerance at sensitivity 1. This isolates JavaScript handling and excludes actual device timing, browser coalescing and USB overhead. Local play batches horizontal deltas and applies pitch limits in event order. Clicks and key actions flush the batch immediately to preserve shot direction. Network games retain immediate input for sends between frames. In a live match press I for FPS and rolling p95 over up to 180 frames. Compare the same route and graphics settings after warmup at both physical polling rates, with adaptive scaling disabled. Use Tab separately for latency.

## Networking

`node --experimental-transform-types --test tests/netperf13.test.mjs tests/transport.test.mjs tests/relay.test.mjs` exercises simulated movement, reordered packets, delayed shots, co-op fallback and a throttled channel. The 500 serialized duel poses totaled 75,368 bytes before and 39,584 after. Remote position uses millimetres and angles use five decimal places. The simulation and local aim retain full precision. A simulated 1,024-byte backlog over 120 ms queued six further stale poses before and zero after. Sending resumes at the next tick once pressure eases. Byte counts exclude network headers, and these tests do not measure real internet latency.

## Combined weapon and arm build
The same local software-rendered harness recorded 5.49 FPS, 166.6 ms median frame interval, 300 ms p95 and 3.4 ms median frame function time. The frame submitted 28 draws and 80,235 triangles. Both synthetic bursts turned the locked camera by −8 radians, with median handler loops of 0.4 and 1.2 ms respectively. Shared CPU load varied, so the timings cannot isolate an improvement from geometry changes. These bursts do not emulate physical mouse hardware or OS event pacing.

## Crossline round transitions and GPU memory

Run `CHROMIUM=/path/to/chromium node tests/memory13.mjs` and repeat with `GUN=rif_m4a1_s`. The instrumented Chromium test selects the map, equips the weapon, alternates forced lethal hits and walks toward central cover. It renders one controlled sample after each of 12 accelerated round changes. WebGL allocation counters stayed flat across all 12 samples per gun. This checks resource counts, not byte usage. It does not recreate a real-time WebGPU session.

| Lightweight Crossline | Buffers | Textures | Programs | Vertex arrays | Framebuffers | Renderbuffers |
|---|---:|---:|---:|---:|---:|---:|
| M4A1-S before resource patch | 243 | 28 | 29 | 68 | 6 | 3 |
| M4A1-S after | 238 | 22 | 17 | 49 | 4 | 1 |
| AK-47 after | 230 | 23 | 16 | 47 | 4 | 1 |

The previous startup built the full map before applying lightweight settings and enabled a full shadow pass for thumbnails. The update applies lightweight materials at boot, skips thumbnail shadows, and disposes inactive WebGL shadow targets. Toggling dynamic shadows off/on/off/on/off returned the framebuffer count to baseline each time (4, 5, 4, 5, 4). No browser exit or per-round WebGL leak was reproduced. The cause of the recorded process exit remains unresolved.

## Lightweight material comparison with dynamic shadows
Run tests/material13.mjs with CHROMIUM set to a Chromium executable, first with DETAIL=1 and then with DETAIL=0. Both runs used WebGL 2 SwiftShader, a 480 × 270 viewport at half scale, Crossline, AK-47, 12 accelerated duel round changes, forward movement and dynamic shadows. This tests preset behavior, including multisampling at startup, hand shadows and LOD. These factors prevent attributing the crash to a single shader.

Both runs completed. Switching from detailed to lightweight previously held 29 textures and 6 framebuffers. It now releases five textures and a framebuffer, leaving 24 and 5. Shader and vertex array caches warm up during the first few switches. Counts stabilized across ten switches. The test tracks live API objects, not actual VRAM or driver state. The original 2560 × 1259 WebGPU crash was not reproduced on the test host.
