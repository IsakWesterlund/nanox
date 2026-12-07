import { describe, expect, test } from 'bun:test'
import { detectUnsupportedTerminal, parseCliArgs } from '../src/args.ts'

describe('parseCliArgs', () => {
  test('defaults to terminal dark mode with line numbers', () => {
    const opts = parseCliArgs(['src/App.tsx'], {})
    expect(opts.filePath).toBe('src/App.tsx')
    expect(opts.terminal).toBe(true)
    expect(opts.windowExplicit).toBe(false)
    expect(opts.theme).toBe('dark')
    expect(opts.mode).toBe('auto')
    expect(opts.showLineNumbers).toBe(true)
    expect(opts.readOnly).toBe(false)
    expect(opts.error).toBeNull()
  })

  test('supports classic nano +LINE and +LINE,COL syntax', () => {
    const a = parseCliArgs(['+42', 'foo.ts'], {})
    expect(a.initialLine).toBe(42)
    expect(a.filePath).toBe('foo.ts')

    const b = parseCliArgs(['+128,14', 'README.md'], {})
    expect(b.initialLine).toBe(128)
    expect(b.filePath).toBe('README.md')
  })

  test('supports mode, theme, language, and window flags', () => {
    const opts = parseCliArgs(
      ['-w', '-s', '--theme', 'light', '--lang', 'rust', '--no-linenumbers', 'notes.txt'],
      {},
    )
    expect(opts.terminal).toBe(false)
    expect(opts.windowExplicit).toBe(true)
    expect(opts.mode).toBe('split')
    expect(opts.theme).toBe('light')
    expect(opts.language).toBe('rust')
    expect(opts.showLineNumbers).toBe(false)
    expect(opts.filePath).toBe('notes.txt')
  })

  test('supports GPUIX_TERMINAL=0 and NANOX_THEME=light env defaults', () => {
    const opts = parseCliArgs(['file.md'], {
      GPUIX_TERMINAL: '0',
      NANOX_THEME: 'light',
    })
    expect(opts.terminal).toBe(false)
    expect(opts.theme).toBe('light')
  })

  test('reports error on invalid flags or theme', () => {
    expect(parseCliArgs(['--unknown'], {}).error).toContain('Unknown option')
    expect(parseCliArgs(['--theme', 'sepia'], {}).error).toContain('Invalid --theme')
  })

  test('detects unsupported terminals while allowing Ghostty and Kitty', () => {
    expect(detectUnsupportedTerminal({ TERM_PROGRAM: 'ghostty', TERM: 'xterm-ghostty' })).toBeNull()
    expect(detectUnsupportedTerminal({ TERM: 'xterm-kitty' })).toBeNull()
    expect(detectUnsupportedTerminal({ TMUX: '/tmp/tmux-1000/default,123,0' })).toContain('tmux')
    expect(detectUnsupportedTerminal({ TERM_PROGRAM: 'Apple_Terminal' })).toContain('Terminal.app')
    expect(detectUnsupportedTerminal({ TERM_PROGRAM: 'zed' })).toContain('Zed')
  })
})
