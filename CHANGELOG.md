# Changelog

## 0.25.1 Footwork timing fixes

- Strafe taps and bursts now use the time of each press and release within a frame. Rendering and simulation share the same 100 ms catch-up limit.
- Fixed lost crouch jumps and ladder dismounts between frames.
- Made the four-tick semi-auto input buffer consistent across match lengths and fixed early shots during the draw animation.
- Stopped repeated reload requests from interrupting fire after a fresh magazine in dedicated LAN matches.

## 0.25.0 Footwork

- Added a counter-strafe drill in Warm-up on both sides of all nine arenas. Press X to start or exit. Practice timing and streaks stay separate from match rewards.
- Added distinct body, headshot and elimination markers. Warm-up shows actual damage. Co-op guest hit feedback waits for host confirmation.
- Made strafing consistent at different look angles. Kept short jump and crouch-jump taps between frames and prevented standing up through low ceilings. LAN position corrections now preserve the local aim direction during a life.
- Fixed sidearms inheriting other weapons’ recovery times. Holstered weapons still finish their cooldowns. Fixed automatic fire timing and dropped unspent trigger taps on pause or swap.
- Spread opening bot route searches across physics ticks, stopped redundant searches during gunfights and improved paths along Jungle stairs and Winter trenches.

## 0.24.1 Reels

- Restored the horizontal reveal for milestone gifts and kept the marker on the awarded item. Replays preserve the strip and the saved result.
- Fixed a hidden wheel and covered slider in narrow windows. The win zone shows its position as you drag and locks once the upgrade starts. Replaying the spin uses no extra items.
- Kept Cases and Settings in sync. Existing instant reveals stay enabled until changed. Choose Always animate to override device motion preferences for cases and upgrades.

## 0.24.0 Pulse

- Flux and Overdrive each contain two animated firearm finishes, two sport glove variants and a returning knife finish. Inspect individual drops and play gun sounds before opening.
- Ion Cascade, Solar Flare, Phase Shift and Reactor Bloom add scrolling light, sculpted weapon details and local firing and draw effects. Opponent audio and weapon stats stay the same.
- Ice Circuit, Solar Rush, Orchid Volt and Acid Sprint bring new glove colors. Blades have a more reflective finish.
- Existing inventory IDs and per-weapon assignments carry forward.

## 0.23.1 Horizontal case openings

- Each opening now slides item cards under a fixed gold marker and highlights the saved drop. All 11 cases display their own possible rewards and exact odds below the reel. Wear and pattern appear on the results screen.
- Six distinct weapon illustrations show universal finishes. No change to the reward tables, equipment rules or upgrader.

## 0.23.0 Afterglow

- Cases stop three reels in sequence on the saved wear, finish and pattern seed. The upgrader displays its roll in motion and holds the result until reset. Both support skipping and reduced motion.
- Weekend combat XP doubles on Saturday and Sunday Eastern time. Fixed level awards remain unchanged.
- Added reactive HUD feedback, directional sound cues, improved shadows after map previews and smoother edges on supported hardware.

## 0.22.0 Overdrive

- Local Deathmatch adds Gun Run, a 15-weapon player challenge against three rifle bots, and Headshots Only for all combatants. Both disable utility.
- Firing Range adds Micro Flick, Pulse and Signal Lock with individual top tens and manual submissions.
- Practice any of 20 stages on Highline II and Neon Drift. Retry or advance without changing your best, earning XP or posting a score.
- Solo Zombies rotates double cash, reserve refills, double damage and recovery every eight kills. Co-op rules are unchanged.
- Load preview images in the map picker without constructing all nine 3D worlds.
- Limit platform searches to nearby pads and remove per-frame sorting of the opposing scoreboard.

## 0.21.0 Neon Drift

- Choose Bunny Hop → Neon Drift for a new 109-jump night course with its own checkpoints, personal best and top ten. Submit your time after finishing.
- Clear stale look input on pointer lock changes and guard against repeated large vertical mouse spikes within one frame.
- Skip distant platforms during bunny hop collision checks.

## 0.20.1 Duel recovery

- Rotate protected spawn pairs in private duels when both players have updated. Check both shoulders at standing and crouching height.
- Pause simulation during private duel connection loss. Recover over the existing connection or relay. Offer an optional unranked local bot after disconnect, retaining the series score.
- Refine factory finishes for moving parts, optics and magazines with cached materials.

## 0.20.0 Showdown

- Warm shaders during local WebGL deployment and reuse prepared materials in the first round.
- Accept explicit Highline II submissions from signed-in accounts including dev. Rank only the fastest submitted time per player. Add separate top tens for three aim drills.
- Add Showdown, AWP and Deagle duel rules, rematch voting, a tactical replay, reports and network diagnostics. Add bounded position rewind on the optional LAN server.
- Add HE, smoke and flash grenades, temporary bullet paths through WebGL smoke, a planted C4 model and teammate spectating in local Search & Destroy.
- Add Last Broadcast and Signal Vault survival maps, four perks, a Mystery Box, wall buys, an upgraded forge and animated hound waves. Accept upgraded co-op sniper damage.
- Add eleven original blade options, revise attack and movement animation, and expand uniform, glove, sound and weapon customization. Update the main menu, pass progress and prize wheels.

## Crossline and movement update

- Preload factory weapon detail during Crossline squad selection and keep one 4K atlas per gun slot.
- Reuse bot route search buffers and limit visibility checks to candidate paths.

- Added a shared elevated lane on Crossline with sloped approaches, lighting, radar markings and bullet collision.
- Filtered cursor resets and extreme pitch spikes without limiting total mouse movement per frame.
- Reduced hidden geometry in the warehouse and delayed adaptive resolution increases until performance stabilizes.
- Replaced abrupt bayonet flips with a smooth edge reveal. Reduced wrist rotation on karambit and butterfly inspections.
- Added browser checks for wrist rotation and camera input, and traversal tests for both ramp approaches.

## 0.19.0 — Surface detail

- Independent roughness and metalness maps for AK-47, M4A4, M4A1-S, Glock and USP-S.
- Lightweight 1024px maps and on-demand 4096px maps.
- Existing color textures, inventory finishes, weapon geometry, motion and decal anchors retained.
- See README.md for previous releases and verification instructions.
