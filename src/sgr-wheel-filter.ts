/**
 * SGR mouse-wheel coalescing & rate-limiting filter for GPUIX terminal mode.
 *
 * Why this exists:
 * Ghostty emits 200-400 individual SGR wheel reports (`\x1b[<64;x;yM`) during a hard
 * macOS trackpad flick (even when already clamped at top=0). `@gpuix/native`'s
 * `gpui-terminal` drains them one-by-one inside an 8ms pump budget without coalescing,
 * creating a 1-2 second FIFO backlog where new opposite-direction scrolls do nothing.
 *
 * Sitting on a lightweight PTY proxy right in front of `/dev/tty`:
 * - Passes all non-wheel bytes (keys, clicks, drags, Kitty replies, paste) through verbatim.
 * - Caps pending wheel ticks to a tiny bounded window (`maxPending`) so the child's
 *   `main_receiver` NEVER builds a backlog.
 * - Immediately zeroes pending ticks when direction reverses OR any click/key arrives,
 *   so new scroll input takes effect on the very next frame (< 16 ms).
 */

export interface SgrWheelFilterOptions {
  /** Called with raw bytes to write into the child PTY. */
  onEmit: (chunk: Uint8Array) => void
  /** Max pending wheel ticks queued per axis (default: 4). */
  maxPending?: number
  /** Max wheel ticks forwarded to the child PTY per frame interval (default: 2). */
  maxPerFrame?: number
  /** Frame pacing interval in ms (default: 16 ms / 60 Hz). */
  frameMs?: number
  /** Injectable clock for deterministic tests. */
  now?: () => number
}

interface WheelMeta {
  x: string
  y: string
  mods: number
  suffix: string
}

const ESC = 0x1b
const LBRACKET = 0x5b // '['
const LT = 0x3c // '<'

export class SgrWheelFilter {
  private readonly onEmit: (chunk: Uint8Array) => void
  private readonly maxPending: number
  private readonly maxPerFrame: number
  private readonly frameMs: number
  private readonly nowFn: () => number

  /** Partial escape sequence buffer for sequences split across reads. */
  private partial: number[] = []
  private partialTimer: ReturnType<typeof setTimeout> | null = null

  /** Bounded pending wheel ticks (+down / -up, +right / -left). */
  private pendingDy = 0
  private pendingDx = 0
  private lastMeta: WheelMeta = { x: '1', y: '1', mods: 0, suffix: 'M' }
  private lastEmitAt = 0
  private drainTimer: ReturnType<typeof setInterval> | null = null

  constructor(options: SgrWheelFilterOptions) {
    this.onEmit = options.onEmit
    this.maxPending = options.maxPending ?? 4
    this.maxPerFrame = options.maxPerFrame ?? 2
    this.frameMs = options.frameMs ?? 16
    this.nowFn = options.now ?? (() => performance.now())
  }

  get currentPendingDy(): number {
    return this.pendingDy
  }

  get currentPendingDx(): number {
    return this.pendingDx
  }

  /** Clear all queued wheel ticks immediately (e.g. on click/key/reversal). */
  clearPendingWheel(): void {
    this.pendingDy = 0
    this.pendingDx = 0
    if (this.drainTimer !== null) {
      clearInterval(this.drainTimer)
      this.drainTimer = null
    }
  }

  dispose(): void {
    this.clearPendingWheel()
    if (this.partialTimer !== null) {
      clearTimeout(this.partialTimer)
      this.partialTimer = null
    }
  }

