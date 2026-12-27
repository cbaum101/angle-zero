import { editor } from './avatar'
import './account.css'
const online =
  location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'
type Session = { name: string; rev: number; dirty: boolean }
let user: Session | null = null
try {
  if (online) user = JSON.parse(sessionStorage.getItem('az-session') || 'null')
} catch {}
const button = document.getElementById('account')!
button.hidden = !online
const key = () => (user ? 'az-profile-' + user.name : 'az-local-v1')
export function readSave() {
  return JSON.parse((user ? sessionStorage : localStorage).getItem(key()) || '{}')
}
export async function api(path: string, data: unknown = {}) {
  const r = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!r.ok && path !== 'save')
    throw Error(
      (
        {
          401: 'Incorrect username or password. Log in again if your session expired.',
          403: 'Developer access required.',
          404: 'Room or player not found.',
          409: 'Username taken or room already filled.',
          429: 'Too many attempts. Wait a minute.',
        } as Record<number, string>
      )[r.status] || 'Connection failed. Try again.',
    )
  if (!r.ok)
    throw Error(
      r.status === 409
        ? 'Another device saved first. Sign in again to load that save.'
        : r.status === 401
          ? 'Session expired. Sign out and log in again.'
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
  '<small>ANGLE ZERO &nbsp; / &nbsp; PROFILE</small><h2></h2><section></section><div role="status"></div><button id="backProfile">Back</button>'
document.body.append(dialog)
const status = dialog.querySelector('div')!
const el = (id: string) => document.getElementById(id) as HTMLButtonElement
let timer = 0,
  busy = false,
  paused = false
function show(text: string) {
  status.textContent = text
  button.textContent = user ? (user.dirty ? 'Save pending' : user.name) : 'Log in'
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
const section = dialog.querySelector('section')!
const hex = (a: ArrayBuffer) => Array.from(new Uint8Array(a), (x) => x.toString(16).padStart(2, '0')).join('')
const bytes = (s: string) => new TextEncoder().encode(s)
const digest = async (s: string) => hex(await crypto.subtle.digest('SHA-256', bytes(s)))
async function proof(name: string, pw: string) {
  const key = await crypto.subtle.importKey('raw', bytes(pw), 'PBKDF2', false, ['deriveBits'])
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: bytes('az-v1/angle-zero.pages.dev/' + name),
        iterations: 600000,
      },
      key,
      256,
    ),
  )
}
export const playerName = () => user?.name || ''
export let developer = false
export async function verify() {
  const res = await api('me')
  if (!user || user.name !== res.name) throw Error('Log in again.')
  return res.name
}
function open(title: string, html: string) {
  dialog.querySelector('h2')!.textContent = title
  section.innerHTML = html
  if (!dialog.open) dialog.showModal()
}
function auth(register = false, temporary = '', account = '') {
  show('')
  open(
    temporary ? 'Choose a password' : register ? 'Register' : 'Log in',
    '<form>' +
      (temporary
        ? ''
        : '<label>Username<input required name="username" autocomplete="username" minlength="3" maxlength="18" pattern="[a-zA-Z0-9_]{3,18}" placeholder="3–18 letters, numbers or _"></label>') +
      '<label>Password<input required name="password" type="password" autocomplete="' +
      (register || temporary ? 'new-password' : 'current-password') +
      '" minlength="12" maxlength="128" placeholder="At least 12 characters"></label>' +
      '<p>' +
      (register || temporary
        ? 'Write down your username and password and store them safely. No email is collected. Only the developers can reset a lost password after verifying ownership.'
        : 'Forgot your password? Contact the developers. Never share your password.') +
      '</p>' +
      (register ? '<p>Your guest progress will be copied into your new profile.</p>' : '') +
      '<button id="register">' +
      (temporary ? 'Save password' : register ? 'Register' : 'Log in') +
      '</button></form>',
  )
  const form = section.querySelector('form')!
  let avatar = register ? readSave().avatar || '' : ''
  if (register) {
    const root = document.createElement('div')
    root.className = 'picEdit'
    form.prepend(root)
    editor(root, avatar, (url) => (avatar = url))
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (busy) return
    busy = true
    el('register').disabled = true
    try {
      const d = new FormData(form),
        name = account || String(d.get('username')).toLowerCase(),
        pw = String(d.get('password'))
      if (temporary && (await digest('az-reset/' + name + '/' + pw)) === temporary)
        throw Error('Choose a different password.')
      show('Connecting…')
      const input = {
        name,
        proof: await proof(name, pw),
        temp: temporary || undefined,
        replace: !!temporary,
        profile: register ? { ...readSave(), avatar } : temporary ? readSave() : undefined,
      }
      let res = await api(register ? 'register' : 'login', input)
      if (res.challenge)
        res = await api('login', { ...input, temp: await digest('az-reset/' + name + '/' + pw) })
      if (res.replace) {
        busy = false
        auth(false, await digest('az-reset/' + name + '/' + pw), name)
        return
      }
      user = { name: res.name, rev: res.rev, dirty: false }
      sessionStorage.setItem(key(), res.profile)
      remember()
      location.reload()
    } catch (err) {
      show((err as Error).message)
      busy = false
      el('register').disabled = false
    }
  }
}
if (online) {
  show(user?.dirty ? 'Save pending' : '')
  el('newProfile').hidden = !!user
  el('newProfile').onclick = () => auth(true)
  el('backProfile').onclick = () => dialog.close()
  dialog.onclose = () => {
    if (!busy) section.innerHTML = ''
  }
  if (user) {
    const tag = document.querySelector('.profile small')!
    tag.textContent = user.name
    verify()
      .then((n) => {
        if (n === 'dev') {
          developer = true
          el('debug').hidden = false
          window.dispatchEvent(new Event('devready'))
        }
      })
      .catch(() => show('Session expired. Sign out and log in again.'))
  }
  button.onclick = () => {
    if (!user) return auth()
    open(
      user.name,
      '<p>Level, inventory, settings and last match sync automatically. Wait for Save pending to clear before leaving.</p><button id="sync">Save now</button><button id="logout">Sign out</button>' +
        (developer
          ? '<hr><p>Developer • Verify ownership before resetting another player.</p><input id="targetUser" placeholder="Username"><button id="resetUser">Issue temporary password</button>'
          : ''),
    )
    el('sync').onclick = () => {
      paused = false
      if (!user?.dirty) show('No pending changes')
      void sync()
    }
    el('logout').onclick = async () => {
      if (busy) return
      if (user?.dirty && !confirm('Discard unsynced changes?')) return
      try {
        await api('logout')
        sessionStorage.removeItem(key())
        sessionStorage.removeItem('az-session')
        location.reload()
      } catch (e) {
        show((e as Error).message)
      }
    }
    if (developer)
      el('resetUser').onclick = async () => {
        const name = el('targetUser').value.trim().toLowerCase()
        if (!/^[a-z0-9_]{3,18}$/.test(name) || !confirm('Reset ' + name + ' and revoke their sessions?'))
          return
        const pw = crypto.randomUUID()
        try {
          await api('reset', { name, digest: await digest(await digest('az-reset/' + name + '/' + pw)) })
          section.textContent = 'Send privately to ' + name + ' once: ' + pw
        } catch (e) {
          show((e as Error).message)
        }
      }
  }
  if (user?.dirty) void sync()
  window.addEventListener('beforeunload', (e) => {
    if (user?.dirty) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void sync()
  })
}
