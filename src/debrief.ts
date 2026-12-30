import { lineup, type Report } from './report'
import { teams, maps, fields } from './field'
import { difficulties, modes } from './sim'
import { profileProgress } from './vault'

const clock = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const name = (p: Report['players'][number]) =>
  p.id ? (p.name === p.name.toLowerCase() ? '' : 'BOT · ') + p.name : 'You'
const color = (side: number) => (side ? '#ff975b' : '#69d9ff')

export function showDebrief(
  root: HTMLElement,
  r: Report,
  animate: boolean,
  photo: (sides: number[], map: number) => string,
  hooks: { home: () => void; rematch: () => void; setup: () => void },
) {
  const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!
  const team = r.mode === 3,
    me = r.players[0],
    row = lineup(r),
    award = r.award,
    clip = r.clip
  const first = profileProgress(r.before),
    last = profileProgress(r.after),
    up = last.lv - first.lv
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const run = animate && !reduced && award.xp > 0
  const label = team ? teams[r.side] : 'You',
    foe = team ? teams[1 - r.side] : (r.online ? '' : 'BOT · ') + r.opponent
  const line = clip
    ? `${name(r.players[clip.killer])} <i>›</i> ${name(r.players[clip.victim])} &nbsp; / &nbsp; ${clip.weapon}${clip.head ? ' · Headshot' : ''}`
    : ''
  const accent = r.outcome === 'Victory' ? '#58f2bc' : r.outcome === 'Defeat' ? '#ff9472' : '#f9cf79'
  const accuracy = r.shots ? Math.round((100 * r.hits) / r.shots) + '%' : '—'
  const parts = award.xp
    ? `${award.weekend ? "2× WEEKEND · " : ""}10 completion · ${me.kills} kills${r.outcome === 'Victory' ? ' · 5 victory' : ''}`
    : 'No XP awarded'
  root.style.setProperty('--outcome', accent)
  root.parentElement!.classList.toggle('closingPlay', animate && !reduced)
  root.innerHTML = `<div class="resultScroll ${animate && !reduced ? 'entering' : ''}">
 <div class="resultHead">
 <div class="matchInfo"><small>${r.objective ? 'Competitive C4' : modes[r.mode]} / ${maps[r.map]}</small><strong>${difficulties[r.difficulty]} · ${clock(r.seconds)} · ${r.mode === 1 ? 'Limit ' : 'First to '}${r.target}${r.objective ? ' · ' + r.objective.reason : ''}</strong></div>
 <div class="resultCenter"><b role="status" id="verdict">${r.outcome}</b><div>${label} <b id="finalOwn">${r.own}</b><i>–</i><b id="finalEnemy">${r.enemy}</b> ${foe}</div></div>
 <button id="showTable">Scoreboard &nbsp; ›</button>
 </div>
 <section id="reviewStage">
 <div id="squadShot" role="img" aria-label="${team ? teams[r.side] + ' squad' : 'Match participants'}"></div>
 <div class="resultTiles" style="--cols:${row.length}">${row.map((p) => `<div class="playerTile ${p.id ? '' : 'local'}" style="--team:${color(p.side)}" data-id="${p.id}" data-kills="${p.kills}" data-deaths="${p.deaths}"><strong>${p.id ? (p.name === p.name.toLowerCase() ? '' : 'BOT · ') + p.name : 'You · ' + p.name}</strong><span><b>${p.kills}</b> K &nbsp; / &nbsp; <b>${p.deaths}</b> D</span></div>`).join('')}</div>
 </section>
 <section class="standings" hidden>${[...r.players]
   .sort(
     (a, b) =>
       (team ? Number(b.side === r.side) - Number(a.side === r.side) : 0) ||
       b.kills - a.kills ||
       a.deaths - b.deaths,
   )
   .map(
     (p) =>
       `<div class="row"><strong style="color:${color(p.side)}">${name(p)} ${team ? ' / ' + teams[p.side] : ''}</strong><span>${p.kills} K &nbsp; / &nbsp; ${p.deaths} D</span></div>`,
   )
   .join('')}</section>
 <section id="film" hidden><canvas width="780" height="450" id="tactical" aria-label="Overhead replay of final elimination"></canvas><div><small>TACTICAL REPLAY · ${maps[r.map]}</small><strong>${line}</strong><span id="filmTime"></span><button id="skipReplay">Return to squad</button></div></section>
 <section class="recapStats"><div class="myStats">${[
   ['Kills', me.kills],
   ['Deaths', me.deaths],
   ['Accuracy', accuracy],
   ['Headshot kills', r.headKills],
   ['Best streak', r.streak],
 ]
   .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
   .join('')}</div>
 ${clip ? `<button id="watch"><span><small>Final elimination · ${clock(clip.frames.at(-1)![0] / 1000)}</small>${line}</span><b>▷ Replay</b></button>` : ''}</section>
 <section class="rankBox">
 <div class="rankGain"><b id="earnedXP">+${award.xp} XP</b><small>${parts}</small></div>
 <div class="rankTrack">
 <div><strong id="profileRank">Profile rank ${last.lv}</strong>${up ? `<span class="rankUp">Rank up · ${first.lv} → ${last.lv}</span>` : ''}<span id="xpNumbers"></span></div>
 <div class="rankMeter" role="progressbar" aria-label="Profile XP"><i></i><em></em></div>
 <div><small>${r.before} → ${r.after} total XP</small><small id="remaining"></small></div>
 </div>
 <div class="passGain"><strong>Tier ${r.passTier} · +${award.pass} pass XP</strong><small>+$${award.credits} · +${award.cases} case token${award.cases === 1 ? '' : 's'}</small></div>
 </section></div>
 <div class="resultActions"><button id="back">‹ &nbsp; Main menu</button><button id="skipXP" ${run ? '' : 'hidden'}>Skip XP</button><div class="spacer"></div><button id="editSetup">Match setup</button><button id="again">Rematch &nbsp; ›</button></div>`
  root.scrollTop = 0
  let progressFrame = 0,
    replayFrame = 0,
    loadFrame = 0,
    disposed = false
  const table = root.querySelector<HTMLElement>('.standings')!
  const stage = el('reviewStage'),
    film = el('film')
  const meter = root.querySelector<HTMLElement>('.rankMeter')!
  const fill = meter.querySelector('em')!,
    base = meter.querySelector('i')!
  function display(total: number) {
    const p = profileProgress(total),
      max = p.lv === 100,
      need = 25 + 5 * p.lv
    const fraction = max ? 1 : p.xp / need
    base.style.width = 100 * (max ? 1 : p.lv === first.lv ? first.xp / need : 0) + '%'
    fill.style.width = 100 * fraction + '%'
    meter.setAttribute('aria-valuenow', String(Math.round(100 * fraction)))
    el('profileRank').textContent = 'Profile rank ' + p.lv
    el('xpNumbers').textContent = max ? 'Max rank' : p.xp + ' / ' + need + ' XP'
    el('remaining').textContent = max ? 'Rank cap reached' : need - p.xp + ' XP to rank ' + (p.lv + 1)
  }
  const finishXP = () => {
    cancelAnimationFrame(progressFrame)
    display(r.after)
    el('skipXP').hidden = true
  }
  el('skipXP').onclick = finishXP
  display(run ? r.before : r.after)
  const photoDeadline = performance.now() + 5000
  function intro() {
    if (disposed) return
    let url = ''
    try {
      url = photo(
        row.map((p) => p.side),
        r.map,
      )
    } catch {
      el('squadShot').textContent = 'Lineup preview unavailable'
      finishXP()
      return
    }
    if (!url && performance.now() >= photoDeadline) {
      el('squadShot').textContent = 'Lineup preview unavailable'
      finishXP()
      return
    }
    if (!url) {
      loadFrame = requestAnimationFrame(intro)
      return
    }
    el('squadShot').style.backgroundImage = 'url("' + url + '")'
    if (run && !el('skipXP').hidden) {
      const start = performance.now() + 400
      let previous = -1
      function advance(now: number) {
        const ratio = Math.max(0, Math.min(1, (now - start) / Math.min(1900, 950 + up * 280)))
        if (ratio === 1) return finishXP()
        const xp = r.before + Math.floor(award.xp * ratio)
        if (previous !== xp) display(xp)
        previous = xp
        progressFrame = requestAnimationFrame(advance)
      }
      progressFrame = requestAnimationFrame(advance)
    }
  }
  loadFrame = requestAnimationFrame(intro)
  function show(section: 'team' | 'standings' | 'film') {
    cancelAnimationFrame(replayFrame)
    film.hidden = section !== 'film'
    stage.hidden = section !== 'team'
    table.hidden = section !== 'standings'
    el('showTable').textContent = section === 'team' ? 'Scoreboard  ›' : '‹  Squad'
  }
  el('showTable').onclick = () => show(stage.hidden ? 'team' : 'standings')
  el('skipReplay').onclick = () => {
    show('team')
    el('watch').focus({ preventScroll: true })
  }
  if (clip)
    el('watch').onclick = () => {
      finishXP()
      show('film')
      const frames = clip.frames,
        start = performance.now(),
        begin = frames[0][0],
        end = frames.at(-1)![0]
      const ctx = (el('tactical') as HTMLCanvasElement).getContext('2d')
      if (!ctx) {
        show('team')
        el('watch').textContent = 'Replay unavailable'
        return
      }
      const field = fields[r.map],
        scale = Math.min(418 / (field.d * 2), 748 / (field.w * 2))
      const x = (pos: number) => 390 + pos * scale,
        z = (pos: number) => 225 + pos * scale
      el('skipReplay').textContent = 'Skip replay'
      const play = (now: number) => {
        const time = Math.min(end, begin + now - start)
        let j = 0
        while (j + 1 < frames.length && frames[j + 1][0] <= time) j++
        const f = frames[j],
          next = frames[j + 1] ?? f,
          mix = Math.min(1, (time - f[0]) / Math.max(1, next[0] - f[0]))
        ctx.fillStyle = '#07111f'
        ctx.fillRect(0, 0, 780, 450)
        ctx.fillStyle = '#1e3648'
        ctx.fillRect(x(-field.w), z(-field.d), 2 * field.w * scale, 2 * field.d * scale)
        ctx.fillStyle = '#586f80'
        for (const b of field.boxes)
          ctx.fillRect(x(b.x - b.w / 2), z(b.z - b.d / 2), b.w * scale, b.d * scale)
        const point = (i: number) => {
          const k = i * 3 + 1,
            t = f[k + 2] && next[k + 2] ? mix : 0
          return [x((f[k] + (next[k] - f[k]) * t) / 100), z((f[k + 1] + (next[k + 1] - f[k + 1]) * t) / 100)]
        }
        if (time === end) {
          const [a, b] = point(clip.killer),
            [c, d] = point(clip.victim)
          ctx.strokeStyle = '#ffe89b'
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.moveTo(a, b)
          ctx.lineTo(c, d)
          ctx.stroke()
        }
        for (const a of r.players) {
          const victim = a.id === clip.victim,
            killer = a.id === clip.killer
          if (!f[3 * a.id + 3] && !(victim && time === end)) continue
          const [cx, cy] = point(a.id)
          ctx.fillStyle = r.mode === 1 ? (a.id ? '#ff975b' : '#69d9ff') : color(a.side)
          ctx.strokeStyle = a.id === 0 ? '#fff' : '#06101c'
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.arc(cx, cy, killer || victim ? 9 : 6, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          if (killer || victim || !a.id) {
            ctx.font = 'bold 19px Barlow'
            ctx.fillStyle = '#fff'
            ctx.textAlign = 'center'
            ctx.lineWidth = 5
            ctx.strokeStyle = '#07111f'
            const text = (a.id ? a.name : 'YOU') + (victim && time === end ? ' ×' : '')
            const textY = Math.min(444, Math.max(20, cy + (victim ? 25 : -15)))
            ctx.strokeText(text, cx, textY)
            ctx.fillText(text, cx, textY)
          }
        }
        el('filmTime').textContent =
          ((time - begin) / 1000).toFixed(1) + ' / ' + ((end - begin) / 1000).toFixed(1) + ' s'
        if (time < end) replayFrame = requestAnimationFrame(play)
        else el('skipReplay').textContent = 'Return to squad'
      }
      replayFrame = requestAnimationFrame(play)
    }
  el('back').onclick = hooks.home
  el('again').onclick = hooks.rematch
  el('editSetup').onclick = hooks.setup
  el('back').focus({ preventScroll: true })
  return () => {
    root.parentElement!.classList.remove('closingPlay')
    disposed = true
    cancelAnimationFrame(loadFrame)
    cancelAnimationFrame(progressFrame)
    cancelAnimationFrame(replayFrame)
  }
}
