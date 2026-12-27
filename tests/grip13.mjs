// Browser regression. The instrumented entry is built in memory only. The two
// hooks advance the real simulation and inject a one-off game frame failure.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents: readFileSync('src/main.ts', 'utf8') + '\nObject.assign(window,{testMatch:()=>m})',
    loader: 'ts',
    resolveDir: process.cwd() + '/src',
  },
  outfile: 'test.js',
  write: false,
  bundle: true,
  target: 'es2022',
  loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.webp': 'dataurl', '.mp3': 'dataurl' },
})
const html = readFileSync('index.html', 'utf8').replace(
  '<script type="module" src="/src/main.ts"></script>',
  '<link rel="stylesheet" href="/test.css"><script src="/test.js"></script>',
)
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 800, height: 460 } })
  p.setDefaultTimeout(90000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ body: html, contentType: 'text/html' })
    const file = bundle.outputFiles.find((f) => f.path.endsWith(path))
    if (!file) return route.abort()
    return route.fulfill({
      body: file.text,
      contentType: path.endsWith('.js') ? 'text/javascript' : 'text/css',
    })
  })
  await p.addInitScript(() =>
    localStorage.setItem('az-local-v1', JSON.stringify({ mode: 0, scale: 0.5, lean: true, shadows: false })),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  await p.evaluate(()=>{const m=testMatch();m.tick=()=>{};m.player.shield=1e6;m.actors.slice(1).forEach(a=>a.hp=0)})
  for(const [name,slot,pose] of [['rifle',0,0],['inspect',0,.46],['pistol',1,0],['knife',2,0],['flip',2,.38],['reload',0,0]]){
    await p.evaluate(([slot,pose,name])=>{const m=testMatch();m.slot=slot;m.reload=0;m.draw=0;m.inspect=pose;if(name==='reload'){m.ammo[0]=2;m.reload=.28}},[slot,pose,name])
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
    await p.screenshot({path:'/tmp/elf-'+name+'.jpg'})
    console.log(name,await p.evaluate(()=>[testMatch().slot,testMatch().inspect,testMatch().reload,document.pointerLockElement?.id]))
  }
  assert.deepEqual(errors,[])
}finally{await b.close()}
