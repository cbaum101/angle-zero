import './career.css'
import { type Wallet, profileProgress, goals, bounty, jobs, refresh } from './vault.ts'
import { duration, tier } from './progress.ts'
import { loot } from './caseArt'
import { balance } from './cash.ts'

type Profile = {
  points: number
  prestige: number
  banked: number
  passXP: number
  season: number
  wallet: Wallet
}
type View = 'stats' | 'awards' | 'pass'
type Panel = (id: string, title: string, body: string, wide: boolean) => void
const number = (n: number) => n.toLocaleString('en-US')
const meter = (n: number, max: number) =>
  `<div class="crMeter"><i style="width:${Math.min(100, (100 * n) / max)}%"></i></div>`
const stat = (name: string, value: string | number) =>
  `<article><small>${name}</small><strong>${typeof value === 'number' ? number(value) : value}</strong></article>`

function stats(p: Profile) {
  const s = p.wallet.stats
  const pct = (n: number, max: number) => (max ? ((100 * n) / max).toFixed(1) + '%' : '—')
  const win = pct(s.wins, s.matches)
  return `<div class="crLead"><div><small>Combat record</small><strong>${number(s.matches)} ${s.matches === 1 ? 'match' : 'matches'}</strong></div>
 <div><small>Win rate</small><strong>${win}</strong></div>
 <div><small>K / D</small><strong>${s.matches ? (s.kills / Math.max(1, s.deaths)).toFixed(2) : '—'}</strong></div>
 </div>
 <div class="crGrid">${stat('Wins', s.wins)}${stat('Kills', s.kills)}${stat('Deaths', s.deaths)}${stat('Assists', s.assists)}
 ${stat('Headshot kills', s.headshots)}${stat('Headshot rate', pct(s.headshots, s.kills))}${stat('Best streak', s.bestStreak)}${stat('Most kills in a match', s.bestKills)}
 ${stat('Rifle kills', s.rifleKills)}${stat('Best rifle kills in a match', s.bestRifle)}${stat('Highest level', p.prestige ? 100 : Math.max(s.highestLevel, profileProgress(p.points).lv))}${stat('Kills per match', s.matches ? (s.kills / s.matches).toFixed(1) : '—')}
 </div>
 <p>Combat stats count completed matches since tracking began. Older saves keep their XP and inventory.</p>
 <div class="crGrid">${stat('Lifetime XP', p.banked + p.points)}${stat('Level', profileProgress(p.points).lv)}${stat('Prestige', p.prestige)}${stat('Cases opened', p.wallet.opened)}</div>`
}

function achievements(p: Profile) {
  const w = p.wallet,
    s = w.stats
  const level = p.prestige ? 100 : profileProgress(p.points).lv
  const milestones: [string, string, number, number][] = [
    ['First contact', 'Finish a combat match', s.matches, 1],
    ['In rotation', 'Finish 25 combat matches', s.matches, 25],
    ['Veteran', 'Finish 100 combat matches', s.matches, 100],
    ['Breakthrough', 'Win a combat match', s.wins, 1],
    ['Front runner', 'Win 10 combat matches', s.wins, 10],
    ['Triple threat', 'Get 3 kills in one life', s.bestStreak, 3],
    ['Untouchable', 'Get 10 kills in one life', s.bestStreak, 10],
    ['Century', 'Score 100 kills', s.kills, 100],
    ['Sharpshooter', 'Get 25 headshot kills', s.headshots, 25],
    ['Wingman', 'Assist 10 kills', s.assists, 10],
    ['Full tilt', 'Get 20 kills in one match', s.bestKills, 20],
    ['Collector', 'Open 10 cases', w.opened, 10],
    ['Halfway', 'Reach level 50', level, 50],
    ['At the summit', 'Reach level 100', level, 100],
    ['New horizon', 'Prestige once', p.prestige, 1],
  ]
  const count = milestones.filter(([, , n, m]) => n >= m).length
  const marks = [
    'M8 16H32M8 23H32M16 9L24 30',
    'M20 6L34 29H6ZM20 16V24',
    'M7 13L20 28L33 13M7 6L20 21L33 6',
    'M9 9L31 31M31 9L9 31',
    'M8 20H32M20 8V32M12 12H28V28H12Z',
  ]
  return `<div class="crLine"><b>Achievements</b><span>${count} / 15 unlocked</span></div>${meter(count, 15)}
 <div class="crAwards">${milestones
   .map(
     ([title, desc, n, m], i) => `<article class="${n >= m ? 'crWon' : ''}">
 <svg viewBox="0 0 40 46" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 10L20 2L38 10V31L20 44L2 31Z" fill="#0a111a"/><path d="${marks[i % 5]}" transform="translate(0 2)"/><path d="M${16 - (i % 3) * 3} 35h${8 + (i % 3) * 6}" /></svg>
 <div><b>${title}</b><span>${desc}</span><small>${n >= m ? '✓ Unlocked' : number(n) + ' / ' + number(m)}</small>${meter(n, m)}</div></article>`,
   )
   .join('')}</div>`
}

const token =
  '<svg viewBox="0 0 80 48" aria-hidden="true"><path fill="#579fbe" d="M14 12H66V39H14Z"/><path stroke="#c6f2ff" fill="#14334d" stroke-width="3" d="M14 12H66V22H14ZM31 12V7H49V12M20 13V40M60 13V40"/><path fill="#ffcf60" d="M34 19H46V30H34Z"/></svg>'