  /** Feed raw bytes read from the real terminal (Ghostty / Kitty). */
  feed(chunk: Uint8Array): void {
    if (this.partialTimer !== null) {
      clearTimeout(this.partialTimer)
      this.partialTimer = null
    }

    const input =
      this.partial.length > 0
        ? Uint8Array.from([...this.partial, ...chunk])
        : chunk
    this.partial = []

    const passthrough: number[] = []
    let sawWheel = false
    let sawReversal = false
    let i = 0

    const flushPassthrough = () => {
      if (passthrough.length > 0) {
        this.onEmit(Uint8Array.from(passthrough))
        passthrough.length = 0
      }
    }

    while (i < input.length) {
      const b = input[i]!

      if (b !== ESC) {
        // Non-escape user input (typing, Ctrl+X, etc.) cancels any queued wheel
        if (this.pendingDy !== 0 || this.pendingDx !== 0) {
          this.clearPendingWheel()
        }
        passthrough.push(b)
        i++
        continue
      }

      // Potential start of `ESC [ < ... M/m`
      if (i + 1 >= input.length) {
        // Trailing bare ESC — hold briefly (2ms) in case `[<...` is in the next chunk
        flushPassthrough()
        this.partial.push(ESC)
        this.schedulePartialFlush()
        break
      }

      if (input[i + 1] !== LBRACKET) {
        passthrough.push(b)
        i++
        continue
      }

      if (i + 2 >= input.length) {
        flushPassthrough()
        this.partial.push(ESC, LBRACKET)
        this.schedulePartialFlush()
        break
      }

      if (input[i + 2] !== LT) {
        // Non-SGR CSI sequence (e.g. Kitty keyboard `ESC [ ... u`, focus, DA) -> pass verbatim!
        // If it's a key press (`u`, `A`-`D`, `~`), cancel queued wheel.
        passthrough.push(b, LBRACKET)
        i += 2
        continue
      }

      // Parse `ESC [ < digits ; digits ; digits (M|m)`
      let j = i + 3
      let complete = false
      let valid = true
      while (j < input.length && j - i < 32) {
        const c = input[j]!
        if (c === 0x4d || c === 0x6d) {
          // 'M' or 'm'
          complete = true
          break
        }
        if ((c >= 0x30 && c <= 0x39) || c === 0x3b) {
          // '0'-'9' or ';'
          j++
          continue
        }
        valid = false
        break
      }

      if (!valid) {
        passthrough.push(b)
        i++
        continue
      }

      if (!complete) {
        if (j - i >= 32) {
          // Too long to be SGR mouse -> pass through
          passthrough.push(b)
          i++
          continue
        }
        flushPassthrough()
        for (let k = i; k < input.length; k++) {
          this.partial.push(input[k]!)
        }
        this.schedulePartialFlush()
        break
      }

      // Complete SGR mouse sequence: `input[i..=j]`
      const body = Buffer.from(input.subarray(i + 3, j)).toString('ascii')
      const suffix = input[j] === 0x4d ? 'M' : 'm'
      const parts = body.split(';')
      const code = parts.length === 3 ? Number.parseInt(parts[0]!, 10) : NaN

      if (Number.isFinite(code) && (code & 64) !== 0) {
        // SGR Mouse Wheel event!
        flushPassthrough()
        const mods = code & (4 | 8 | 16)
        const dirBits = code & 0b11
        const x = parts[1]!
        const y = parts[2]!

        this.lastMeta = { x, y, mods, suffix }
        if (dirBits === 0) {
          // Wheel UP (dy = -1)
          if (this.pendingDy > 0) {
            this.pendingDy = 0
            sawReversal = true
          }
          this.pendingDy = Math.max(-this.maxPending, this.pendingDy - 1)
        } else if (dirBits === 1) {
          // Wheel DOWN (dy = +1)
          if (this.pendingDy < 0) {
            this.pendingDy = 0
            sawReversal = true
          }
          this.pendingDy = Math.min(this.maxPending, this.pendingDy + 1)
        } else if (dirBits === 2) {
          // Wheel LEFT (dx = -1)
          if (this.pendingDx > 0) {
            this.pendingDx = 0
            sawReversal = true
          }
          this.pendingDx = Math.max(-this.maxPending, this.pendingDx - 1)
        } else {
          // Wheel RIGHT (dx = +1)
          if (this.pendingDx < 0) {
            this.pendingDx = 0
            sawReversal = true
          }
          this.pendingDx = Math.min(this.maxPending, this.pendingDx + 1)
        }
        sawWheel = true
        i = j + 1
        continue
      }

      // Non-wheel SGR mouse event (click / release / drag / hover)
      if (Number.isFinite(code) && (code & 32) === 0) {
        // Actual mouse button press/release cancels pending wheel
        this.clearPendingWheel()
      }
      for (let k = i; k <= j; k++) {
        passthrough.push(input[k]!)
      }
      i = j + 1
    }

    flushPassthrough()

    if (sawWheel) {
      const now = this.nowFn()
      if (sawReversal || now - this.lastEmitAt >= this.frameMs) {
        this.drainStep(now)
      }
      if (this.pendingDy !== 0 || this.pendingDx !== 0) {
        this.ensureDrainTimer()
      }
    }
  }

  /** Drain up to `maxPerFrame` coalesced wheel ticks into the child PTY. */
  drainStep(now: number = this.nowFn()): boolean {
    if (this.pendingDy === 0 && this.pendingDx === 0) {
      if (this.drainTimer !== null) {
        clearInterval(this.drainTimer)
        this.drainTimer = null
      }
      return false
    }

    let out = ''
    let sent = 0
    const { x, y, mods, suffix } = this.lastMeta

    while (this.pendingDy !== 0 && sent < this.maxPerFrame) {
      const code = (this.pendingDy < 0 ? 64 : 65) | mods
      out += `\x1b[<${code};${x};${y}${suffix}`
      this.pendingDy += this.pendingDy < 0 ? 1 : -1
      sent++
    }

    while (this.pendingDx !== 0 && sent < this.maxPerFrame) {
      const code = (this.pendingDx < 0 ? 66 : 67) | mods
      out += `\x1b[<${code};${x};${y}${suffix}`
      this.pendingDx += this.pendingDx < 0 ? 1 : -1
      sent++
    }

    if (out.length > 0) {
      this.lastEmitAt = now
      this.onEmit(Buffer.from(out, 'ascii'))
    }

    if (this.pendingDy === 0 && this.pendingDx === 0 && this.drainTimer !== null) {
      clearInterval(this.drainTimer)
      this.drainTimer = null
    }
    return sent > 0
  }

  private ensureDrainTimer(): void {
    if (this.drainTimer !== null) return
    this.drainTimer = setInterval(() => {
      this.drainStep()
    }, this.frameMs)
    this.drainTimer.unref?.()
  }

  private schedulePartialFlush(): void {
    if (this.partialTimer !== null) clearTimeout(this.partialTimer)
    this.partialTimer = setTimeout(() => {
      this.partialTimer = null
      if (this.partial.length > 0) {
        const bytes = Uint8Array.from(this.partial)
        this.partial = []
        this.onEmit(bytes)
      }
    }, 2)
    this.partialTimer.unref?.()
  }
}
