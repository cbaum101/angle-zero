// Instrument WebGL object lifetimes over a repeated Crossline duel.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const bundle = await build({
  stdin: {
    contents:
      readFileSync('src/main.ts', 'utf8') +
      '\nimport {peers as peerSet} from "./transport";import {swatReady} from "./swat";Object.assign(window,{peerSet,swatReady,testMatch:()=>m,shadowToggle:(on)=>resize(0.5,"Native",on,true),redraw:()=>draw(m,.016,.5,0,0,70,1,false,0)})',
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
  executablePath: process.env.CHROMIUM||'/tmp/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 840, height: 500 } })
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
      JSON.stringify({
        mode: 0,
        mute: true,
        scale: 0.5,
        lean: true,
        shadows: false,
        adaptive: false,
        sensitivity: 1,
      }),
    ),
  )
  await p.addInitScript(() => {
    window.handles = {}
    for (const type of ['Buffer', 'Texture', 'Program', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
      const key = 'create' + type,
        drop = 'delete' + type
      const gl = WebGL2RenderingContext.prototype
      const create = gl[key],
        release = gl[drop],
        live = new WeakSet()
      handles[type] = 0
      gl[key] = function (...args) {
        const obj = create.apply(this, args)
        if (obj) {
          live.add(obj)
          handles[type]++
        }
        return obj
      }
      gl[drop] = function (obj) {
        if (live.delete(obj)) handles[type]--
        return release.call(this, obj)
      }
    }
  })
  await p.goto('http://127.0.0.1/?renderer=webgl')
  await p.click('#start')
  await p.click('#join0')
  await p.click('#deploy')
  await p.waitForSelector('#hud:visible')
  await p.evaluate(async()=>{
    await swatReady()
    const m=testMatch()
    m.tick=()=>{}
    m.online=true;m.netReady=true
    peerSet.set(m,{swat:true,portrait:"",reconnecting:false,loss:0})
    const a=m.player,b=m.actors[1]
    for(let x=-8;x<=8;x++)for(let z=6;z<14;z++){
      if(![0,1,2,3].every(i=>m.field.free(x,z-i,0,.8)))continue
      a.x=a.lastX=b.x=b.lastX=x;a.z=a.lastZ=z;b.z=b.lastZ=z-3
      a.pitch=-.19;a.yaw=0;b.yaw=Math.PI;m.elapsed=1
      return
    }
    throw Error('No lane')
  })
  for(const i of [0,1,2,3]){
    await p.evaluate(i=>{
      let m=testMatch(),a=m.actors[1]
      a.eye=i===2?1.02:1.61;a.flash=i===1?1:0;a.yaw=Math.PI+i*.82
      if(i===3){a.hp=0;a.dead=1}
      redraw()
      let gl=document.querySelector('#world').getContext('webgl2')
      if(gl.isContextLost()||gl.getError())throw Error('GPU error')
    },i)
    await p.waitForTimeout(480)
    await p.screenshot({path:'/tmp/remote14-'+i+'.jpg'})
  }
  assert.deepEqual(errors,[])
}finally{await b.close()}