const credits =
  '<svg viewBox="0 0 80 48" aria-hidden="true"><path stroke="currentColor" fill="#143043" stroke-width="2" d="M14 20L57 5L66 29L23 44ZM14 12H66V37H14Z"/><circle fill="currentColor" cx="40" cy="24" r="10"/><path stroke="currentColor" stroke-width="3" d="M21 24H26M54 24H59"/><text fill="#122838" font-size="18" font-weight="bold" text-anchor="middle" x="40" y="30">$</text></svg>'
function pass(p: Profile) {
  const unlocked = tier(p.passXP)
  const days = Math.max(0, Math.ceil((p.season + duration - Date.now()) / 86400000))
  const nextTier = Math.min(100, unlocked+1)
  const tokenCount = Math.min(19, Math.floor(unlocked/5))
  const creditsEarned = (Math.min(99, unlocked)-tokenCount)*25
  const upcoming = nextTier===100?'Gilt Abyss gloves':nextTier%5?'$25':'Case token'
  const cards = Array.from({ length: 100 }, (_, i) => {
    const n = i + 1,
      final = n === 100,
      earned = n <= unlocked,
      next = !earned && n === unlocked + 1
    return `<article class="crTier ${earned ? 'crWon' : next ? 'crNext' : ''} ${final ? 'crFinal' : ''}"><small>Tier ${n}</small>
 <div>${final ? loot(11) : n % 5 ? credits : token}</div><b>${final ? 'Gilt Abyss' : n % 5 ? '$25' : 'Case token'}</b>
 <span>${earned ? '✓ Earned' : final ? 'Gloves · #777' : next && days ? 'Up next' : number(n * 100) + ' XP'}</span></article>`
  }).join('')
  return `<div class="crLine"><b>Season 01 · Free</b><span>${days ? days + ' days left' : 'Ended'}</span><b>Tier ${unlocked} / 100</b></div>
 <div class="crPassProgress">
   <div class="crLine"><b>${unlocked===100?'All rewards earned':days?'Next · '+upcoming:'Season closed'}</b>
     <span>${unlocked<100&&days?(nextTier*100-p.passXP)+' XP to tier '+nextTier:number(p.passXP)+' XP'}</span>
   </div>
   <div role="progressbar" aria-label="Current battle pass tier" aria-valuenow="${unlocked===100?100:p.passXP%100}" aria-valuemin="0" aria-valuemax="100">${meter(unlocked===100?100:p.passXP%100,100)}</div>
   <small>Delivered · $${number(creditsEarned)} · ${tokenCount} case token${tokenCount===1?'':'s'}${unlocked===100?' · Gilt Abyss gloves':''}</small>
 </div>
 <div class="crJump"><button data-jump="1">Start</button><button data-jump="${Math.min(100, unlocked + 1)}">${number(p.passXP)} XP · Current tier</button><button data-jump="100">Final reward</button></div>
 <section class="crTrack" aria-label="All 100 free rewards" tabindex="0">${cards}</section>
 <p>Weekend bonus · Double pass XP on Saturday and Sunday Eastern. Base rewards for a scored match are 100 pass XP, plus 5 per kill and 40 for a win. Every 100 XP delivers a reward automatically. Training, bunny hop and early exits give no pass XP.</p>
 <div class="crLine"><b>Daily contracts</b><span>Refresh at 7 PM ET</span></div>
 <div class="jobs">${jobs.map((job, i) => `<div><span>${job}</span><b>${p.wallet.counts[i]} / ${goals[i]}</b><small>${p.wallet.counts[i] === goals[i] ? 'Paid' : '$' + bounty[i]}</small></div>`).join('')}</div>
 <button id="wallet" class="primary">Shop & cases · ${balance(p.wallet.credits)}</button>`
}

export function career(p: Profile, panel: Panel, shop: () => void, view: View = 'stats') {
  const pages = { stats: 'Career stats', awards: 'Achievements', pass: 'Battle pass' }
  if (view === 'pass') refresh(p.wallet)
  panel(
    view === 'pass' ? 'pass' : 'career',
    view === 'pass' ? 'Operation Genesis' : 'Career',
    `<div id="crPanel"><nav>${Object.entries(pages)
      .map(([id, title]) => `<button data-page="${id}" aria-pressed="${id === view}">${title}</button>`)
      .join('')}</nav>${view === 'pass' ? pass(p) : view === 'stats' ? stats(p) : achievements(p)}</div>`,
    true,
  )
  const root = document.getElementById('crPanel')!
  const box = root.closest('#dialog')
  if (box) box.scrollTop = 0
  root
    .querySelectorAll<HTMLButtonElement>('[data-page]')
    .forEach((b) => (b.onclick = () => career(p, panel, shop, b.dataset.page as View)))
  const track = root.querySelector<HTMLElement>('.crTrack')
  if (!track) return
  const jump = (n: number) => {
    const target = track.children[n - 1]
    track.scrollTop += target.getBoundingClientRect().top - track.getBoundingClientRect().top
  }
  root
    .querySelectorAll<HTMLButtonElement>('[data-jump]')
    .forEach((b) => (b.onclick = () => jump(Number(b.dataset.jump))))
  root.querySelector<HTMLButtonElement>('#wallet')!.onclick = shop
  jump(Math.min(tier(p.passXP) + 1, 100))
}
