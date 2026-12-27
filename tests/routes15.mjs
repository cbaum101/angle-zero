import { walk, paths } from './paths15.mjs'
import { Match } from '../src/sim.ts'
for (let test of paths) {
  const m = new Match(0, 1, false, false, undefined, test[0])
  try {
    console.log(test[0], walk(test, m))
  } catch (e) {
    console.log(e.message)
    process.exitCode = 1
  }
}
