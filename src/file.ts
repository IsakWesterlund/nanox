import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, extname, relative, resolve } from 'node:path'

export type DocumentKind = 'markdown' | 'diff' | 'code' | 'text'

/** Maximum file size nanox will load into memory (10 MB). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024

/** Disable syntax highlighting above this size or line length to prevent stalls on minified bundles. */
export const MAX_HIGHLIGHT_BYTES = 512 * 1024
export const MAX_HIGHLIGHT_LINE_LENGTH = 4000

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.icns', '.bmp', '.tiff', '.avif',
  '.mp4', '.mov', '.mkv', '.webm', '.avi', '.mp3', '.wav', '.flac', '.ogg', '.m4a',
  '.pdf', '.zip', '.tar', '.gz', '.bz2', '.xz', '.7z', '.rar', '.dmg', '.pkg',
  '.wasm', '.node', '.dylib', '.so', '.dll', '.exe', '.o', '.a', '.pyc', '.class',
  '.ttf', '.otf', '.woff', '.woff2', '.sqlite', '.db',
])

export interface LoadedDocument {
  /** Absolute path on disk, or null for an untitled buffer. */
  filePath: string | null
  /** Friendly display name for header bar. */
  displayName: string
  /** Relative or shortened path for subtitle. */
  displayPath: string
  /** Current text content. */
  content: string
  /** Whether the file already existed on disk when opened. */
  isNewFile: boolean
  /** Detected or overridden GPUIX syntax language identifier. */
  language: string
  /** Human-readable language label. */
  languageLabel: string
  /** High-level rendering kind. */
  kind: DocumentKind
  /** True when file is too large or has ultra-long minified lines; syntax highlighting is skipped. */
  isMinifiedOrHuge?: boolean
}

const EXTENSION_MAP: Record<string, { lang: string; label: string; kind: DocumentKind }> = {
  '.md': { lang: 'markdown', label: 'Markdown', kind: 'markdown' },
  '.markdown': { lang: 'markdown', label: 'Markdown', kind: 'markdown' },
  '.mdx': { lang: 'markdown', label: 'MDX', kind: 'markdown' },
  '.diff': { lang: 'diff', label: 'Diff', kind: 'diff' },
  '.patch': { lang: 'diff', label: 'Patch', kind: 'diff' },
  '.ts': { lang: 'typescript', label: 'TypeScript', kind: 'code' },
  '.mts': { lang: 'typescript', label: 'TypeScript', kind: 'code' },
  '.cts': { lang: 'typescript', label: 'TypeScript', kind: 'code' },
  '.tsx': { lang: 'tsx', label: 'TSX', kind: 'code' },
  '.js': { lang: 'javascript', label: 'JavaScript', kind: 'code' },
  '.mjs': { lang: 'javascript', label: 'JavaScript', kind: 'code' },
  '.cjs': { lang: 'javascript', label: 'JavaScript', kind: 'code' },
  '.jsx': { lang: 'jsx', label: 'JSX', kind: 'code' },
  '.rs': { lang: 'rust', label: 'Rust', kind: 'code' },
  '.py': { lang: 'python', label: 'Python', kind: 'code' },
  '.pyi': { lang: 'python', label: 'Python', kind: 'code' },
  '.go': { lang: 'go', label: 'Go', kind: 'code' },
  '.json': { lang: 'json', label: 'JSON', kind: 'code' },
  '.jsonc': { lang: 'json', label: 'JSONC', kind: 'code' },
  '.sh': { lang: 'bash', label: 'Shell', kind: 'code' },
  '.bash': { lang: 'bash', label: 'Bash', kind: 'code' },
  '.zsh': { lang: 'bash', label: 'Zsh', kind: 'code' },
  '.toml': { lang: 'toml', label: 'TOML', kind: 'code' },
  '.yaml': { lang: 'yaml', label: 'YAML', kind: 'code' },
  '.yml': { lang: 'yaml', label: 'YAML', kind: 'code' },
  '.html': { lang: 'html', label: 'HTML', kind: 'code' },
  '.htm': { lang: 'html', label: 'HTML', kind: 'code' },
  '.xml': { lang: 'html', label: 'XML', kind: 'code' },
  '.svg': { lang: 'html', label: 'SVG', kind: 'code' },
  '.css': { lang: 'css', label: 'CSS', kind: 'code' },
  '.scss': { lang: 'css', label: 'SCSS', kind: 'code' },
  '.c': { lang: 'c', label: 'C', kind: 'code' },
  '.h': { lang: 'c', label: 'C Header', kind: 'code' },
  '.cpp': { lang: 'c', label: 'C++', kind: 'code' },
  '.hpp': { lang: 'c', label: 'C++ Header', kind: 'code' },
  '.txt': { lang: 'text', label: 'Plain Text', kind: 'text' },
  '.log': { lang: 'text', label: 'Log', kind: 'text' },
  '.env': { lang: 'bash', label: 'Env', kind: 'code' },
}

