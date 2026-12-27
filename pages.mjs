import fs from 'node:fs'
import { build } from 'esbuild'
const digest = process.env.AZ_SETUP_HASH || 'disabled'
if (digest !== 'disabled' && !/^[a-f0-9]{64}$/.test(digest)) throw Error('Bad setup hash')
fs.rmSync('pages/assets',{force:true,recursive:true});fs.mkdirSync('pages', { recursive: true })
for (const file of ['index.html', 'assets', 'NOTICE.txt', 'version.json'])
  fs.cpSync('dist/' + file, 'pages/' + file, { recursive: true })
const result = await build({
  entryPoints: ['cloud/worker.mjs'],
  bundle: true,
  format: 'esm',
  write: false,
  loader: { '.sql': 'text' },
})
fs.writeFileSync('pages/_worker.js', result.outputFiles[0].text.replace('BOOTSTRAP_DIGEST', digest))
fs.writeFileSync('pages/_routes.json', JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }))
