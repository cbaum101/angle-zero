import { execFileSync } from 'node:child_process'
import {
  readFileSync,
  writeFileSync,
  cpSync,
  mkdtempSync,
  existsSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
if (existsSync('assets/nova-data.ts') || !existsSync('wrangler.jsonc'))
  throw Error('Use only the public export')
const mode = process.argv[2] || 'github'
if (!['cloud', 'github', 'both'].includes(mode))
  throw Error('Use cloud, github or both')
const run = (cmd, args, cwd = '.', capture = false) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    shell: process.platform === 'win32' && cmd === 'npm',
  })
const wr = (args, capture = false) =>
  run(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', ...args],
    '.',
    capture,
  )
run('npm', ['ci'])
run('npm', ['test'])
run('npm', ['run', 'build'])
if (mode !== 'cloud') {
  try {
    run('gh', ['auth', 'status', '--hostname', 'github.com'])
  } catch {
    run('gh', [
      'auth',
      'login',
      '--hostname',
      'github.com',
      '--web',
      '--git-protocol',
      'https',
    ])
  }
  const dir = mkdtempSync(join(tmpdir(), 'az-public-'))
  const git = (...args) =>
    run(
      'git',
      [
        '-c',
        'credential.https://github.com.helper=',
        '-c',
        'credential.https://github.com.helper=!gh auth git-credential',
        ...args,
      ],
      dir,
    )
  git(
    'clone',
    '--branch',
    'main',
    '--single-branch',
    'https://github.com/cbaum101/angle-zero.git',
    '.',
  )
  const head = run('git', ['rev-parse', 'HEAD'], dir, true).trim()
  if (head !== '4049edf486b9448df281f6c52629700e35b87bc1')
    throw Error(
      'Remote changed. Merge manually to preserve new work. Use node publish.mjs cloud for Cloudflare only.',
    )
  const paths = [
    'docs',
    'online',
    '.gitattributes',
    'src',
    'assets',
    'cloud',
    'tests',
    'index.html',
    'pack.mjs',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'README.md',
    'ARM_CREDITS.txt',
    'wrangler.jsonc',
    '.gitignore',
    'publish.mjs',
  ]
  for (const f of paths) cpSync(f, join(dir, f), { recursive: true })
  cpSync('dist/AngleZero.html', join(dir, 'AngleZero.html'))
  git('add', '--', ...paths, 'AngleZero.html')
  git(
    '-c',
    'user.name=ANGLE ZERO',
    '-c',
    'user.email=102997324+cbaum101@users.noreply.github.com',
    'commit',
    '-m',
    'Release ANGLE ZERO 0.9 public alpha and Cloudflare profiles',
  )
  git('push', 'origin', 'HEAD:main')
}
if (mode !== 'github') {
  wr(['login'])
  const list = () =>
    JSON.parse(wr(['d1', 'list', '--json'], true)).find(
      (db) => db.name === 'angle-zero',
    )
  let db = list()
  const cfg = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
  if (db && db.uuid !== cfg.d1_databases[0].database_id)
    throw Error(
      'Verify existing angle-zero database and set its UUID in wrangler.jsonc before continuing.',
    )
  if (!db) {
    wr(['d1', 'create', 'angle-zero', '--no-update-config'])
    db = list()
  }
  if (!db?.uuid) throw Error('Check the database in Cloudflare')
  cfg.d1_databases[0].database_id = db.uuid
  writeFileSync('wrangler.jsonc', JSON.stringify(cfg, null, 2))
  wr([
    'd1',
    'execute',
    'angle-zero',
    '--remote',
    '--file',
    'cloud/schema.sql',
    '--yes',
  ])
  wr(['deploy'])
}
