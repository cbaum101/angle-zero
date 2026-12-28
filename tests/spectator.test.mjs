import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim.ts'
import { Objective } from '../src/objective.ts'
import { SquadView } from '../src/spectator.ts'

for (const side of [0, 1])
  test('Search & Destroy · follow only living teammates, side ' + side, () => {
    const m = new Match(3, 1, false, false, undefined, 0, side)
    const view = new SquadView()
    m.objective = new Objective(m, true)
    assert.equal(view.update(m, 0.01), undefined)
    m.player.hp = 0
    m.player.dead = 0.25
    assert.equal(view.update(m, 0.01), undefined)
    m.player.dead = 2
    m.press()
    m.keys.add('Space')
    const first = view.update(m, 0.01)
    assert.equal(first, m.actors[1])
    assert.ok(!m.tap && !m.primary && !m.keys.has('Space'))
    assert.equal(view.cycle('Space'), false)
    assert.equal(view.cycle('ArrowLeft'), true)
    assert.equal(view.target, m.actors[4])
    m.actors[1].hp = 0
    assert.equal(view.cycle('ArrowRight'), true)
    assert.equal(view.target, m.actors[2])
    m.actors[2].hp = 0
    assert.equal(view.update(m, 0.01), m.actors[3])
    m.actors[3].hp = m.actors[4].hp = 0
    assert.equal(view.update(m, 0.01), undefined)
    m.objective.advance()
    assert.equal(view.update(m, 0.01), undefined)
    assert.equal(view.cycle('ArrowRight'), false)
    assert.ok(m.player.hp && !m.tap && !m.primary && !m.keys.has('Space'))
  })
test('No spectator during intermission or outside Search & Destroy', () => {
  const m = new Match(3, 1, false, false)
  const view = new SquadView()
  m.player.hp = 0
  m.player.dead = 3
  assert.equal(view.update(m, 0.1), undefined)
  m.objective = new Objective(m, true)
  m.wait = 1
  assert.equal(view.update(m, 0.1), undefined)
  m.wait = 0
  m.over = true
  assert.equal(view.update(m, 0.1), undefined)
})
