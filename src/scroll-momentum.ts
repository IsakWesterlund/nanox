/**
 * Smooth macOS / Windows momentum scrolling engine for GPUIX panes.
 *
 * Architecture adapted from `gpui_mobile::momentum` (`VelocityTracker` + `MomentumScroller`),
 * tailored for Ghostty/Kitty terminal SGR wheel streams and desktop GPUIX windows:
 *
 * 1. `VelocityTracker`: 150 ms sliding ring buffer with linearly weighted least-squares
 *    regression AND same-frame batch coalescing (Ghostty sends ~9 × 17px events in < 2 ms
 *    for a single notched wheel click — coalescing prevents velocity spikes).
 * 2. `MomentumScroller`: exact analytical integral of `v(t) = v0 * r^(dt_ms)` with
 *    `MIN_VELOCITY = 50 px/s` (cuts the sticky slow tail) and `MAX_DT = 50 ms`.
 * 3. Strict interruption: any opposite-direction scroll, new scroll after a pause (`> 130 ms`),
 *    mouse press, native precise trackpad event, jump, or boundary clamp calls `stop()` immediately.
 */

export interface ScrollMomentumHooks {
  /**
   * Apply a relative scroll delta in pixels (+delta scrolls down, -delta scrolls up).
   * Returns `true` if the viewport actually moved, or `false` if clamped at top/bottom.
   */
  applyDelta: (deltaPx: number) => boolean
  /** Whether the app is rendering inside a terminal (SGR wheel stream). */
  isTerminal?: () => boolean
  /** Injectable clock in ms for deterministic tests (defaults to `performance.now`). */
  now?: () => number
  /** Frame interval in ms (defaults to 16ms / ~60fps). */
  frameMs?: number
  /** Optional callback fired when momentum stops naturally or is cancelled. */
  onStop?: () => void
}

export interface WheelInput {
  /** GPUIX deltaY (negative = scroll down, positive = scroll up). */
  deltaY: number
  /** GPUIX `event.precise` (`false` = notched wheel lines, `true` = pixel deltas). */
  precise?: boolean
  /** GPUIX `event.touchPhase` (`"started"` | `"moved"` | `"ended"`). */
  touchPhase?: string
}

const WHEEL_LINE_PX = 20
/** Coalesce SGR ticks arriving within the same frame (Ghostty batches notched wheel ticks in < 3 ms). */
const SAME_FRAME_COALESCE_MS = 8
/** Sliding window for weighted least-squares velocity estimation (matches gpui-mobile: 150 ms). */
const VELOCITY_WINDOW_MS = 150
const MAX_SAMPLES = 20
/** Gap beyond which a wheel event starts a new gesture and immediately cancels old coasting. */
const GESTURE_GAP_MS = 130
/** Wait briefly after the last tick before coasting takes over so active ticks aren't doubled. */
const COAST_DELAY_MS = 28
/**
 * Per-millisecond deceleration rate `r` (`v(t) = v0 * r^t_ms`).
 * - Flicks: 0.991/ms (crisp macOS/Windows curve — snappier than iOS 0.998, smoother than raw steps)
 * - Single isolated notch: 0.985/ms (matches gpui-mobile OverScroller, quick clean settle)
 */
const FLICK_DECEL_PER_MS = 0.991
const NOTCH_DECEL_PER_MS = 0.985
/** Exponential ease rate (1/s) for keyboard smooth scroll (`j`/`k`, `PgUp`/`PgDn`). */
const KEYBOARD_EASE_RATE = 15
/** Cut the barely-visible slow tail (matches gpui-mobile: 50 px/s). */
const MIN_VELOCITY_PX_S = 50
const MAX_VELOCITY_PX_S = 3200
const MIN_REMAINING_PX = 0.6
const MAX_DT_SEC = 0.05

interface VelocitySample {
  y: number
  time: number
}

/**
 * Sliding-window weighted linear regression velocity tracker (ported from `gpui_mobile::momentum`),
 * extended with same-frame batch coalescing for Ghostty's batched SGR wheel bursts.
 */
export class VelocityTracker {
  private samples: VelocitySample[] = []
  private cumulativeY = 0

  recordDelta(deltaPx: number, now: number): void {
    this.cumulativeY += deltaPx
    const last = this.samples[this.samples.length - 1]
    if (last && now - last.time <= SAME_FRAME_COALESCE_MS) {
      // Coalesce multi-event burst from the same frame into one sample
      last.y = this.cumulativeY
      last.time = now
    } else {
      this.samples.push({ y: this.cumulativeY, time: now })
      if (this.samples.length > MAX_SAMPLES) {
        this.samples.shift()
      }
    }
  }

