import { Guard } from './guard'
import * as T from 'three'
import { teams, maps, primaryNames, primaryId } from './field'
import { deathRules, modes, Match } from './sim'

const panel = document.getElementById('briefing')!
const camera = new T.PerspectiveCamera(40, 1, 0.04, 80)
const stage = new T.Scene()
import {Swat} from './swat'
import {style,names,uniform,trim} from './operator'
const operators=new Map<number,Swat>()
const squad: Guard[] = []
const light = new T.DirectionalLight(0xffedd8, 2.4)
light.position.set(2, 6, 3)
const edge = new T.DirectionalLight(0xc1deff, 3)
edge.position.set(-1, 3, -2)
stage.add(light, edge, new T.HemisphereLight(0xe5f3ff, 0xc2ab98, 1.4))
type Render = (scene: T.Scene, camera: T.PerspectiveCamera, clear: boolean) => void
export function briefing(
  m: Match,
  picking: boolean,
  select: (n: number) => void,
  back: () => void,
  play: () => void,
  render: Render,
  scopeFor:(side:number)=>boolean=()=>m.sniper,
) {
  panel.hidden = false
  const side = m.side
  const show = picking ? [1, 0] : m.mode === 3 ? [side, side, side, side, side] : [side]
  const agents = [2, 1, 0, 3, 4]
  const aspect = window.innerWidth / window.innerHeight
  const f = Math.min(1, aspect / 1.58)
  camera.aspect = aspect
  camera.fov = 40
  camera.position.set(0, 1.16, 4.6 / f)
  camera.rotation.set(0.015, 0, 0)
  camera.updateProjectionMatrix()
  squad.forEach((g) => (g.root.visible = false))
  operators.forEach(op=>op.root.visible=false)
  let cards = ''
  show.forEach((n, i) => {
    if (!squad[i]) {
      const g = new Guard()
      squad.push(g)
      stage.add(g.root)
    }
    const g = squad[i]
    g.root.visible = true
    g.setSide(n)
    g.hero = picking || i % 2 === 0
    const k = picking ? i - 0.5 : i - (show.length - 1) / 2
    const x = picking ? (k * aspect * 1.55) / f : k * 0.94
    g.root.position.set(x, 0, picking ? 0 : 0.26 - 0.2 * Math.abs(k))
    g.root.rotation.y = -Math.sign(k) * 0.31 + (g.hero ? 0.26 : -0.17)
    g.update(i * 0.1, 0, 0, 0)
    const id = show.length === 5 ? agents[i] : 0
    if(!id && style){
      const key=style*2+(picking?i:0);let operator=operators.get(key)
      if(!operator){operator=new Swat(style);operators.set(key,operator);stage.add(operator.root)}
      operator.colors(uniform,trim)
      operator.rest()
      operator.root.visible=true
      operator.root.position.copy(g.root.position)
      operator.root.rotation.y=-0.18
      g.root.visible=false
    }
    cards += picking
      ? `<button class="faction side${n}" id="join${n}"><b>${teams[n]}</b><small>${n ? 'Raiders' : 'Response'} &nbsp; / &nbsp; ${m.deathRule===1?"M249":!n&&m.silenced&&!scopeFor(n)?"M4A1-S":primaryNames[primaryId(n, scopeFor(n))]}</small><span>Join ${teams[n]} &nbsp; ›</span></button>`
      : `<div class="callsign side${n} ${!id ? 'local' : ''}" style="left:${50 + (100 * x) / ((camera.position.z - g.root.position.z) * aspect * 0.728)}%">${id ? 'BOT · ' + m.actors[id].name : style?'YOU · '+names[style]:'YOU'}</div>`
  })
  const rules = m.duelRule ? (m.duelRule===1?'AWP only':'Deagle only') : m.objective
    ? 'Search & Destroy · First to 3'
    : m.mode === 3
      ? '5v5 · First to ' + m.killTarget + ' team kills'
      : m.deathRule ? deathRules[m.deathRule] : modes[m.mode]
  panel.innerHTML = `<div class="stageHead">LOCAL &nbsp; / &nbsp; ${maps[m.map]} &nbsp; / &nbsp; ${rules}<b>${picking ? 'Choose your side' : teams[side]}</b></div>
    ${cards}<button id="stageBack">‹ &nbsp; ${picking ? 'Back' : 'Change side'}</button>
    ${picking ? '' : '<button id="deploy" class="primary">Deploy</button>'}`
  document.getElementById('stageBack')!.onclick = back
  if (picking) for (const n of show) document.getElementById('join' + n)!.onclick = () => select(n)
  else document.getElementById('deploy')!.onclick = play
  render(stage, camera, picking)
}
