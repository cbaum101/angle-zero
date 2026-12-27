import fs from 'node:fs'
import { build } from 'esbuild'
import pkg from './package.json' with { type: 'json' }
const output = 'dist/AngleZero.html'
const b = await build({
  entryPoints: ['src/main.ts'],
  outfile: 'inline.js',
  write: false,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.webp': 'dataurl', '.mp3': 'dataurl' },
})
const get = (ext) => b.outputFiles.find((f) => f.path.endsWith(ext)).text
const legal =
  fs.readFileSync('ARM_CREDITS.txt', 'utf8') +
  ['three', '@fontsource/barlow', '@fontsource/barlow-condensed']
    .map((p) => fs.readFileSync('node_modules/' + p + '/LICENSE', 'utf8'))
    .join('\n')
const shell = fs.readFileSync('index.html', 'utf8').replace(
  '<body style="margin:0;background:#0b1017;color:white">',
  (match) =>
    match +
    `
<div id="azBoot" style="position:fixed;inset:0;z-index:99999;background:radial-gradient(ellipse at 65% 20%,#21384a,#08111b 80%);color:#f6f7fa;padding:12vh 10vw;overflow:auto;font:17px/1.5 Arial,sans-serif">
<div style="color:#fe8039;font-weight:bold;letter-spacing:4px">FIELDWORK &nbsp; / &nbsp; ${pkg.version}</div>
<h1 style="font:bold italic 8vw/1 Arial;margin:.35em 0;letter-spacing:-.06em">ANGLE ZERO</h1>
<p id="azMessage">Open this file in Chrome or Edge with JavaScript enabled. If downloaded as a ZIP, extract all files first.</p>
</div>
<script>
(function(){
 const msg=document.getElementById('azMessage');
 msg.textContent='Loading local game files…';
 let failed=false;
 window.addEventListener('error',function(e){
 if(!msg.isConnected||failed)return;
 if(e.target.tagName==='SCRIPT'||e.target.tagName==='LINK'){
   failed=true; msg.textContent='A game file could not load. Extract the whole ZIP, keep the game folder beside PLAY.html and open PLAY.html in Chrome or Edge.';
 }else if(e.message){
   failed=true; msg.textContent='Startup stopped. '+e.message;
 }
 },true);
 setTimeout(function(){if(!failed&&msg.isConnected)msg.textContent='Still preparing the arena. If this persists, check that browser graphics acceleration and WebGL 2 are enabled.'},30000)
})();
</script>`,
)
const page = shell
  .replace('</head>', () => '<style>' + get('.css') + '</style></head>')
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => '<script>' + get('.js').replace(/<\/script/gi, '<\\/script') + '</script>',
  )
fs.writeFileSync(output, page + '\n<!--' + legal + '-->')
fs.writeFileSync('dist/NOTICE.txt', legal)
fs.writeFileSync('dist/version.json', JSON.stringify({ version: pkg.version }))
// Use plain relative scripts for file://, where module requests can fail origin checks.
const folder = 'dist/offline/'
fs.mkdirSync(folder + 'game', { recursive: true })
fs.writeFileSync(folder + 'game/fieldwork.js', get('.js'))
fs.writeFileSync(folder + 'game/fieldwork.css', get('.css'))
fs.writeFileSync(folder + 'game/NOTICE.txt', legal)
fs.writeFileSync(
  folder + 'PLAY.html',
  shell
    .replace('</head>', '<link rel="stylesheet" href="game/fieldwork.css"></head>')
    .replace(
      '<script type="module" src="/src/main.ts"></script>',
      `<script>document.getElementById('azMessage').textContent="Preparing graphics and the first arena…"</script><script src="game/fieldwork.js"></script>`,
    ),
)
fs.writeFileSync(
  folder + 'START HERE.txt',
  'ANGLE ZERO ' + pkg.version + '  /  Guest build\r\n\r\n1. Right-click the ZIP and choose Extract All.\r\n2. Open the extracted folder and open PLAY.html in Chrome or Edge.\r\n3. Keep the game folder beside PLAY.html. No server or installer is needed.\r\n\r\nThe game uses WebGL 2. If startup fails, check hardware acceleration. Local saves can be separate for different file paths. Keep the old file and browser data.\r\n',
)

// Keep the public download and static client in sync with the tested build.
fs.copyFileSync(output, 'AngleZero.html')
fs.mkdirSync('online', { recursive:true })
for(const file of ['index.html','version.json','NOTICE.txt','assets'])
  fs.cpSync('dist/'+file, 'online/'+file, { recursive:true })
