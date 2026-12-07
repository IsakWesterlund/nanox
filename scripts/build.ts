import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const DIST = join(ROOT, 'dist')
const NODE_MODULES_GPUIX = join(ROOT, 'node_modules', '@gpuix')

function findNativeAddon(): {
  pkgName: string
  addonPath: string
  fileName: string
  size: number
} {
  const dirs = readdirSync(NODE_MODULES_GPUIX).filter((d) => d.startsWith('native-'))
  const platformTag = `${process.platform}-${process.arch}`

  // Prefer exact host platform+arch match (e.g. native-darwin-arm64, native-linux-x64-gnu)
  const ordered = [
    ...dirs.filter((d) => d.includes(platformTag)),
    ...dirs.filter((d) => d.includes(`${process.platform}-universal`)),
    ...dirs.filter((d) => !d.includes(platformTag) && !d.includes(`${process.platform}-universal`)),
  ]

  for (const dir of ordered) {
    const fullDir = join(NODE_MODULES_GPUIX, dir)
    const files = readdirSync(fullDir).filter((f) => f.endsWith('.node'))
    if (files.length > 0) {
      const fileName = files[0]!
      const addonPath = join(fullDir, fileName)
      return {
        pkgName: `@gpuix/${dir}`,
        addonPath,
        fileName,
        size: statSync(addonPath).size,
      }
    }
  }
  throw new Error(
    `Could not locate @gpuix/native-* .node binary for ${platformTag} in node_modules`,
  )
}

async function main() {
  mkdirSync(DIST, { recursive: true })
  const addon = findNativeAddon()
  const pkgJson = JSON.parse(await Bun.file(join(ROOT, 'package.json')).text()) as {
    dependencies?: Record<string, string>
  }
  const nativeVersion = pkgJson.dependencies?.['@gpuix/native'] ?? '0.11.0'

  const entryPath = join(DIST, '.nanox-entry.tsx')
  const entrySource = `import addonAsset from ${JSON.stringify(addon.addonPath)} with { type: 'file' }
import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

function getCacheDir(): string {
  const home = homedir()
  if (process.platform === 'darwin' && home) {
    return join(home, 'Library', 'Caches', 'nanox')
  }
  if (process.env.XDG_CACHE_HOME) {
    return join(process.env.XDG_CACHE_HOME, 'nanox')
  }
  if (home) {
    return join(home, '.cache', 'nanox')
  }
  const uid = typeof process.getuid === 'function' ? String(process.getuid()) : 'user'
  return join(tmpdir(), 'nanox-' + uid)
}

if (!process.env.NAPI_RS_NATIVE_LIBRARY_PATH) {
  const expectedSize = ${addon.size}
  const cacheDir = getCacheDir()
  const target = join(cacheDir, ${JSON.stringify(`gpuix-${nativeVersion}-${addon.fileName}`)})
  let needsExtract = true
  try {
    if (existsSync(target) && statSync(target).size === expectedSize) {
      needsExtract = false
    }
  } catch {
    needsExtract = true
  }
  if (needsExtract) {
    mkdirSync(cacheDir, { recursive: true })
    const bytes = await Bun.file(addonAsset).bytes()
    const tmp = target + '.' + process.pid + '.' + Date.now() + '.tmp'
    try {
      writeFileSync(tmp, bytes)
      renameSync(tmp, target)
    } catch (err) {
      rmSync(tmp, { force: true })
      if (!existsSync(target) || statSync(target).size !== expectedSize) {
        throw err
      }
    }
  }
  process.env.NAPI_RS_NATIVE_LIBRARY_PATH = target
}

const { runCli } = await import(${JSON.stringify(join(ROOT, 'src', 'cli.tsx'))})
await runCli(process.argv.slice(2))
`

  writeFileSync(entryPath, entrySource, 'utf8')

  try {
    const result = await Bun.build({
      entrypoints: [entryPath],
      compile: {
        outfile: join(DIST, 'nanox'),
      },
      minify: true,
    })

    if (!result.success) {
      for (const log of result.logs) {
        console.error(log)
      }
      process.exit(1)
    }

    console.log(`Built standalone binary: ${join(DIST, 'nanox')} (embedded ${addon.pkgName})`)
  } finally {
    rmSync(entryPath, { force: true })
  }
}

await main()
