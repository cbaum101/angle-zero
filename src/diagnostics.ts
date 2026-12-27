// Bounded, browser-only diagnostics. The in-progress checkpoint belongs to this
// tab, so a second player opening another tab cannot trigger a false report.
const archiveKey = 'az-diagnostics-v1'
const checkpointKey = 'az-playing-v1'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type State = {
  build: string
  renderer: string
  mode: string
  map: string
  online: boolean
  round: number
  seconds: number
  resolution: string
  shadows: boolean
  lean: boolean
}
type Sample = { round: number; seconds: number; fps: number; worstMs: number; stalls: number }
type Snapshot = State & { at: number; samples: Sample[] }
type Entry = Snapshot & { event: string; fault?: string }

// Error text and stack URLs may contain local file paths or personal details.
// Only include the exception type and numeric line/column in stored reports.
function fault(error: unknown) {
  if (!(error instanceof Error)) return 'Unknown error'
  const kind = /^(Type|Range|Syntax|Reference|URI|Eval)?Error$/.test(error.name) ? error.name : 'Error'
  const frame = typeof error.stack === 'string' ? error.stack.match(/:(\d+):(\d+)\)?\s*$/m) : null
  return kind + (frame ? ' at line ' + frame[1] + ', column ' + frame[2] : '')
}
function read(store: Store | undefined, key: string) {
  try {
    const raw = store?.getItem(key)
    return raw && raw.length < 65536 ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function valid(s: Snapshot) {
  return (
    s &&
    typeof s.mode === 'string' &&
    typeof s.map === 'string' &&
    Number.isFinite(s.at) &&
    Array.isArray(s.samples) &&
    s.samples.length <= 30 &&
    s.samples.every((t) => t && Number.isFinite(t.fps) && Number.isFinite(t.worstMs))
  )
}
function storage(name: 'sessionStorage' | 'localStorage') {
  try {
    return window[name]
  } catch {
    return undefined
  }
}
export class Diagnostics {
  private samples: Sample[] = []
  private started = 0
  private frames = 0
  private worst = 0
  private stalls = 0
  private written = 0
  private round = 0
  private active = false
  private memory: Entry[] = []
  constructor(
    private state: () => State,
    private disk: Store | undefined = storage('localStorage'),
    private tab: Store | undefined = storage('sessionStorage'),
  ) {
    const previous = read(tab, checkpointKey)
    if (valid(previous)) {
      this.add({ ...previous, event: 'Session interrupted · cause unknown' })
      this.forget()
    }
  }
  history(): Entry[] {
    const list = read(this.disk, archiveKey)
    if (this.memory.length) return this.memory
    return Array.isArray(list) ? list.filter((e) => valid(e) && typeof e.event === 'string').slice(0, 5) : []
  }
  private add(entry: Entry) {
    const list = [entry, ...this.history()].slice(0, 5)
    this.memory = list
    try {
      if (this.disk) {
        this.disk.setItem(archiveKey, JSON.stringify(list))
        this.memory = []
      }
    } catch {}
  }
  private forget() {
    try {
      this.tab?.removeItem(checkpointKey)
    } catch {}
  }
  clear() {
    this.memory = []
    try {
      this.disk?.removeItem(archiveKey)
    } catch {}
    this.forget()
    this.samples = []
  }
  private snapshot(): Snapshot {
    return { ...this.state(), at: Date.now(), samples: this.samples.slice() }
  }
  private checkpoint(now: number) {
    this.written = now
    try {
      this.tab?.setItem(checkpointKey, JSON.stringify(this.snapshot()))
    } catch {}
  }
  begin(now: number) {
    this.samples = []
    this.round = this.state().round
    this.active = true
    this.resume(now)
  }
  resume(now: number) {
    this.frames = this.worst = this.stalls = 0
    this.started = now
    if (this.active) this.checkpoint(now)
  }
  // Only primitive counters on the hot path. No GPU readback or heap polling.
  frame(now: number, ms: number, round: number) {
    if (!this.active) return
    this.frames++
    this.worst = Math.max(this.worst, ms)
    if (ms >= 100) this.stalls++
    const elapsed = now - this.started
    const changed = round !== this.round
    if (elapsed < 1000 && !changed) return
    this.round = round
    if (elapsed > 0) {
      const { seconds } = this.state()
      this.samples.push({
        round,
        seconds,
        fps: Math.round((10000 * this.frames) / elapsed) / 10,
        worstMs: Math.round(this.worst),
        stalls: this.stalls,
      })
      if (this.samples.length > 30) this.samples.shift()
    }
    this.frames = this.worst = this.stalls = 0
    this.started = now
    if (changed || now - this.written >= 5000) this.checkpoint(now)
  }
  incident(event: string, error?: unknown) {
    this.add({ ...this.snapshot(), event, fault: error === undefined ? undefined : fault(error) })
    this.forget()
  }
  finish(event: string) {
    if (!this.active) return
    this.active = false
    this.add({ ...this.snapshot(), event })
    this.forget()
    this.samples = []
  }
  leave() {
    this.forget()
  }
  current(): Entry | null {
    return this.active ? { ...this.snapshot(), event: 'Current match' } : null
  }
}

export function showDiagnostics(root: HTMLElement, log: Diagnostics) {
  const current = log.current()
  const entries = current ? [current, ...log.history()] : log.history()
  const list = document.createElement('div')
  list.className = 'azHistory'
  root.replaceChildren(list)
  if (!entries.length) {
    list.textContent = 'No matches or interruptions recorded yet.'
    return
  }
  for (const e of entries) {
    const details = document.createElement('details')
    const title = document.createElement('summary')
    title.textContent = e.event + ' · ' + e.mode + ' · ' + new Date(e.at).toLocaleString()
    const info = document.createElement('p')
    info.textContent = [
      e.build,
      e.renderer,
      e.resolution,
      e.map,
      e.online ? 'Online' : 'Local',
      'Round ' + e.round,
      e.seconds + 's',
      e.fault,
    ]
      .filter(Boolean)
      .join('  /  ')
    details.append(title, info)
    if (e.samples.length) {
      const table = document.createElement('table')
      const head = table.createTHead().insertRow()
      for (const col of ['Time', 'Round', 'FPS', 'Longest frame', 'Frames ≥100ms']) {
        const th = document.createElement('th')
        th.textContent = col
        head.append(th)
      }
      const body = table.createTBody()
      for (const s of e.samples.slice().reverse()) {
        const row = body.insertRow()
        for (const v of [s.seconds + 's', s.round, s.fps, s.worstMs + ' ms', s.stalls])
          row.insertCell().textContent = String(v)
      }
      details.append(table)
    }
    list.append(details)
  }
  const save = document.createElement('button')
  save.textContent = 'Download JSON'
  save.onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' }))
    a.download = 'angle-zero-diagnostics.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const erase = document.createElement('button')
  erase.textContent = 'Clear history'
  erase.onclick = () => {
    log.clear()
    showDiagnostics(root, log)
  }
  list.append(save, erase)
}