  /** Number of distinct frame timestamps recorded inside the current velocity window. */
  recentFrameCount(now: number): number {
    let count = 0
    for (let i = this.samples.length - 1; i >= 0; i--) {
      if (now - this.samples[i]!.time <= VELOCITY_WINDOW_MS) count++
      else break
    }
    return count
  }

  /** Weighted least-squares velocity in logical px/s over the last 150 ms. */
  velocity(now: number): number {
    const recent: VelocitySample[] = []
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i]!
      if (now - s.time <= VELOCITY_WINDOW_MS) {
        recent.push(s)
      }
    }
    if (recent.length < 2) return 0

    const t0 = recent[0]!.time
    let sumW = 0
    let sumWt = 0
    let sumWt2 = 0
    let sumWy = 0
    let sumWty = 0

    for (let i = 0; i < recent.length; i++) {
      const s = recent[i]!
      const t = (s.time - t0) / 1000
      const w = i + 1 // linearly increasing weight (recent samples matter more)
      sumW += w
      sumWt += w * t
      sumWt2 += w * t * t
      sumWy += w * s.y
      sumWty += w * t * s.y
    }

    const denom = sumW * sumWt2 - sumWt * sumWt
    if (Math.abs(denom) < 1e-12) {
      return 0
    }
    const vy = (sumW * sumWty - sumWt * sumWy) / denom
    return Math.max(-MAX_VELOCITY_PX_S, Math.min(MAX_VELOCITY_PX_S, vy))
  }

  reset(): void {
    this.samples = []
    this.cumulativeY = 0
  }
}

export class ScrollMomentum {
  private readonly applyDelta: (deltaPx: number) => boolean
  private readonly isTerminalFn: () => boolean
  private readonly nowFn: () => number
  private readonly frameMs: number
  private readonly onStopFn?: () => void
  private readonly tracker = new VelocityTracker()

  private velocity = 0 // px/sec (+ down, - up)
  private decelPerMs = FLICK_DECEL_PER_MS
  private remainingPx = 0 // used for smooth keyboard scroll
  private lastTickAt = 0
  private lastWheelAt = 0
  private lastWheelDir = 0
  private currentBurstPx = 0
  private coastStartAt = 0
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(hooks: ScrollMomentumHooks) {
    this.applyDelta = hooks.applyDelta
    this.isTerminalFn = hooks.isTerminal ?? (() => false)
    this.nowFn = hooks.now ?? (() => performance.now())
    this.frameMs = hooks.frameMs ?? 16
    this.onStopFn = hooks.onStop
  }

  get isActive(): boolean {
    return this.timer !== null || this.velocity !== 0 || this.remainingPx !== 0
  }

  get currentVelocity(): number {
    return this.velocity
  }

  get currentRemainingPx(): number {
    return this.remainingPx
  }

  /** Immediately cancel any active fling or smooth-scroll animation. */
  stop(): void {
    const wasActive = this.isActive
    this.velocity = 0
    this.remainingPx = 0
    this.currentBurstPx = 0
    this.coastStartAt = 0
    this.tracker.reset()
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
    if (wasActive) {
      this.onStopFn?.()
    }
  }

  /** Clean up any active timers on unmount. */
  dispose(): void {
    this.stop()
  }

  /**
   * Handle a GPUIX `onScroll` wheel event.
   * Note: GPUI has already applied the raw event delta natively, so this only manages
   * interruption and smooth decelerating inertia for discrete wheel / terminal input.
   */
  onWheel(input: WheelInput): void {
    const rawDeltaY = input.deltaY
    if (!rawDeltaY) {
      if (input.touchPhase === 'started') {
        this.stop()
      }
      return
    }

    const inTerminal = this.isTerminalFn()
    const isDiscrete = input.precise === false || inTerminal

    // In a native desktop window with a precise macOS trackpad, AppKit owns momentum.
    // Cancel any JS animation immediately so we never fight native inertia.
    if (!isDiscrete) {
      this.stop()
      return
    }

    const now = this.nowFn()
    // GPUI deltaY < 0 means scroll down (+px); deltaY > 0 means scroll up (-px).
    const stepPx = input.precise === false ? -rawDeltaY * WHEEL_LINE_PX : -rawDeltaY
    const dir = Math.sign(stepPx)
    const dtFromLastWheel = this.lastWheelAt > 0 ? now - this.lastWheelAt : Infinity

    // 1. Reversing direction ALWAYS stops old momentum immediately with zero carryover.
    const reversed =
      (this.velocity !== 0 && Math.sign(this.velocity) !== dir) ||
      (this.remainingPx !== 0 && Math.sign(this.remainingPx) !== dir) ||
      (this.lastWheelDir !== 0 && this.lastWheelDir !== dir)

    // 2. Starting a new scroll after a pause while an old coast is still running
    //    ALWAYS stops the old coast immediately so the new scroll takes control.
    const startedNewGesture = dtFromLastWheel > GESTURE_GAP_MS

    if (reversed || startedNewGesture) {
      this.stop()
    }

    this.remainingPx = 0
    this.tracker.recordDelta(stepPx, now)

    if (dtFromLastWheel <= SAME_FRAME_COALESCE_MS && !reversed) {
      this.currentBurstPx += stepPx
    } else {
      this.currentBurstPx = stepPx
    }

    const frames = this.tracker.recentFrameCount(now)
    if (frames >= 2) {
      // Multi-frame flick: use weighted least-squares velocity from VelocityTracker
      const v = this.tracker.velocity(now) * 0.6
      if (Math.abs(v) >= MIN_VELOCITY_PX_S) {
        this.velocity = Math.max(-MAX_VELOCITY_PX_S, Math.min(MAX_VELOCITY_PX_S, v))
        this.decelPerMs = FLICK_DECEL_PER_MS
      } else {
        this.velocity = 0
      }
    } else {
      // Single-frame notch (even if Ghostty batched 9 x 17px ticks in 1.7ms):
      // crisp, bounded follow-through that settles quickly instead of spiking velocity.
      const boundedBurst = Math.max(-120, Math.min(120, this.currentBurstPx))
      const notchV = boundedBurst * 3.2
      this.velocity = Math.abs(notchV) >= MIN_VELOCITY_PX_S ? notchV : 0
      this.decelPerMs = NOTCH_DECEL_PER_MS
    }

    this.lastWheelAt = now
    this.lastWheelDir = dir
    if (this.velocity !== 0) {
      this.coastStartAt = now + COAST_DELAY_MS
      this.ensureLoop(now)
    }
  }

