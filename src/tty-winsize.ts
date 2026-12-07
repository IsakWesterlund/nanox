import { dlopen, FFIType, ptr } from 'bun:ffi'

export interface TtyWinSize {
  rows: number
  cols: number
  xpixel: number
  ypixel: number
}

const IS_MAC = process.platform === 'darwin'
const IS_MAC_ARM64 = IS_MAC && process.arch === 'arm64'
const LIBC = IS_MAC ? 'libSystem.B.dylib' : 'libc.so.6'
const TIOCGWINSZ = IS_MAC ? 0x40087468 : 0x5413
const TIOCSWINSZ = IS_MAC ? 0x80087467 : 0x5414
const O_RDWR = 2

let cachedLibc: {
  ioctl: (...args: unknown[]) => number
  open: (path: Uint8Array, flags: number) => number
  close: (fd: number) => number
} | null = null

function getLibc() {
  if (cachedLibc) return cachedLibc
  const lib = dlopen(LIBC, {
    ioctl: IS_MAC_ARM64
      ? {
          // AAPCS64 Darwin passes variadic args on the stack (9th arg slot after x0..x7)
          args: [
            FFIType.i32,
            FFIType.u64,
            FFIType.u64,
            FFIType.u64,
            FFIType.u64,
            FFIType.u64,
            FFIType.u64,
            FFIType.u64,
            FFIType.ptr,
          ],
          returns: FFIType.i32,
        }
      : {
          args: [FFIType.i32, FFIType.u64, FFIType.ptr],
          returns: FFIType.i32,
        },
    open: { args: [FFIType.cstring, FFIType.i32], returns: FFIType.i32 },
    close: { args: [FFIType.i32], returns: FFIType.i32 },
  })
  cachedLibc = {
    ioctl: lib.symbols.ioctl as (...args: unknown[]) => number,
    open: lib.symbols.open as (path: Uint8Array, flags: number) => number,
    close: lib.symbols.close as (fd: number) => number,
  }
  return cachedLibc
}

function callIoctl(fd: number, request: number, buf: Uint16Array): number {
  const { ioctl } = getLibc()
  const p = ptr(buf)
  return IS_MAC_ARM64
    ? ioctl(fd, request, 0, 0, 0, 0, 0, 0, p)
    : ioctl(fd, request, p)
}

/** Read `{ rows, cols, xpixel, ypixel }` from a TTY file descriptor (defaults to stdout = 1). */
export function getTtyWinSize(fd = 1): TtyWinSize | null {
  try {
    const buf = new Uint16Array(4)
    if (callIoctl(fd, TIOCGWINSZ, buf) !== 0) return null
    return {
      rows: buf[0] ?? 24,
      cols: buf[1] ?? 80,
      xpixel: buf[2] ?? 0,
      ypixel: buf[3] ?? 0,
    }
  } catch {
    return null
  }
}

/** Set `{ rows, cols, xpixel, ypixel }` on `/dev/tty` (delivers SIGWINCH to the child session). */
export function setControllingTtyWinSize(size: TtyWinSize): boolean {
  try {
    const { open, close } = getLibc()
    const fd = open(Buffer.from('/dev/tty\0'), O_RDWR)
    if (fd < 0) return false
    try {
      const buf = new Uint16Array([size.rows, size.cols, size.xpixel, size.ypixel])
      return callIoctl(fd, TIOCSWINSZ, buf) === 0
    } finally {
      close(fd)
    }
  } catch {
    return false
  }
}

export function encodeWinSize(size: TtyWinSize): string {
  return `${size.rows},${size.cols},${size.xpixel},${size.ypixel}`
}

export function parseWinSize(raw: string | undefined): TtyWinSize | null {
  if (!raw) return null
  const parts = raw.split(',').map((s) => Number.parseInt(s, 10))
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null
  return {
    rows: parts[0]!,
    cols: parts[1]!,
    xpixel: parts[2]!,
    ypixel: parts[3]!,
  }
}
