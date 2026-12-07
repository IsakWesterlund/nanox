#!/usr/bin/env bun
import React from 'react'
import {
  detectUnsupportedTerminal,
  HELP_TEXT,
  NANOX_VERSION,
  parseCliArgs,
} from './args.ts'
import { createDocumentFromText, loadDocument, MAX_FILE_BYTES } from './file.ts'
import { initProxyChildTty, PTY_PROXY_ENV, runWithPtyWheelProxy } from './tty-proxy.ts'

async function readStdinText(): Promise<string> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of process.stdin) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > MAX_FILE_BYTES) {
      throw new Error(`Piped input exceeds ${MAX_FILE_BYTES / (1024 * 1024)} MB limit.`)
    }
    chunks.push(buf)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export async function runCli(argv: string[] = process.argv.slice(2)) {
  const opts = parseCliArgs(argv)

  if (opts.error) {
    console.error(`nanox: ${opts.error}`)
    process.exit(1)
  }

  if (opts.showHelp) {
    process.stdout.write(HELP_TEXT)
    process.exit(0)
  }

  if (opts.showVersion) {
    process.stdout.write(`nanox ${NANOX_VERSION} (GPUIX)\n`)
    process.exit(0)
  }

  const useTerminal = opts.terminal && !opts.windowExplicit

  if (useTerminal) {
    if (!process.stdout.isTTY) {
      console.error(
        'nanox: stdout is not a TTY. Run inside Ghostty/Kitty or pass --window to open a native GPUI window.',
      )
      process.exit(1)
    }
    if (!process.stdin.isTTY) {
      console.error(
        'nanox: stdin is not a TTY. For piped input (e.g. git diff | nanox --window), pass --window.',
      )
      process.exit(1)
    }
    if (!opts.terminalExplicit) {
      const unsupported = detectUnsupportedTerminal(process.env)
      if (unsupported) {
        console.error(
          `nanox: ${unsupported}.\nRun inside Ghostty or Kitty, pass --window for a native window, or --terminal to force inline mode.`,
        )
        process.exit(1)
      }
    }

    // Wrap terminal mode in our lightweight PTY SGR-wheel coalescer so hard trackpad flicks
    // (e.g. flicking up while already at top=0) never flood GPUIX's FIFO event queue.
    if (process.env[PTY_PROXY_ENV] !== '1' && process.env.NANOX_NO_PTY_PROXY !== '1') {
      await runWithPtyWheelProxy()
    }
    initProxyChildTty()
  }

  let doc
  try {
    if (
      !useTerminal &&
      !opts.filePath &&
      !process.stdin.isTTY &&
      process.env.GPUIX_BACKGROUND !== '1'
    ) {
      const piped = await readStdinText()
      doc = createDocumentFromText(piped, 'stdin', opts.language)
    } else {
      doc = loadDocument(opts.filePath, opts.language)
    }
  } catch (err) {
    console.error(`nanox: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  }

  const [{ collectGarbageWhenIdle, render }, { NanoxApp }] = await Promise.all([
    import('@gpuix/react'),
    import('./App.tsx'),
  ])

  const windowKeyHandlerRef: {
    current: ((event: import('@gpuix/react').KeyEvent) => void) | null
  } = {
    current: null,
  }

  collectGarbageWhenIdle()

  render(
    <NanoxApp
      initialDoc={doc}
      initialMode={opts.mode}
      initialLine={opts.initialLine}
      initialTheme={opts.theme}
      initialShowLineNumbers={opts.showLineNumbers}
      readOnly={opts.readOnly}
      languageOverride={opts.language}
      windowKeyHandlerRef={windowKeyHandlerRef}
      onQuit={() => process.exit(0)}
    />,
    {
      title: `${doc.displayName} — nanox`,
      width: 1120,
      height: 760,
      minWidth: 560,
      minHeight: 360,
      terminal: useTerminal,
      titlebarTransparent: !useTerminal,
      focus: process.env.GPUIX_BACKGROUND !== '1',
      tabNavigation: false,
      keyboardFocusDim: false,
      onKeyDown(event) {
        windowKeyHandlerRef.current?.(event)
      },
    },
  )
}

if (import.meta.main) {
  runCli()
}