const BASENAME_MAP: Record<string, { lang: string; label: string; kind: DocumentKind }> = {
  makefile: { lang: 'bash', label: 'Makefile', kind: 'code' },
  dockerfile: { lang: 'bash', label: 'Dockerfile', kind: 'code' },
  '.bashrc': { lang: 'bash', label: 'Bash', kind: 'code' },
  '.zshrc': { lang: 'bash', label: 'Zsh', kind: 'code' },
  '.profile': { lang: 'bash', label: 'Shell', kind: 'code' },
  '.gitignore': { lang: 'bash', label: 'Gitignore', kind: 'code' },
  '.env': { lang: 'bash', label: 'Env', kind: 'code' },
  'cargo.lock': { lang: 'toml', label: 'TOML', kind: 'code' },
}

const LANGUAGE_ALIASES: Record<string, { lang: string; label: string; kind: DocumentKind }> = {
  md: { lang: 'markdown', label: 'Markdown', kind: 'markdown' },
  markdown: { lang: 'markdown', label: 'Markdown', kind: 'markdown' },
  diff: { lang: 'diff', label: 'Diff', kind: 'diff' },
  patch: { lang: 'diff', label: 'Patch', kind: 'diff' },
  ts: { lang: 'typescript', label: 'TypeScript', kind: 'code' },
  typescript: { lang: 'typescript', label: 'TypeScript', kind: 'code' },
  tsx: { lang: 'tsx', label: 'TSX', kind: 'code' },
  js: { lang: 'javascript', label: 'JavaScript', kind: 'code' },
  javascript: { lang: 'javascript', label: 'JavaScript', kind: 'code' },
  jsx: { lang: 'jsx', label: 'JSX', kind: 'code' },
  rs: { lang: 'rust', label: 'Rust', kind: 'code' },
  rust: { lang: 'rust', label: 'Rust', kind: 'code' },
  py: { lang: 'python', label: 'Python', kind: 'code' },
  python: { lang: 'python', label: 'Python', kind: 'code' },
  go: { lang: 'go', label: 'Go', kind: 'code' },
  json: { lang: 'json', label: 'JSON', kind: 'code' },
  sh: { lang: 'bash', label: 'Shell', kind: 'code' },
  bash: { lang: 'bash', label: 'Bash', kind: 'code' },
  zsh: { lang: 'bash', label: 'Zsh', kind: 'code' },
  toml: { lang: 'toml', label: 'TOML', kind: 'code' },
  yaml: { lang: 'yaml', label: 'YAML', kind: 'code' },
  yml: { lang: 'yaml', label: 'YAML', kind: 'code' },
  html: { lang: 'html', label: 'HTML', kind: 'code' },
  css: { lang: 'css', label: 'CSS', kind: 'code' },
  c: { lang: 'c', label: 'C', kind: 'code' },
  text: { lang: 'text', label: 'Plain Text', kind: 'text' },
  txt: { lang: 'text', label: 'Plain Text', kind: 'text' },
}

export function isBinaryExtension(filePath: string): boolean {
  return BINARY_EXTENSIONS.has(extname(filePath).toLowerCase())
}

/** Sniff the first 8 KB of a file for NUL bytes or excessive control characters. */
export function isBinaryFile(absPath: string): boolean {
  const sample = Buffer.alloc(8192)
  const fd = openSync(absPath, 'r')
  let bytesRead = 0
  try {
    bytesRead = readSync(fd, sample, 0, sample.length, 0)
  } finally {
    closeSync(fd)
  }
  if (bytesRead === 0) return false
  let suspicious = 0
  for (let i = 0; i < bytesRead; i++) {
    const b = sample[i]!
    if (b === 0) return true
    if (b < 7 || (b > 14 && b < 32 && b !== 27)) {
      suspicious++
    }
  }
  return suspicious / bytesRead > 0.3
}

/** Detect minified bundles or huge files that would stall syntax highlighting. */
export function isMinifiedOrHugeContent(content: string): boolean {
  if (content.length > MAX_HIGHLIGHT_BYTES) return true
  let lineLen = 0
  for (let i = 0; i < content.length; i++) {
    if (content.charCodeAt(i) === 10) {
      lineLen = 0
    } else if (++lineLen > MAX_HIGHLIGHT_LINE_LENGTH) {
      return true
    }
  }
  return false
}

export function looksLikeUnifiedDiff(content: string): boolean {
  if (!content) return false
  return (
    /^diff --git /m.test(content) ||
    /^--- .+\n\+\+\+ .+\n@@ /m.test(content)
  )
}

export function detectLanguage(
  filePath: string | null,
  content: string,
  overrideLang?: string | null,
): { lang: string; label: string; kind: DocumentKind } {
  if (overrideLang) {
    const key = overrideLang.trim().toLowerCase()
    const mapped = LANGUAGE_ALIASES[key]
    if (mapped) return mapped
    return { lang: key, label: key.toUpperCase(), kind: 'code' }
  }

  if (filePath) {
    const base = basename(filePath).toLowerCase()
    if (BASENAME_MAP[base]) {
      return BASENAME_MAP[base]!
    }
    const ext = extname(filePath).toLowerCase()
    if (EXTENSION_MAP[ext]) {
      return EXTENSION_MAP[ext]!
    }
  }

  // Fallback heuristics from content
  if (looksLikeUnifiedDiff(content)) {
    return { lang: 'diff', label: 'Diff', kind: 'diff' }
  }
  const trimmed = content.trimStart()
  if (trimmed.startsWith('#!/') && /(bash|sh|zsh)/.test(trimmed.slice(0, 64))) {
    return { lang: 'bash', label: 'Shell', kind: 'code' }
  }
  if (trimmed.startsWith('#!/') && /python/.test(trimmed.slice(0, 64))) {
    return { lang: 'python', label: 'Python', kind: 'code' }
  }

  return { lang: 'text', label: 'Plain Text', kind: 'text' }
}

