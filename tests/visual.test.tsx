import React from 'react'
import { describe, expect, test } from 'bun:test'
import { createTestRoot, hasNativeTestRenderer } from '@gpuix/react/testing'
import { connectTest } from '@gpuix/react/automation'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NanoxApp } from '../src/App.tsx'
import { loadDocument } from '../src/file.ts'

const SCREENSHOT_DIR = process.env.NANOX_SCREENSHOT_DIR ?? ''

const SAMPLE_TS = `import { render } from '@gpuix/react'

export interface TerminalConfig {
  protocol: 'kitty' | 'ghostty'
  fps: number
  sharedMemory: boolean
}

/**
 * Launch a GPU-rendered code viewer directly inside the terminal.
 */
export function startViewer(file: string, config: TerminalConfig): string {
  const transport = config.sharedMemory ? 'posix-shm' : 'inline-zlib'
  console.log(\`Opening \${file} over \${transport} at \${config.fps}fps\`)
  return \`\${config.protocol}:\${transport}\`
}
`

const SAMPLE_MD = `# nanox — GPU-Accelerated Terminal Editor

**nanox** brings Zed's *GPUI* rendering directly into **Ghostty** and **Kitty** terminals via the Kitty Graphics Protocol.

## Highlights

- **Syntax highlighting** in Rust with crisp line numbers
- **GitHub-Flavored Markdown** with headings, tables, and fenced code blocks
- **Classic \`nano\` shortcuts** — \`^O\` Write Out, \`^W\` Where Is, \`^E\` Edit, \`^P\` Split, \`^X\` Exit

| Shortcut | Action | Mode |
| --- | --- | --- |
| \`^O\` / \`Cmd+S\` | Write Out (Save) | All |
| \`^W\` / \`Cmd+F\` | Where Is (Search) | All |
| \`^E\` | Toggle Edit / View | All |
| \`^P\` | Split Live Preview | Code & Markdown |

> Drag across headings, paragraphs, and code blocks, then press **Cmd+C** to copy via OSC 52.

## Example

\`\`\`typescript
export function greet(terminal: string): string {
  return \`Hello from \${terminal} via GPUIX!\`
}
\`\`\`
`

const SAMPLE_DIFF = [
  'diff --git a/src/viewer.ts b/src/viewer.ts',
  '--- a/src/viewer.ts',
  '+++ b/src/viewer.ts',
  '@@ -1,6 +1,7 @@',
  " import { render } from '@gpuix/react'",
  ' ',
  '-export function launch(file: string) {',
  '-  return render(file, { terminal: false })',
  '+export function launch(file: string, terminal = true) {',
  '+  return render(file, { terminal })',
  ' }',
].join('\n')

function maybeShot(name: string): string | null {
  if (!SCREENSHOT_DIR) return null
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  return join(SCREENSHOT_DIR, name)
}

