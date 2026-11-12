#!/usr/bin/env node
/**
 * Publish the plugin bundle so a stock JBrowse can load it by URL, as the arg
 * plugin's betabuild does: `<hash>/` is immutable and is what a demo config
 * names, while the unversioned copy has a short cache life for trying the
 * latest build.
 *
 * The bundle is an ES module split into chunks the entry imports by relative,
 * content-hashed names, so the whole of dist/ goes up under each prefix and the
 * entry's digest names the build.
 *
 * It reads back what the CDN serves rather than trusting the upload, since the
 * failure being avoided is a config naming a URL that 404s, serves yesterday's
 * bundle, or serves it with a type a browser refuses to run as a module.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BUCKET = 's3://jbrowse.org/demos/panagram'
const PUBLIC = 'https://jbrowse.org/demos/panagram'
const DISTRIBUTION = 'E13LGELJOT4GQO'
const ENTRY = 'jbrowse-plugin-panagram.esm.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dryRun = process.argv.includes('--dry-run')

function run(command, args) {
  console.log(`$ ${command} ${args.join(' ')}`)
  execFileSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, AWS_PAGER: '' },
  })
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

run('pnpm', ['run', 'typecheck'])
run('pnpm', ['run', 'test'])
run('pnpm', ['run', 'build'])
run('pnpm', ['run', 'check-host-floor'])

const entry = readFileSync(join(root, 'dist', ENTRY))
const digest = sha256(entry)
const shortDigest = digest.slice(0, 12)

if (dryRun) {
  console.log(`\nwould publish dist/ (entry ${entry.length} bytes)`)
  console.log(`  ${PUBLIC}/${shortDigest}/${ENTRY}`)
  console.log(`  ${PUBLIC}/${ENTRY}`)
  process.exit(0)
}

const exclude = ['--exclude', '*.map']
run('aws', [
  's3',
  'sync',
  'dist',
  `${BUCKET}/${shortDigest}/`,
  ...exclude,
  '--content-type',
  'text/javascript',
  '--cache-control',
  'public, max-age=31536000, immutable',
])
run('aws', [
  's3',
  'sync',
  'dist',
  `${BUCKET}/`,
  ...exclude,
  '--content-type',
  'text/javascript',
  '--cache-control',
  'public, max-age=60',
])
run('aws', [
  'cloudfront',
  'create-invalidation',
  '--distribution-id',
  DISTRIBUTION,
  '--paths',
  `/demos/panagram/${ENTRY}`,
])

for (const url of [`${PUBLIC}/${shortDigest}/${ENTRY}`, `${PUBLIC}/${ENTRY}`]) {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`)
  }
  const type = response.headers.get('content-type') ?? ''
  if (!type.includes('javascript')) {
    throw new Error(`${url} serves content-type "${type}"`)
  }
  const served = sha256(Buffer.from(await response.arrayBuffer()))
  if (served !== digest) {
    throw new Error(
      `${url} serves ${served.slice(0, 12)}, expected ${shortDigest}`,
    )
  }
  console.log(`verified ${url}`)
}

console.log(`
Pinned:      ${PUBLIC}/${shortDigest}/${ENTRY}
Unversioned: ${PUBLIC}/${ENTRY}`)
