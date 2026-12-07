import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const DIST = join(ROOT, 'dist')
const OUTFILE = join(DIST, 'cli.mjs')

async function main() {
  mkdirSync(DIST, { recursive: true })

  const result = await Bun.build({
    entrypoints: [join(ROOT, 'src', 'cli.tsx')],
    outdir: DIST,
    naming: 'cli.mjs',
    target: 'bun',
    format: 'esm',
    minify: true,
    external: [
      '@gpuix/react',
      '@gpuix/native',
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
    ],
  })

  if (!result.success) {
    for (const log of result.logs) {
      console.error(log)
    }
    process.exit(1)
  }

  let code = readFileSync(OUTFILE, 'utf8')
  if (!code.startsWith('#!/usr/bin/env bun')) {
    // Strip any non-top shebang Bun emitted and place cleanly on line 1
    code = '#!/usr/bin/env bun\n' + code.replace(/^#!.*\n/, '')
    writeFileSync(OUTFILE, code, 'utf8')
  }
  chmodSync(OUTFILE, 0o755)
  console.log(`Built bunx CLI bundle: ${OUTFILE} (${(Buffer.byteLength(code) / 1024).toFixed(1)} KB)`)
}

await main()
