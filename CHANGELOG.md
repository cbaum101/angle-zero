# Changelog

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
