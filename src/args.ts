export type ThemeName = 'dark' | 'light'
export type InitialModeOption = 'auto' | 'view' | 'edit' | 'split' | 'source'

export interface CliOptions {
  filePath: string | null
  initialLine: number | null
  readOnly: boolean
  mode: InitialModeOption
  terminal: boolean
  terminalExplicit: boolean
  windowExplicit: boolean
  theme: ThemeName
  language: string | null
  showLineNumbers: boolean
  showHelp: boolean
  showVersion: boolean
  error: string | null
}

export const NANOX_VERSION = '0.1.0'

export const HELP_TEXT = `nanox ${NANOX_VERSION} — GPU-accelerated nano alternative for Ghostty & Kitty terminals

Usage:
  nanox [options] [+LINE] [file]

Options:
  +LINE                 Start at line number LINE (nano-compatible)
  -v, --view            Open in read-only view mode
  -e, --edit            Start directly in edit mode
  -s, --split           Start in side-by-side edit + live preview mode
  --source              Start markdown/diff files in syntax-highlighted source view
  -w, --window          Open in a native GPUI desktop window instead of inline terminal
  -t, --terminal        Force inline terminal mode (default when running in a TTY)
  --theme <dark|light>  Color theme (default: dark)
  --lang <language>     Override syntax highlighting language (e.g. ts, rust, python)
  -l, --linenumbers     Show line numbers (default: on)
  --no-linenumbers      Hide line numbers
  -h, --help            Show this help message
  -V, --version         Show version number

Keybindings (nano-compatible):
  ^X / Cmd+Q            Exit (prompts to save if modified)
  ^O / Cmd+S            Write Out (save file)
  ^W / Cmd+F / /        Where Is (live search with GPU highlights)
  ^\\ / Alt+R            Find & Replace
  ^_ / Cmd+G / :        Go To Line
  ^E / e                Toggle Edit / View mode
  ^P / s                Toggle Split live-preview mode
  ^M                    Toggle Markdown Rendered / Source view
  ^R / Cmd+O            Open another file
  ^T                    Toggle Dark / Light theme
  ^N / l                Toggle line numbers
  ^V / ^Y               Page Down / Page Up
  ^G / ?                Toggle Help overlay

Terminals:
  Works best in Ghostty (libghostty) and Kitty via the Kitty Graphics Protocol.
  Use --window to open a standalone native GPUI window from any terminal.
`

export function parseCliArgs(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
): CliOptions {
  const envTerminal = env.GPUIX_TERMINAL
  const opts: CliOptions = {
    filePath: null,
    initialLine: null,
    readOnly: false,
    mode: 'auto',
    terminal: envTerminal !== '0',
    terminalExplicit: envTerminal === '1',
    windowExplicit: false,
    theme: env.NANOX_THEME === 'light' ? 'light' : 'dark',
    language: null,
    showLineNumbers: true,
    showHelp: false,
    showVersion: false,
    error: null,
  }

  let endOfFlags = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!

    if (endOfFlags) {
      if (opts.filePath === null) {
        opts.filePath = arg
      }
      continue
    }

    if (arg === '--') {
      endOfFlags = true
      continue
    }

    // Classic nano `+LINE` or `+LINE,COL` syntax
    if (/^\+\d+(,\d+)?$/.test(arg)) {
      const lineStr = arg.slice(1).split(',')[0] ?? '1'
      const parsed = Number.parseInt(lineStr, 10)
      if (Number.isFinite(parsed) && parsed > 0) {
        opts.initialLine = parsed
      }
      continue
    }

    switch (arg) {
      case '-h':
      case '--help':
        opts.showHelp = true
        break
      case '-V':
      case '--version':
        opts.showVersion = true
        break
      case '-v':
      case '--view':
        opts.readOnly = true
        break
      case '-e':
      case '--edit':
        opts.mode = 'edit'
        break
      case '-s':
      case '--split':
        opts.mode = 'split'
        break
      case '--source':
        opts.mode = 'source'
        break
      case '-w':
      case '--window':
        opts.terminal = false
        opts.terminalExplicit = false
        opts.windowExplicit = true
        break
      case '-t':
      case '--terminal':
        opts.terminal = true
        opts.terminalExplicit = true
        opts.windowExplicit = false
        break
      case '-l':
      case '--linenumbers':
        opts.showLineNumbers = true
        break
      case '--no-linenumbers':
        opts.showLineNumbers = false
        break
      case '--theme': {
        const next = argv[++i]
        if (next === 'dark' || next === 'light') {
          opts.theme = next
        } else {
          opts.error = `Invalid --theme value: "${next ?? ''}". Expected "dark" or "light".`
          return opts
        }
        break
      }
      case '--lang':
      case '--language': {
        const next = argv[++i]
        if (!next) {
          opts.error = `Missing value for ${arg}.`
          return opts
        }
        opts.language = next.toLowerCase()
        break
      }
      default: {
        if (arg.startsWith('--theme=')) {
          const val = arg.slice('--theme='.length)
          if (val === 'dark' || val === 'light') {
            opts.theme = val
          } else {
            opts.error = `Invalid --theme value: "${val}". Expected "dark" or "light".`
            return opts
          }
        } else if (arg.startsWith('--lang=')) {
          opts.language = arg.slice('--lang='.length).toLowerCase()
        } else if (arg.startsWith('-') && arg.length > 1) {
          opts.error = `Unknown option: ${arg}. Run "nanox --help" for usage.`
          return opts
        } else if (opts.filePath === null) {
          opts.filePath = arg
        }
        break
      }
    }
  }

  return opts
}

/**
 * Detect terminal environments known not to support GPUIX's Kitty Graphics Protocol
 * surface (which would otherwise render a blank screen in raw mode).
 */
export function detectUnsupportedTerminal(
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (env.TMUX) {
    return 'tmux is not supported in inline terminal mode'
  }
  const prog = (env.TERM_PROGRAM ?? '').toLowerCase()
  if (prog === 'apple_terminal') {
    return 'macOS Terminal.app does not support the Kitty graphics protocol'
  }
  if (prog === 'zed') {
    return "Zed's integrated terminal does not support the Kitty graphics protocol"
  }
  return null
}
