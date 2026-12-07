import { describe, expect, test } from 'bun:test'
import { SgrWheelFilter } from '../src/sgr-wheel-filter.ts'

function enc(s: string): Uint8Array {
  return Buffer.from(s, 'ascii')
}

function dec(chunks: Uint8Array[]): string {
  return Buffer.concat(chunks).toString('ascii')
}

describe('SgrWheelFilter', () => {
  test('caps 220 rapid upward wheel events at top without flooding', () => {
    let now = 1000
    const emitted: Uint8Array[] = []
    const filter = new SgrWheelFilter({
      maxPending: 3,
      maxPerFrame: 2,
      frameMs: 16,
      now: () => now,
      onEmit: (c) => emitted.push(c),
    })

    // Feed 220 upward SGR wheel reports (`code=64`) in a single burst
    const burst = '\x1b[<64;400;300M'.repeat(220)
    filter.feed(enc(burst))

    // First frame emits at most 2, leaving at most 1 pending (NOT 218!)
    expect(dec(emitted)).toBe('\x1b[<64;400;300M'.repeat(2))
    expect(filter.currentPendingDy).toBe(-1)

    now += 16
    filter.drainStep(now)
    expect(dec(emitted)).toBe('\x1b[<64;400;300M'.repeat(3))
    expect(filter.currentPendingDy).toBe(0)
    filter.dispose()
  })

  test('reversing direction cancels queued opposite ticks and emits new direction immediately', () => {
    let now = 1000
    const emitted: Uint8Array[] = []
    const filter = new SgrWheelFilter({
      maxPending: 4,
      maxPerFrame: 2,
      frameMs: 16,
      now: () => now,
      onEmit: (c) => emitted.push(c),
    })

    // Hard flick UP (emits 2, leaves 2 pending upward)
    filter.feed(enc('\x1b[<64;400;300M'.repeat(50)))
    expect(filter.currentPendingDy).toBe(-2)
    emitted.length = 0

    // 2ms later (before next frame!), user scrolls DOWN -> must wipe pending UP and emit DOWN immediately!
    now += 2
    filter.feed(enc('\x1b[<65;400;300M'))
    expect(dec(emitted)).toBe('\x1b[<65;400;300M')
    expect(filter.currentPendingDy).toBe(0)
    filter.dispose()
  })

  test('passes non-wheel bytes, Kitty replies, and mouse clicks verbatim and clears wheel on click/key', () => {
    let now = 1000
    const emitted: Uint8Array[] = []
    const filter = new SgrWheelFilter({
      maxPending: 4,
      maxPerFrame: 1,
      frameMs: 16,
      now: () => now,
      onEmit: (c) => emitted.push(c),
    })

    filter.feed(enc('\x1b[<64;10;20M'.repeat(10)))
    expect(filter.currentPendingDy).toBe(-3)
    emitted.length = 0

    // Left mouse click (code=0) + Kitty graphics reply + typing 'x'
    const mixed = '\x1b[<0;10;20M\x1b_Gi=1;OK\x1b\\x'
    filter.feed(enc(mixed))
    expect(dec(emitted)).toBe(mixed)
    expect(filter.currentPendingDy).toBe(0)
    filter.dispose()
  })

  test('handles SGR wheel sequences split across read chunks', () => {
    let now = 1000
    const emitted: Uint8Array[] = []
    const filter = new SgrWheelFilter({
      maxPending: 3,
      maxPerFrame: 2,
      frameMs: 16,
      now: () => now,
      onEmit: (c) => emitted.push(c),
    })

    filter.feed(enc('\x1b[<65;40'))
    expect(emitted.length).toBe(0)
    filter.feed(enc('0;300M'))
    expect(dec(emitted)).toBe('\x1b[<65;400;300M')
    filter.dispose()
  })
})
