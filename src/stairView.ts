// Continuous eye line through the centres of successive risers. Walking
// uses a 33 cm footprint, so contact precedes the visual tread by 33 cm.
// These are camera targets only. Floors, shots and packets use actual y.
export function rampView(map: number, x: number, z: number, y: number) {
  const X = Math.abs(x),
    Z = Math.abs(z)
  let target: number
  if (map === 0 && Z > 16.8 && X > 6 && X < 11)
    target = Math.min(2.52, Math.max(0, ((X - 6.9 + 0.33 + 0.15) * 0.21) / 0.3))
  else if (map === 2 && z > -7.2 && z < -5.2 && x > 6.6 && x < 16)
    target = 0.12 + Math.min(5.6, Math.max(0, ((15.2 - x + 0.33 + 0.2) * 0.28) / 0.4))
  else if (map === 2 && x > 14.6 && x < 16.5 && z < -8)
    target = 0.12 + Math.min(5.6, Math.max(0, ((z + 8.8 + 17 * 0.356 + 0.33 + 0.178) * 5.6) / (17 * 0.356)))
  else if (map === 3 && X < 1.2 && Z > 2.5 && Z < 8.5)
    target = Math.min(2.4, Math.max(0, (7.6 - Z + 0.33 + 0.2) * 0.5))
  else if (map === 5 && Z >= 4.4 && Z <= 6 && x > -3.44 && x < 4)
    target = Math.min(5.2, Math.max(0, ((3.2 - x + 0.33 + 0.23) * 0.4) / 0.46))
  else if (map === 6 && X > 2.3 && X < 3.42 && x * z > 0 && Z < 6.8)
    target = Math.min(4, Math.max(0, (Z - 1.6 + 0.33 + 0.2) / 1.2))
  else return
  // Ignore passages underneath and unrelated nearby cover.
  if (Math.abs(target - y) <= 0.215) return target
}