  /**
   * Smoothly scroll by `deltaPx` (+ down, - up) for keyboard navigation (`j`/`k`, `PgUp`/`PgDn`).
   * Any opposite-direction input cancels previous travel immediately.
   */
  scrollBySmooth(deltaPx: number): void {
    if (!deltaPx) return
    const dir = Math.sign(deltaPx)
    const now = this.nowFn()

    // Stop any wheel coasting immediately
    this.velocity = 0
    this.coastStartAt = 0
    this.tracker.reset()

    // Reversing direction immediately cancels previous remaining distance
    if (this.remainingPx !== 0 && Math.sign(this.remainingPx) !== dir) {
      this.remainingPx = 0
    }

    const maxQueue = Math.max(Math.abs(deltaPx) * 1.6, 220)
    const nextRemaining = this.remainingPx + deltaPx
    this.remainingPx = Math.max(-maxQueue, Math.min(maxQueue, nextRemaining))
    this.ensureLoop(now)
  }

  /**
   * Advance one simulation step using the exact analytical exponential decay integral
   * (`∫ v0 * r^t dt = v0 * (r^dt_ms - 1) / ln(r)`).
   */
  step(now: number = this.nowFn()): boolean {
    if (this.velocity === 0 && this.remainingPx === 0) {
      this.stop()
      return false
    }

    const dtSec = Math.max(0.001, Math.min(MAX_DT_SEC, (now - this.lastTickAt) / 1000))
    this.lastTickAt = now

    // Smooth keyboard ease-out
    if (this.remainingPx !== 0) {
      const factor = 1 - Math.exp(-KEYBOARD_EASE_RATE * dtSec)
      const delta =
        Math.abs(this.remainingPx) <= MIN_REMAINING_PX
          ? this.remainingPx
          : this.remainingPx * factor
      this.remainingPx -= delta
      if (Math.abs(this.remainingPx) < MIN_REMAINING_PX) {
        this.remainingPx = 0
      }
      const moved = this.applyDelta(delta)
      if (!moved) {
        this.stop()
        return false
      }
      if (this.remainingPx === 0 && this.velocity === 0) {
        this.stop()
      }
      return true
    }

    // Wheel momentum coasting (wait until active tick burst pauses for COAST_DELAY_MS)
    if (now < this.coastStartAt) {
      return false
    }

    const dtMs = dtSec * 1000
    const decay = Math.pow(this.decelPerMs, dtMs)
    const lnRate = Math.log(this.decelPerMs) // negative
    // Analytical integral of velocity (px/s -> px/ms) over [0, dtMs]
    const delta = (this.velocity / 1000) * ((decay - 1) / lnRate)
    this.velocity *= decay

    if (Math.abs(this.velocity) < MIN_VELOCITY_PX_S || Math.abs(delta) < 0.25) {
      this.stop()
      return false
    }

    const moved = this.applyDelta(delta)
    if (!moved) {
      this.stop()
      return false
    }
    return true
  }

  private ensureLoop(now: number): void {
    this.lastTickAt = now
    if (this.timer !== null) return
    this.timer = setInterval(() => {
      this.step()
    }, this.frameMs)
    this.timer.unref?.()
  }
}
