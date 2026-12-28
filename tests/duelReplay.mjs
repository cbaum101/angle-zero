import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const bundle = await build({
  stdin: {
    contents: `
 import {Match} from './src/sim.ts'
 import {Tape} from './src/report.ts'
 import {duelReplay} from './src/duelReplay.ts'
 Object.assign(window,{Match,Tape,duelReplay})
 `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  outfile: 'test.js',
})
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/tmp/chromium' })
try {
  const page = await b.newPage()
  await page.setContent('<main id="hud"><div id="board" hidden></div></main>')
  await page.addStyleTag({ content: bundle.outputFiles.find((f) => f.path.endsWith('.css')).text })
  await page.addScriptTag({ content: bundle.outputFiles.find((f) => f.path.endsWith('.js')).text })
  for (const role of [0, 1]) {
    const flags = await page.evaluate((side) => {
      const m = new Match(0, 1, false, false, undefined, side ? 8 : 0)
      const tape = new Tape()
      const film = document.getElementById('duelReplay')
      const board = document.getElementById('board')
      for (let j = 0; j < 31; j++) {
        m.elapsed = j * 0.1
        m.player.x = j * 0.04
        tape.sample(m)
      }
      m.keys.add('KeyW')
      m.damage(m.actors[side], m.actors[1 - side], true, 120, 0)
      tape.sample(m)
      window.duelReplay(m, tape, 100)
      const visible = !film.hidden && getComputedStyle(film).pointerEvents === 'none'
      const first = film.toDataURL()
      board.hidden = false
      const tab = getComputedStyle(film).display === 'none'
      board.hidden = true
      m.player.x = 400
      m.actors[1].z = 600
      window.duelReplay(m, tape, 150)
      const frozen = first === film.toDataURL()
      m.elapsed += 1.75
      window.duelReplay(m, tape, 1850)
      const advanced = first !== film.toDataURL() && !film.hidden
      const keys = m.keys.has('KeyW')
      m.elapsed += 0.26
      window.duelReplay(m, tape, 2110)
      const expires = film.hidden
      m.elapsed -= 1.5
      m.over = true
      const final = new Tape()
      final.sample(m)
      window.duelReplay(m, final, 2300)
      const hidden = film.hidden
      m.over = false
      m.wait = 0
      window.duelReplay(m, final, 2500)
      const live = film.hidden
      return { visible, tab, frozen, advanced, keys, expires, hidden, live }
    }, role)
    for (const [name, value] of Object.entries(flags)) assert.ok(value, 'duel ' + role + ' · ' + name)
  }
  console.log(
    'Duel replay passed for both eliminations, Tab, live pose isolation, key state, expiry and results.',
  )
} finally {
  await b.close()
}