export function formatDisplayPath(absPath: string | null, cwd: string = process.cwd()): string {
  if (!absPath) return 'Untitled buffer'
  const rel = relative(cwd, absPath)
  if (rel && !rel.startsWith('..') && !rel.startsWith('/')) {
    return rel
  }
  const home = process.env.HOME
  if (home && absPath.startsWith(home)) {
    return '~' + absPath.slice(home.length)
  }
  return absPath
}

export function loadDocument(
  inputPath: string | null,
  overrideLang?: string | null,
  cwd: string = process.cwd(),
): LoadedDocument {
  if (!inputPath) {
    const detected = detectLanguage(null, '', overrideLang)
    return {
      filePath: null,
      displayName: 'Untitled',
      displayPath: 'New Buffer',
      content: '',
      isNewFile: true,
      language: detected.lang,
      languageLabel: detected.label,
      kind: detected.kind,
    }
  }

  const absPath = resolve(cwd, inputPath)
  let content = ''
  let isNewFile = true

  if (existsSync(absPath)) {
    const stat = statSync(absPath)
    if (stat.isDirectory()) {
      throw new Error(`"${inputPath}" is a directory, not a file.`)
    }
    if (stat.size > MAX_FILE_BYTES) {
      throw new Error(
        `"${basename(absPath)}" is ${formatBytes(stat.size)} (exceeds ${formatBytes(MAX_FILE_BYTES)} limit).`,
      )
    }
    if (isBinaryExtension(absPath) || isBinaryFile(absPath)) {
      throw new Error(`"${basename(absPath)}" appears to be a binary file.`)
    }
    content = readFileSync(absPath, 'utf8')
    isNewFile = false
  }

  const detected = detectLanguage(absPath, content, overrideLang)
  const isMinifiedOrHuge = isMinifiedOrHugeContent(content)
  return {
    filePath: absPath,
    displayName: basename(absPath),
    displayPath: formatDisplayPath(absPath, cwd),
    content,
    isNewFile,
    language: isMinifiedOrHuge ? 'text' : detected.lang,
    languageLabel: isMinifiedOrHuge ? `${detected.label} (Plain)` : detected.label,
    kind: detected.kind,
    isMinifiedOrHuge,
  }
}

export function createDocumentFromText(
  content: string,
  displayName = 'stdin',
  overrideLang?: string | null,
): LoadedDocument {
  const detected = detectLanguage(null, content, overrideLang)
  const isMinifiedOrHuge = isMinifiedOrHugeContent(content)
  return {
    filePath: null,
    displayName,
    displayPath: 'Piped input',
    content,
    isNewFile: true,
    language: isMinifiedOrHuge ? 'text' : detected.lang,
    languageLabel: isMinifiedOrHuge ? `${detected.label} (Plain)` : detected.label,
    kind: detected.kind,
    isMinifiedOrHuge,
  }
}

export function saveDocument(
  targetPath: string,
  content: string,
  cwd: string = process.cwd(),
): { absPath: string; lines: number; bytes: number } {
  const absPath = resolve(cwd, targetPath)
  const dir = dirname(absPath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  writeFileSync(absPath, content, 'utf8')
  return {
    absPath,
    lines: countLines(content),
    bytes: Buffer.byteLength(content, 'utf8'),
  }
}

export function countLines(text: string): number {
  if (text.length === 0) return 1
  let lines = 1
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) lines++
  }
  return lines
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function getLineNumberString(totalLines: number): string {
  const lines: string[] = []
  for (let i = 1; i <= totalLines; i++) {
    lines.push(String(i))
  }
  return lines.join('\n')
}

export interface MarkdownHeading {
  text: string
  depth: number
  /** 1-based line number in the markdown source. */
  line: number
}

/** Extract ATX headings outside fenced code blocks for the right-edge SectionRail. */
export function extractMarkdownHeadings(source: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  const lines = source.split('\n')
  let inFence = false
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!
    const trimmed = raw.trimStart()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed)
    if (match) {
      headings.push({
        depth: match[1]!.length,
        text: match[2]!.replace(/[*_`~]/g, ''),
        line: i + 1,
      })
    }
  }
  return headings
}

/** Word count for Markdown prose (strips markdown punctuation & link targets, matching Object Studio). */
export function countMarkdownWords(content: string): number {
  return (
    content
      .replace(/^[ \t]{0,3}(?:#{1,6}|[-*+]|\d+[.)]|>)[ \t]+/gm, '')
      .replace(/`+/g, '')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .match(/\S+/g)?.length ?? 0
  )
}
