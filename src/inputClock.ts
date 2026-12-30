import { step } from './sim.ts'

// Split a frame at key and trigger edges. Advance the old input state up to
// each edge, then run only the remaining physics ticks when rendering.
export class InputClock {
  private cursor = 0
  private remainder = 0
  private budget = 100
  private pressed = new Set<string>()
  private release = new Set<string>()

  reset(now: number) {
    this.cursor = now
    this.remainder = 0
    this.budget = 100
    this.pressed.clear()
    this.release.clear()
  }

  down(code: string) {
    if (code === 'KeyA' || code === 'KeyD' || code === 'KeyW' || code === 'KeyS') {
      this.pressed.add(code)
      this.release.delete(code)
    }
  }

  up(keys: Set<string>, code: string) {
    // A press shorter than one 120 Hz tick still gets exactly one step.
    if (this.pressed.has(code) && keys.has(code)) this.release.add(code)
    else keys.delete(code)
  }

  get alpha() {
    return this.remainder / step
  }

  advance(now: number, keys: Set<string>, tick: () => boolean, render = false) {
    // Event timestamps can be newer than the RAF timestamp that follows them.
    // Never rewind the simulation or grant a new catch-up budget per event.
    if (Number.isFinite(now) && now > this.cursor) {
      const ms = Math.min(this.budget, now - this.cursor)
      this.budget -= ms
      this.cursor = now
      this.remainder += ms / 1000
    }
    if (render) this.budget = 100
    while (this.remainder + 1e-10 >= step) {
      this.remainder = Math.max(0, this.remainder - step)
      const active = tick()
      if (this.pressed.size) {
        for (const code of this.release) keys.delete(code)
        this.release.clear()
        this.pressed.clear()
      }
      if (!active) {
        this.remainder = 0
        break
      }
    }
  }
}
