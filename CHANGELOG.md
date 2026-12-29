# Changelog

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
