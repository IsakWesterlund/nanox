import React, { useState } from 'react'
import type { MarkdownBlockHeading } from '../markdown-blocks.ts'
import type { NanoxPalette } from '../theme.ts'

export interface SectionRailProps {
  palette: NanoxPalette
  headings: readonly MarkdownBlockHeading[]
  activeIndex: number
  onOpen?: () => void
  onSelect: (heading: MarkdownBlockHeading, index: number) => void
}

const TICK_WIDTH = 10
const TICK_HEIGHT = 1.5
const TICK_GAP = 7
const POPOVER_WIDTH = 250
const POPOVER_MAX_HEIGHT = 400
const MIN_RAIL_HEADINGS = 3

/**
 * Inspired by Object Studio's `section-rail.tsx`:
 * A minimal tick map along the right edge of Markdown notes.
 * Hovering expands a floating outline card; clicking any heading jumps there.
 */
export function SectionRail({
  palette,
  headings,
  activeIndex,
  onOpen,
  onSelect,
}: SectionRailProps) {
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState<number | null>(null)

  if (headings.length < MIN_RAIL_HEADINGS) return null

  // Cap visible tick marks to 24 so huge docs (e.g. 70-section changelogs) stay fast to paint
  const maxTicks = 24
  const tickIndices: number[] = []
  if (headings.length <= maxTicks) {
    for (let i = 0; i < headings.length; i++) tickIndices.push(i)
  } else {
    for (let i = 0; i < maxTicks; i++) {
      tickIndices.push(Math.round((i * (headings.length - 1)) / (maxTicks - 1)))
    }
  }
  const activeTickIdx = tickIndices.reduce(
    (best, idx, pos) =>
      Math.abs(idx - activeIndex) < Math.abs(tickIndices[best]! - activeIndex) ? pos : best,
    0,
  )

  const stackHeight =
    tickIndices.length * TICK_HEIGHT + Math.max(0, tickIndices.length - 1) * TICK_GAP

  return (
    <div
      testId="section-rail"
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        right: 12,
        width: POPOVER_WIDTH,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'end',
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      <div style={{ pointerEvents: 'auto' }}>
        {open ? (
          <div
            testId="section-rail-popover"
            onMouseLeave={() => {
              setOpen(false)
              setHovered(null)
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
              width: POPOVER_WIDTH,
              maxHeight: POPOVER_MAX_HEIGHT,
              paddingTop: 10,
              paddingBottom: 10,
              paddingLeft: 12,
              paddingRight: 12,
              borderRadius: 12,
              backgroundColor: palette.floatingBg,
              borderWidth: 1,
              borderColor: palette.borderStrong,
              overflowY: 'scroll',
              scrollbarColor: palette.scrollbar,
              scrollbarWidth: 4,
            }}
          >
            <text
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: palette.textFaint,
                marginBottom: 4,
              }}
            >
              ON THIS PAGE
            </text>
            {headings.map((heading, index) => {
              const isActive = index === activeIndex
              const isHovered = index === hovered
              const indent = Math.max(0, heading.depth - 1) * 10
              return (
                <div
                  key={`${heading.line}-${index}`}
                  testId={`section-rail-row-${index}`}
                  role="button"
                  onClick={() => onSelect(heading, index)}
                  onMouseEnter={() => setHovered(index)}
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingTop: 3,
                    paddingBottom: 3,
                    paddingLeft: indent,
                    cursor: 'pointer',
                  }}
                >
                  <text
                    style={{
                      fontSize: 12.5,
                      lineHeight: 18,
                      fontWeight: isActive ? 600 : 400,
                      color: isActive
                        ? palette.accent
                        : isHovered
                          ? palette.text
                          : palette.textMuted,
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {heading.text}
                  </text>
                </div>
              )
            })}
          </div>
        ) : (
          <div
            testId="section-rail-ticks"
            onMouseEnter={() => {
              onOpen?.()
              setOpen(true)
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'end',
              justifyContent: 'center',
              gap: TICK_GAP,
              paddingTop: 10,
              paddingBottom: 10,
              paddingLeft: 12,
              paddingRight: 4,
              height: Math.min(stackHeight + 20, POPOVER_MAX_HEIGHT),
              cursor: 'pointer',
            }}
          >
            {tickIndices.map((headingIdx, tickPos) => {
              const h = headings[headingIdx]!
              const isActive = tickPos === activeTickIdx
              return (
                <div
                  key={`${h.line}-${tickPos}`}
                  style={{
                    width: h.depth <= 2 ? TICK_WIDTH : Math.max(6, TICK_WIDTH - 3),
                    height: TICK_HEIGHT,
                    borderRadius: 1,
                    backgroundColor: isActive ? palette.accent : palette.text,
                    opacity: isActive ? 1 : 0.3,
                    flexShrink: 0,
                  }}
                />
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
