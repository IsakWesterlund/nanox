import { SgrWheelFilter } from './sgr-wheel-filter.ts'
import {
  encodeWinSize,
  getTtyWinSize,
  parseWinSize,
  setControllingTtyWinSize,
  type TtyWinSize,
} from './tty-winsize.ts'

export const PTY_PROXY_ENV = 'NANOX_PTY_PROXY'
export const INITIAL_WINSIZE_ENV = 'NANOX_INITIAL_WINSIZE'

interface ResizeMessage {
  type: 'winsize'
  size: TtyWinSize
}

/**
 * Called inside the child process (when `NANOX_PTY_PROXY=1`) BEFORE GPUIX opens `/dev/tty`.
 * Restores the real terminal's Retina pixel dimensions (`ws_xpixel`, `ws_ypixel`) onto the
 * slave PTY and listens for live resize updates from the parent proxy.
 */
export function initProxyChildTty(): void {
  const initial = parseWinSize(process.env[INITIAL_WINSIZE_ENV])
  if (initial) {
    setControllingTtyWinSize(initial)
  }

  process.on('message', (msg: unknown) => {
    if (
      msg &&
      typeof msg === 'object' &&
      (msg as ResizeMessage).type === 'winsize' &&
      (msg as ResizeMessage).size
    ) {
      setControllingTtyWinSize((msg as ResizeMessage).size)
    }
  })
}

/**
 * Run `nanox` behind a lightweight PTY proxy that coalesces & rate-limits SGR wheel bursts
 * before they reach `@gpuix/native`'s `/dev/tty` reader.
 *
 * This prevents hard macOS trackpad flicks (e.g. flicking up while already at top=0) from
 * flooding GPUIX's FIFO event queue with 200-400 no-op wheel events.
 */
export async function runWithPtyWheelProxy(): Promise<never> {
  const initialSize = getTtyWinSize(1) ?? {
    rows: process.stdout.rows ?? 24,
    cols: process.stdout.columns ?? 80,
    xpixel: 0,
    ypixel: 0,
  }

  const isCompiled = process.argv[1]?.startsWith('/$bunfs/') ?? false
  const cmd = isCompiled
    ? [process.execPath, ...process.argv.slice(2)]
    : [process.execPath, ...process.argv.slice(1)]

  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v
  }
  env[PTY_PROXY_ENV] = '1'
  env[INITIAL_WINSIZE_ENV] = encodeWinSize(initialSize)

  const wasRaw = Boolean(process.stdin.isRaw)
  if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
    process.stdin.setRawMode(true)
  }

  const proc = Bun.spawn(cmd, {
    env,
    ipc() {},
    terminal: {
      cols: initialSize.cols,
      rows: initialSize.rows,
      data(_term, data) {
        process.stdout.write(data)
      },
    },
  })

  const term = proc.terminal!
  const filter = new SgrWheelFilter({
    maxPending: 3,
    maxPerFrame: 2,
    frameMs: 16,
    onEmit(bytes) {
      if (!term.closed) {
        term.write(bytes)
      }
    },
  })

  const onStdinData = (chunk: Buffer) => {
    filter.feed(chunk)
  }

  const onResize = () => {
    const next = getTtyWinSize(1) ?? {
      rows: process.stdout.rows ?? 24,
      cols: process.stdout.columns ?? 80,
      xpixel: 0,
      ypixel: 0,
    }
    if (!term.closed) {
      term.resize(next.cols, next.rows)
    }
    try {
      proc.send({ type: 'winsize', size: next } satisfies ResizeMessage)
    } catch {
      // Child may already be exiting
    }
  }

  const onSignal = (sig: NodeJS.Signals) => {
    try {
      proc.kill(sig)
    } catch {
      // Ignore if already exited
    }
  }

  process.stdin.on('data', onStdinData)
  process.stdin.resume()
  process.on('SIGWINCH', onResize)
  process.on('SIGINT', () => onSignal('SIGINT'))
  process.on('SIGTERM', () => onSignal('SIGTERM'))

  const exitCode = await proc.exited

  filter.dispose()
  process.stdin.off('data', onStdinData)
  process.off('SIGWINCH', onResize)
  process.stdin.pause()
  if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
    try {
      process.stdin.setRawMode(wasRaw)
    } catch {
      // Best-effort restore
    }
  }
  try {
    if (!term.closed) term.close()
  } catch {
    // Best-effort close
  }
  process.exit(exitCode)
}
