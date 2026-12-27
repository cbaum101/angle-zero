import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import './account.css'
const online =
  location.protocol === 'https:' ||
  location.hostname === 'localhost' ||
  location.hostname === '127.0.0.1'
type Session = { name: string; rev: number; dirty: boolean }
let user: Session | null = null
try {
  if (online) user = JSON.parse(sessionStorage.getItem('az-session') || 'null')
} catch {}
const button = document.getElementById('account')!
button.hidden = !online
const key = () => (user ? 'az-profile-' + user.name : 'az-local-v1')
export function readSave() {
  return JSON.parse(
    (user ? sessionStorage : localStorage).getItem(key()) || '{}',
  )
}
async function api(path: string, data: unknown = {}) {
  const r = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!r.ok)
    throw Error(
      r.status === 409
        ? 'Another device saved first. Sign in again to load that save.'
        : r.status === 401
          ? 'Sign in again with the registered passkey.'
          : r.status === 413
            ? 'Save too large. Keep this tab open.'
            : 'Cloud unavailable. Guest play still works.',
    )
  if (!r.headers.get('content-type')?.includes('application/json'))
    throw Error('Cloud saves require the ANGLE ZERO server.')
  return r.json()
}
const dialog = document.createElement('dialog')
dialog.id = 'accountPanel'
dialog.innerHTML =
  '<small>ANGLE ZERO &nbsp; / &nbsp; PROFILE</small><h2></h2><p></p><div role="status"></div><button id="register">Register</button><button id="login">Sign in</button><button id="sync">Save now</button><button id="logout">Sign out</button><button id="backProfile">Back</button>'
document.body.append(dialog)
const status = dialog.querySelector('div')!
const el = (id: string) => document.getElementById(id) as HTMLButtonElement
let timer = 0,
  busy = false,
  paused = false
function show(text: string) {
  status.textContent = text
  button.textContent = user
    ? user.dirty
      ? 'Save pending'
      : user.name
    : 'Sign in / Register'
}
function remember() {
  sessionStorage.setItem('az-session', JSON.stringify(user))
}
async function sync() {
  if (!user || !user.dirty || busy || paused) return
  busy = true
  const snapshot = sessionStorage.getItem(key())
  try {
    const data = await api('save', { ...user, profile: readSave() })
    user.rev = data.rev
    user.dirty = sessionStorage.getItem(key()) !== snapshot
    remember()
    show(user.dirty ? 'Saving…' : 'Saved to cloud')
    if (user.dirty) timer = window.setTimeout(sync, 350)
  } catch (e) {
    paused = true
    show((e as Error).message)
  } finally {
    busy = false
  }
}
export function writeSave(value: unknown) {
  const raw = JSON.stringify(value)
  if (!user) {
    localStorage.setItem(key(), raw)
    return
  }
  if (sessionStorage.getItem(key()) === raw) return
  sessionStorage.setItem(key(), raw)
  user.dirty = true
  remember()
  clearTimeout(timer)
  if (!paused) {
    show('Saving…')
    timer = window.setTimeout(sync, 500)
  }
}
if (online) {
  show(user?.dirty ? 'Save pending' : '')
  button.onclick = () => {
    dialog.querySelector('h2')!.textContent = user ? user.name : 'Cloud saves'
    dialog.querySelector('p')!.textContent = user
      ? 'Level, inventory, results and settings sync automatically. Sign in again to load the latest cloud save. Signing out returns to your separate guest profile.'
      : 'Register with a passkey to copy this guest’s level, inventory, results and settings to the server. Sign in on another device with the same passkey. Keep a backup of your passkey. Guest play saves only in this browser.'
    el('register').hidden = !!user
    el('logout').hidden = el('sync').hidden = !user
    dialog.showModal()
  }
  el('backProfile').onclick = () => dialog.close()
  el('sync').onclick = () => {
    paused = false
    if (!user?.dirty) show('No pending changes')
    void sync()
  }
  for (const action of ['register', 'login', 'logout'])
    el(action).onclick = async () => {
      if (busy) return
      if (user?.dirty && !confirm('Discard unsynced progress in this tab?'))
        return
      busy = true
      try {
        show('Connecting…')
        if (action === 'logout') {
          await api(action)
          sessionStorage.removeItem(key())
          sessionStorage.removeItem('az-session')
        } else {
          const optionsJSON = await api('begin', { action })
          const response =
            action === 'register'
              ? await startRegistration({ optionsJSON })
              : await startAuthentication({ optionsJSON })
          const data = await api(action, {
            response,
            profile: action === 'register' ? readSave() : undefined,
          })
          if (user) sessionStorage.removeItem(key())
          user = { name: data.name, rev: data.rev, dirty: false }
          sessionStorage.setItem(key(), data.profile)
          remember()
        }
        location.reload()
      } catch (e) {
        show((e as Error).message)
        busy = false
      }
    }
  if (user?.dirty) void sync()
  window.addEventListener('beforeunload', (e) => {
    if (user?.dirty && !busy) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void sync()
  })
}
