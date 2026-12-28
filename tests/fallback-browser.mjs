// Drop a simulated guest connection and finish the same series locally.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      `
      Object.assign(window,{testMatch:()=>m,settings:()=>o,startDuel(){
        const channel={readyState:"open",bufferedAmount:0,send(){},close(){this.readyState="closed"}}
        prepareMap(combatScene(8))
        deploy(undefined,{map:8,side:1,rule:2,rival:"opponent",channel})
        channel.onmessage({data:JSON.stringify(["ready",false,1,0,[0,0],1])})
        m.round=5
        m.player.kills=3
        m.actors[1].kills=1
        channel.onmessage({data:JSON.stringify(["leave"])})
      }})`,
    loader: 'ts',
    resolveDir: process.cwd() + '/src',
  },
  outfile: 'test.js',
  write: false,
  bundle: true,
  target: 'es2022',
  loader: {
    '.woff2': 'dataurl',
    '.woff': 'dataurl',
    '.webp': 'dataurl',
    '.mp3': 'dataurl',
    '.glb': 'dataurl',
  },
})
const html = readFileSync('index.html', 'utf8').replace(
  '<script type="module" src="/src/main.ts"></script>',
  '<link rel="stylesheet" href="/test.css"><script src="/test.js"></script>',
)
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/tmp/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 800, height: 460 } })
  p.setDefaultTimeout(150000)
  const errors = []
  p.on('console', (x) => {
    if (x.type() === 'error') errors.push(x.text().slice(0,600))
  })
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
    localStorage.setItem(
      'az-local-v1',
      JSON.stringify({ mode: 0, graphicsRevision: 1, scale: 1, lean: false, shadows: true, mute: true, adaptive: false, sensitivity: 1 }),
    ),
  )
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.waitForSelector('#start:enabled')
  await p.evaluate(()=>window.startDuel())
  await p.waitForSelector('#fillBot')
  await p.click('#fillBot')
  await p.waitForFunction(()=>testMatch().practiceFill && testMatch().elapsed>.1)
  const current=await p.evaluate(()=>[testMatch().round, testMatch().side, testMatch().slot, testMatch().online,
    document.querySelector('#arenaName').textContent,document.querySelector('#enemy').textContent])
  assert.deepEqual(current,[5,1,1,false,'Showdown','NOVA · BOT'])
  const result=await p.evaluate(()=>{
    const m=testMatch()
    m.player.kills=12
    m.applyHit(0,true,150,1)
    m.wait=.001
    return [settings().passXP,settings().points]
  })
  await p.waitForSelector('#backPractice')
  assert.deepEqual(await p.evaluate(()=>[settings().passXP,settings().points]),result)
  await p.click('#backPractice')
  assert.deepEqual(errors,[])
  console.log('Practice fill passed with correct map, faction, weapon and no grants.')
}finally{await b.close()}
