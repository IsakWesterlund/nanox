import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  countLines,
  countMarkdownWords,
  detectLanguage,
  extractMarkdownHeadings,
  formatBytes,
  isMinifiedOrHugeContent,
  loadDocument,
  looksLikeUnifiedDiff,
  saveDocument,
} from '../src/file.ts'

describe('file utilities', () => {
  test('detects language and kind from extensions and basenames', () => {
    expect(detectLanguage('README.md', '')).toEqual({
      lang: 'markdown',
      label: 'Markdown',
      kind: 'markdown',
    })
    expect(detectLanguage('src/server.tsx', '')).toEqual({
      lang: 'tsx',
      label: 'TSX',
      kind: 'code',
    })
    expect(detectLanguage('lib.rs', '')).toEqual({
      lang: 'rust',
      label: 'Rust',
      kind: 'code',
    })
    expect(detectLanguage('Makefile', '')).toEqual({
      lang: 'bash',
      label: 'Makefile',
      kind: 'code',
    })
    expect(detectLanguage('changes.patch', '')).toEqual({
      lang: 'diff',
      label: 'Patch',
      kind: 'diff',
    })
  })

  test('detects unified diff and shebangs from content', () => {
    const patch = 'diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-a\n+b\n'
    expect(looksLikeUnifiedDiff(patch)).toBe(true)
    expect(detectLanguage(null, patch).kind).toBe('diff')
    expect(detectLanguage('script', '#!/usr/bin/env python3\nprint(1)\n').lang).toBe('python')
  })

  test('loads, saves, and counts lines properly', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nanox-test-'))
    try {
      const target = join(dir, 'nested', 'hello.ts')
      const newDoc = loadDocument(target, null, dir)
      expect(newDoc.isNewFile).toBe(true)
      expect(newDoc.kind).toBe('code')
      expect(newDoc.language).toBe('typescript')

      const saved = saveDocument(target, 'const x = 1\nconst y = 2\n', dir)
      expect(saved.lines).toBe(3)
      expect(readFileSync(target, 'utf8')).toBe('const x = 1\nconst y = 2\n')

      const loaded = loadDocument(target, null, dir)
      expect(loaded.isNewFile).toBe(false)
      expect(loaded.content).toBe('const x = 1\nconst y = 2\n')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('formats byte sizes and counts lines', () => {
    expect(countLines('')).toBe(1)
    expect(countLines('a\nb\nc')).toBe(3)
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
  })

  test('extracts markdown headings (ignoring fences) and counts prose words', () => {
    const md = `# Title\n\nHello **world** from [nanox](https://gpuix.dev).\n\n## Section One\n\n\`\`\`bash\n# Not a heading\n\`\`\`\n\n### Subsection\n`
    expect(extractMarkdownHeadings(md)).toEqual([
      { depth: 1, text: 'Title', line: 1 },
      { depth: 2, text: 'Section One', line: 5 },
      { depth: 3, text: 'Subsection', line: 11 },
    ])
    expect(countMarkdownWords('# Title\n\nHello **world** from [nanox](https://gpuix.dev).')).toBe(5)
  })

  test('rejects binary files and flags minified single-line files as plain', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nanox-guards-'))
    try {
      const binPath = join(dir, 'blob.dat')
      writeFileSync(binPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x01]))
      expect(() => loadDocument(binPath, null, dir)).toThrow('binary file')

      const minPath = join(dir, 'bundle.min.js')
      writeFileSync(minPath, 'const a=1;'.repeat(600), 'utf8')
      const doc = loadDocument(minPath, null, dir)
      expect(doc.isMinifiedOrHuge).toBe(true)
      expect(doc.language).toBe('text')
      expect(isMinifiedOrHugeContent('short line\nanother\n')).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
