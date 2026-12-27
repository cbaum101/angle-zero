// Each step is [target yaw, tuck, signed strafe duration]. No position or velocity edits.
import plan from './highline-route.json' with { type: 'json' }
export function runRoute(m) {
  const p = m.player,
    run = m.hop
  let jumps = 0
  const visited = new Set([run.standing])
  for (const [yaw, duck, strafe] of plan) {
    const delta = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw))
    m.keys.clear()
    m.keys.add('KeyW')
    m.keys.add('Space')
    if (duck) m.keys.add('KeyC')
    for (let t = 0; t < 110; t++) {
      if (t < 12) p.yaw += delta / 12
      if (t === 12 && strafe) m.keys.add(strafe > 0 ? 'KeyA' : 'KeyD')
      if (t >= 12 && t < 12 + Math.abs(strafe)) p.yaw += Math.sign(strafe) * 0.024
      if (t === 12 + Math.abs(strafe)) {
        m.keys.delete('KeyD')
        m.keys.delete('KeyA')
      }
      m.tick()
      if (run.falls) throw Error('Fall on hop ' + jumps)
      if (run.landed) {
        visited.add(run.standing)
        jumps++
        break
      }
    }
  }
  return { jumps, tiles: visited.size }
}
