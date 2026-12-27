# Live Fire recordings

These are edited versions of the supplied files. The source labels below come from filenames. The uploads did not include separate audio license notices. No additional license is asserted here.

| Game event | Recording |
| --- | --- |
| Knife draw | u_dtbxmnju4i-taking-out-knife-217793.mp3 |
| AK-47 | microsammy-ak-47-firing-8760.mp3 |
| M4A1-S | M4A1 Silenced Shot-(SoundEffectsFactory.com)_.mp3 |
| USP-S | 827945__areniporgen__springfield-armory-1911-operator-suppressed.wav |
| Glock-18 | Glock 17 9mm Pistol-(SoundEffectsFactory.com)_.mp3 |
| AWP | AWP Sniper Shot-(SoundEffectsFactory.com)_.mp3 |
| Desert Eagle | Desert Eagle HQ-(SoundEffectsFactory.com)_.mp3 |

The ready-to-use PCM bank is in assets/shots16.ts. To recut with the originals, run `python tools/audio16.py /path/to/recordings` with NumPy, SciPy and ffmpeg installed. Edits include mono conversion for spatial panning, individual attack selection, filtering, gain balancing and fades. The AK includes short reflections. Playback varies the rate within 0.9% of the original. No future bullets are scheduled.

Run `CHROMIUM=/path/to/chromium node tests/audio16.mjs` for game input and event checks and `CHROMIUM=/path/to/chromium node tests/mix16.mjs` for single and ten-voice Web Audio renders.