describe('NanoxApp GPU visual & interaction tests', () => {
  test('renders syntax-highlighted TypeScript code, search highlights, and light theme', async () => {
    expect(hasNativeTestRenderer).toBe(true)

    const dir = mkdtempSync(join(tmpdir(), 'nanox-vis-'))
    const tsPath = join(dir, 'viewer.ts')
    writeFileSync(tsPath, SAMPLE_TS, 'utf8')

    const { render, renderer, unmount } = createTestRoot({ width: 1120, height: 700 })
    try {
      const doc = loadDocument(tsPath, null, dir)
      render(<NanoxApp initialDoc={doc} />)
      const app = await connectTest(renderer)

      expect(await app.getByTestId('header-filename').textContent()).toBe('viewer.ts')
      expect(await app.getByTestId('header-lang').textContent()).toBe('TypeScript')

      const painted = renderer.getPaintedText().join('\n')
      expect(painted).toContain('startViewer')
      expect(painted).toContain('TerminalConfig')

      const shot1 = maybeShot('01-code-dark.png')
      if (shot1) await app.screenshot({ path: shot1 })

      // Open Where Is (^W) via button click & search for "transport"
      await app.getByTestId('shortcut-find').click()
      await app.getByTestId('find-input').fill('transport')

      const highlights = renderer.getPaintedHighlights()
      expect(highlights.length).toBeGreaterThanOrEqual(3)
      expect(await app.getByTestId('find-count').textContent()).toContain('/ 3')

      const shot2 = maybeShot('02-code-search.png')
      if (shot2) await app.screenshot({ path: shot2 })

      // Toggle Light theme
      await app.getByTestId('toggle-theme-btn').click()
      const shot3 = maybeShot('03-code-light.png')
      if (shot3) await app.screenshot({ path: shot3 })
    } finally {
      unmount()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('renders Markdown view, switches to Split live preview, edits, saves, and confirms exit', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nanox-md-'))
    const mdPath = join(dir, 'README.md')
    writeFileSync(mdPath, SAMPLE_MD, 'utf8')

    let didQuit = false
    const { render, renderer, unmount } = createTestRoot({ width: 1120, height: 700 })
    try {
      const doc = loadDocument(mdPath, null, dir)
      render(<NanoxApp initialDoc={doc} onQuit={() => { didQuit = true }} />)
      const app = await connectTest(renderer)

      expect(await app.getByTestId('header-filename').textContent()).toBe('README.md')
      expect(await app.getByTestId('section-rail-ticks').count()).toBe(1)
      const painted = renderer.getPaintedText().join('\n')
      expect(painted).toContain('GPU-Accelerated Terminal Editor')
      expect(painted).toContain('Highlights')

      const shotMd = maybeShot('04-markdown-rendered.png')
      if (shotMd) await app.screenshot({ path: shotMd })

      // Switch to Split live preview mode
      await app.getByTestId('mode-split').click()
      expect(await app.getByTestId('split-view').count()).toBe(1)

      const shotSplit = maybeShot('05-markdown-split.png')
      if (shotSplit) await app.screenshot({ path: shotSplit })

      // Edit content in the textarea and verify Modified badge appears
      const updatedMd = '# Edited Live\n\nSaved directly from **nanox**!'
      await app.getByTestId('editor-textarea').fill(updatedMd)
      expect(await app.getByTestId('modified-badge').count()).toBe(1)

      // Request exit while modified -> should show confirm-exit prompt instead of quitting
      await app.getByTestId('shortcut-exit').click()
      expect(didQuit).toBe(false)
      expect(await app.getByTestId('confirm-exit-yes').count()).toBe(1)

      const shotExit = maybeShot('06-confirm-exit.png')
      if (shotExit) await app.screenshot({ path: shotExit })

      // Save & Exit via confirm-exit-yes
      await app.getByTestId('confirm-exit-yes').click()
      expect(didQuit).toBe(true)
      expect(readFileSync(mdPath, 'utf8')).toBe(updatedMd)
    } finally {
      unmount()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('renders unified diff view and Help modal', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nanox-diff-'))
    const diffPath = join(dir, 'changes.diff')
    writeFileSync(diffPath, SAMPLE_DIFF, 'utf8')

    const { render, renderer, unmount } = createTestRoot({ width: 1120, height: 700 })
    try {
      const doc = loadDocument(diffPath, null, dir)
      render(<NanoxApp initialDoc={doc} />)
      const app = await connectTest(renderer)

      expect(await app.getByTestId('header-lang').textContent()).toBe('Diff')
      expect(await app.getByTestId('diff-view').count()).toBe(1)

      const shotDiff = maybeShot('07-diff-view.png')
      if (shotDiff) await app.screenshot({ path: shotDiff })

      // Open Help overlay
      await app.getByTestId('shortcut-help').click()
      expect(await app.getByTestId('help-modal').count()).toBe(1)

      const shotHelp = maybeShot('08-help-modal.png')
      if (shotHelp) await app.screenshot({ path: shotHelp })

      await app.getByTestId('help-close-btn').click()
      expect(await app.getByTestId('help-modal').count()).toBe(0)
    } finally {
      unmount()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('follows relative markdown link to a large doc without stalling and navigates Back', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nanox-link-'))
    const indexPath = join(dir, 'index.md')
    const bigPath = join(dir, 'big.md')

    writeFileSync(indexPath, 'Open [big doc](big.md) now.\n', 'utf8')
    const bigSections = Array.from(
      { length: 120 },
      (_, i) => `## Section ${i + 1}\n\nParagraph ${i + 1} with **bold** and \`code\`.\n\n- Item A ${i}\n- Item B ${i}\n`,
    ).join('\n')
    writeFileSync(bigPath, `# Huge Linked Document\n\n${bigSections}`, 'utf8')

    const { render, renderer, unmount } = createTestRoot({ width: 1120, height: 700 })
    try {
      const doc = loadDocument(indexPath, null, dir)
      render(<NanoxApp initialDoc={doc} />)
      const app = await connectTest(renderer)

      expect(await app.getByTestId('header-filename').textContent()).toBe('index.md')
      const md = await app.getByTestId('markdown-view').element()
      const bounds = md.bounds
      expect(bounds).toBeDefined()

      // Click across the first line to hit the [big doc](big.md) link
      let opened = false
      for (let x = bounds!.x + 20; x < bounds!.x + 260; x += 20) {
        await app.mouse.click({ x, y: bounds!.y + 14 })
        if ((await app.getByTestId('header-filename').textContent()) === 'big.md') {
          opened = true
          break
        }
      }
      expect(opened).toBe(true)
      expect(await app.getByTestId('header-back-btn').count()).toBe(1)

      // Scroll 10 frames on the 120-section doc and ensure it stays fast
      const t0 = performance.now()
      for (let i = 0; i < 10; i++) {
        await app.mouse.wheel({ x: 500, y: 350 }, 0, -80)
      }
      const perFrameMs = (performance.now() - t0) / 10
      expect(perFrameMs).toBeLessThan(30)

      // Go back to index.md via the Back button
      await app.getByTestId('header-back-btn').click()
      expect(await app.getByTestId('header-filename').textContent()).toBe('index.md')
      expect(await app.getByTestId('header-back-btn').count()).toBe(0)
    } finally {
      unmount()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
