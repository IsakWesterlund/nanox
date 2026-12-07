import { describe, expect, test } from 'bun:test'
import { ScrollMomentum } from '../src/scroll-momentum.ts'

describe('ScrollMomentum', () => {
  test('coasts smoothly after a discrete flick and decays cleanly to rest', () => {
    let now = 1000
    let pos = 0
    const deltas: number[] = []
    const m = new ScrollMomentum({
      applyDelta: (dx) => {
        pos += dx
        deltas.push(dx)
        return true
      },
      isTerminal: () => true,
      now: () => now,
      frameMs: 999999, // drive manually via step()
    })

    // Simulate a 3-tick downward flick spaced 25ms apart
    m.onWheel({ deltaY: -3, precise: false })
    now += 25
    m.onWheel({ deltaY: -3, precise: false })
    now += 25
    m.onWheel({ deltaY: -3, precise: false })
    expect(m.currentVelocity).toBeGreaterThan(200)

    // Advance clock past coast delay and step until stopped
    now += 30
    let steps = 0
    while (m.isActive && steps < 200) {
      now += 16
      m.step(now)
      steps++
    }

    expect(m.isActive).toBe(false)
    expect(pos).toBeGreaterThan(30)
    // Verify monotonic deceleration (first coast step > last coast step)
    expect(deltas.length).toBeGreaterThan(3)
    expect(deltas[0]!).toBeGreaterThan(deltas[deltas.length - 1]!)
    m.dispose()
  })

  test('new opposite-direction scroll immediately stops old momentum with zero carryover', () => {
    let now = 1000
    const deltas: number[] = []
    const m = new ScrollMomentum({
      applyDelta: (dx) => {
        deltas.push(dx)
        return true
      },
      isTerminal: () => true,
      now: () => now,
      frameMs: 999999,
    })

    // Build fast downward momentum
    for (let i = 0; i < 4; i++) {
      m.onWheel({ deltaY: -3, precise: false })
      now += 20
    }
    expect(m.currentVelocity).toBeGreaterThan(300)

    // Immediately flick upward — must cancel downward momentum right away
    m.onWheel({ deltaY: 3, precise: false })
    expect(m.currentVelocity).toBeLessThan(0)

    now += 40
    m.step(now)
    expect(deltas.length).toBe(1)
    expect(deltas[0]!).toBeLessThan(0)
    m.dispose()
  })

  test('new scroll gesture after a pause stops old fast coasting momentum', () => {
    let now = 1000
    const m = new ScrollMomentum({
      applyDelta: () => true,
      isTerminal: () => true,
      now: () => now,
      frameMs: 999999,
    })

    // Build fast downward coast
    for (let i = 0; i < 5; i++) {
      m.onWheel({ deltaY: -3, precise: false })
      now += 16
    }
    const fastVelocity = m.currentVelocity
    expect(fastVelocity).toBeGreaterThan(800)

    // Wait 180ms (> GESTURE_GAP_MS) while still coasting, then give 1 tiny downward notch
    now += 180
    m.onWheel({ deltaY: -1, precise: false })
    // Old fast coast must be replaced by gentle single-notch follow-through
    expect(m.currentVelocity).toBeLessThan(fastVelocity * 0.35)
    m.dispose()
  })

  test('native precise trackpad on desktop cancels JS momentum immediately', () => {
    let now = 1000
    const m = new ScrollMomentum({
      applyDelta: () => true,
      isTerminal: () => false,
      now: () => now,
      frameMs: 999999,
    })

    m.scrollBySmooth(400)
    expect(m.isActive).toBe(true)

    m.onWheel({ deltaY: -12, precise: true, touchPhase: 'moved' })
    expect(m.isActive).toBe(false)
    expect(m.currentVelocity).toBe(0)
    expect(m.currentRemainingPx).toBe(0)
    m.dispose()
  })

  test('boundary clamp stops momentum immediately', () => {
    let now = 1000
    let calls = 0
    const m = new ScrollMomentum({
      applyDelta: () => {
        calls++
        return false // clamped at top/bottom
      },
      isTerminal: () => true,
      now: () => now,
      frameMs: 999999,
    })

    m.onWheel({ deltaY: -3, precise: false })
    now += 40
    m.step(now)
    expect(calls).toBe(1)
    expect(m.isActive).toBe(false)
    m.dispose()
  })

  test('keyboard smooth scroll eases cleanly and reverses immediately on opposite input', () => {
    let now = 1000
    let pos = 0
    const m = new ScrollMomentum({
      applyDelta: (dx) => {
        pos += dx
        return true
      },
      isTerminal: () => true,
      now: () => now,
      frameMs: 999999,
    })

    m.scrollBySmooth(240)
    now += 16
    m.step(now)
    expect(pos).toBeGreaterThan(20)
    expect(pos).toBeLessThan(240)

    // Reverse direction mid-glide -> cancels remaining downward travel immediately
    const beforeReverse = pos
    m.scrollBySmooth(-100)
    expect(m.currentRemainingPx).toBe(-100)
    now += 16
    m.step(now)
    expect(pos).toBeLessThan(beforeReverse)
    m.dispose()
  })

  test('coalesces Ghostty same-frame 9x17px wheel bursts without spiking velocity', () => {
    let now = 1000
    const m = new ScrollMomentum({
      applyDelta: () => true,
      isTerminal: () => true,
      now: () => now,
      frameMs: 999999,
    })

    // Exact pattern captured from Ghostty AppleScript `send mouse scroll y -3 precision false`
    for (let i = 0; i < 9; i++) {
      m.onWheel({ deltaY: -17, precise: true, touchPhase: 'moved' })
      now += 0.2
    }
    // Must stay bounded as a crisp single notch (~384 px/s), NOT explode to 2000+ px/s
    expect(m.currentVelocity).toBeGreaterThan(100)
    expect(m.currentVelocity).toBeLessThanOrEqual(400)

    // Opposite notch 40ms later immediately cancels downward velocity
    now += 40
    for (let i = 0; i < 9; i++) {
      m.onWheel({ deltaY: 17, precise: true, touchPhase: 'moved' })
      now += 0.2
    }
    expect(m.currentVelocity).toBeLessThan(-100)
    expect(m.currentVelocity).toBeGreaterThanOrEqual(-400)
    m.dispose()
  })
})
