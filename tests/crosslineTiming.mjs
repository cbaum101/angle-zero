// Three short WebGL duels at full quality. Accelerate round breaks and
// alternate lethal hits so both sides respawn on a predictable schedule.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8').replace(
        '      frame(now)',
        '      const t0=performance.now();frame(now);window.samples?.push([now, performance.now()-t0]);',
      ) +
      '\nObject.assign(window,{testMatch:()=>m,settings:()=>o})',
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
    if (x.type() === 'error') console.error(x.text())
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
  await p.addInitScript(() => {
    window.samples=[]
    window.uploads=0
    const gl=WebGL2RenderingContext.prototype
    const upload=gl.texSubImage2D
    gl.texSubImage2D=function(...args){
      if(args.at(-1)?.width===4096 || args[4]===4096) window.uploads++
      return upload.apply(this,args)
    }
  })
  await p.goto('http://127.0.0.1/?renderer=webgl')
  for(const id of ['start','join0','deploy']) await p.click('#'+id)
  await p.waitForSelector('#hud:visible')
  const rows=await p.evaluate(async()=>{
    const m=testMatch(), rows=[]
    if(settings().lean||!settings().shadows||settings().scale!==1||m.map!==0||m.mode!==0) throw Error('Expected Crossline duel')
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    for(let i=0;i<3;i++){
      const round=m.round
      m.keys.add('KeyD')
      const start=uploads
      window.samples=[]
      for(const slot of [0,1,2,0]){
        m.switch(slot)
        for(let f=0;f<6;f++){
          window.onmousemove(new MouseEvent('mousemove',{movementX:f%2?5:-5}))
          await frame()
        }
      }
      m.keys.clear()
      const cpu=samples.map(s=>s[1]).sort((a,b)=>a-b)
      const dt=samples.slice(1).map((s,j)=>s[0]-samples[j][0]).sort((a,b)=>a-b)
      rows.push({round,uploads:uploads-start,frames:cpu.length,cpuMedian:cpu[Math.floor(cpu.length/2)],cpuMax:cpu.at(-1),median:dt[Math.floor(dt.length/2)],p95:dt[Math.floor(dt.length*.95)]})
      if(!m.wait)m.applyHit(i%2,true,110,0)
      for(let j=0;j<260&&m.wait;j++)m.tick()
      if(m.round!==round+1)throw Error('Round failed '+round)
    }
    return rows
  })
  console.table(rows)
  assert.deepEqual(errors,[])
  assert.ok(rows.every(row=>row.frames>=23))
  assert.ok(rows.slice(1).every(row=>row.uploads===0), "Repeated 4K uploads after warmup")
} finally { await b.close() }
