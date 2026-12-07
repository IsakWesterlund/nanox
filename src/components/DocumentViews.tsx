import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  findRanges,
  isTerminal,
  useGpuix,
  useWindowSize,
  type HighlightSpec,
  type PublicInstance,
} from '@gpuix/react'
import {
  CODE_CHUNK_LINES,
  CODE_VIRTUALIZE_THRESHOLD,
  slugifyHeading,
  splitCodeChunks,
  splitMarkdownBlocks,
  type MarkdownBlockHeading,
} from '../markdown-blocks.ts'
import { ScrollMomentum } from '../scroll-momentum.ts'
import {
  CODE_FONT_SIZE,
  CODE_LINE_HEIGHT,
  PAGE_MAX_WIDTH,
  type NanoxPalette,
} from '../theme.ts'
import { SectionRail } from './SectionRail.tsx'

export interface ScrollController {
  scrollToLine: (line: number) => void
  scrollByLines: (deltaLines: number) => void
  scrollPage: (direction: 1 | -1, viewportHeight: number) => void
  scrollToTop: () => void
  scrollToBottom: () => void
  scrollToAnchor?: (anchor: string) => boolean
  stopMomentum?: () => void
}

export interface CodePaneProps {
  palette: NanoxPalette
  code: string
  language: string
  filePath: string | null
  showLineNumbers: boolean
  readOnly?: boolean
  highlight?: HighlightSpec | null
  onHighlight?: (matchCount: number) => void
  controllerRef?: React.MutableRefObject<ScrollController | null>
}

export const CodePane = memo(function CodePane({
  palette,
  code,
  language,
  filePath,
  showLineNumbers,
  readOnly = false,
  highlight,
  onHighlight,
  controllerRef,
}: CodePaneProps) {
  const { renderer } = useGpuix()
  const scrollRef = useRef<PublicInstance | null>(null)
  const listRef = useRef<PublicInstance | null>(null)
  const topIndexRef = useRef(0)
  const stallCountRef = useRef(0)
  const lastObservedPosRef = useRef<string | null>(null)
  const momentumRef = useRef<ScrollMomentum | null>(null)
  // Only listen for wheel events to interrupt an active keyboard smooth scroll.
  // Keeping `onScroll` unset during normal mouse/trackpad scrolling avoids FFI
  // feedback loops on hard flicks so Ghostty + GPUI reverse direction instantly.
  const [kbScrollActive, setKbScrollActive] = useState(false)

  const totalLines = useMemo(() => {
    if (!code) return 0
    let count = 1
    for (let i = 0; i < code.length; i++) {
      if (code.charCodeAt(i) === 10) count++
    }
    return count
  }, [code])

  const hasLongLine = useMemo(() => {
    let run = 0
    for (let i = 0; i < code.length; i++) {
      if (code.charCodeAt(i) === 10) run = 0
      else if (++run > 4000) return true
    }
    return false
  }, [code])

  // Wrap ultra-long minified lines into readable 160-char lines so GPUI never lays out a 500KB line
  const displayCode = useMemo(() => {
    if (!hasLongLine) return code
    const out: string[] = []
    for (const line of code.split('\n')) {
      if (line.length <= 160) {
        out.push(line)
      } else {
        for (let i = 0; i < line.length; i += 160) {
          out.push(line.slice(i, i + 160))
        }
      }
    }
    return out.join('\n')
  }, [code, hasLongLine])

  const effectiveLanguage = hasLongLine ? 'text' : language
  const useVirtual = hasLongLine || totalLines > CODE_VIRTUALIZE_THRESHOLD
  const chunks = useMemo(
    () => (useVirtual ? splitCodeChunks(displayCode, CODE_CHUNK_LINES) : []),
    [useVirtual, displayCode],
  )

  const gutterWidth = Math.max(44, String(Math.max(1, totalLines)).length * 8.5 + 22)

  // Match offsets per chunk so highlight activeIndex stays accurate inside virtual-list
  const chunkMatchOffsets = useMemo(() => {
    if (!useVirtual || !highlight?.query) return null
    const offsets: number[] = []
    let acc = 0
    for (const chunk of chunks) {
      offsets.push(acc)
      const lines = chunk.code.split('\n')
      for (const l of lines) {
        acc += findRanges({
          text: l,
          query: highlight.query,
          caseSensitive: highlight.caseSensitive,
          wholeWord: highlight.wholeWord,
        }).length
      }
    }
    return offsets
  }, [useVirtual, highlight?.query, highlight?.caseSensitive, highlight?.wholeWord, chunks])

  const resetStallTracker = useCallback(() => {
    stallCountRef.current = 0
    lastObservedPosRef.current = null
  }, [])

  const applyPixelDelta = useCallback(
    (deltaPx: number): boolean => {
      if (useVirtual) {
        const el = listRef.current
        if (!el || !renderer?.scrollToItem) return false
        const cur = renderer.getListScrollTop?.(el.id)
        const curIdx = cur ? (cur[0] ?? topIndexRef.current) : topIndexRef.current
        const curOff = cur ? (cur[1] ?? 0) : 0
        if (deltaPx < 0 && curIdx === 0 && curOff <= 0.1) {
          return false
        }
        const posKey = `${curIdx}:${Math.round(curOff * 2)}`
        if (lastObservedPosRef.current === posKey) {
          stallCountRef.current++
          if (stallCountRef.current >= 2) return false
        } else {
          stallCountRef.current = 0
          lastObservedPosRef.current = posKey
        }
        renderer.scrollToItem(el.id, curIdx, curOff + deltaPx)
        return true
      } else {
        const el = scrollRef.current
        if (!el || !renderer?.scrollTo) return false
        const cur = renderer.getScrollOffset?.(el.id)
        const curX = cur ? (cur[0] ?? 0) : 0
        const curY = cur ? (cur[1] ?? 0) : 0
        if (deltaPx < 0 && curY >= -0.1) {
          return false
        }
        const posKey = String(Math.round(curY * 2))
        if (lastObservedPosRef.current === posKey) {
          stallCountRef.current++
          if (stallCountRef.current >= 2) return false
        } else {
          stallCountRef.current = 0
          lastObservedPosRef.current = posKey
        }
        const nextY = Math.min(0, curY - deltaPx)
        renderer.scrollTo(el.id, curX, nextY)
        return true
      }
    },
    [useVirtual, renderer],
  )

  useEffect(() => {
    const m = new ScrollMomentum({
      applyDelta: applyPixelDelta,
      isTerminal,
      onStop: () => setKbScrollActive(false),
    })
    momentumRef.current = m
    return () => {
      m.dispose()
      if (momentumRef.current === m) momentumRef.current = null
    }
  }, [applyPixelDelta])

  const stopMomentum = useCallback(() => {
    resetStallTracker()
    momentumRef.current?.stop()
    setKbScrollActive(false)
  }, [resetStallTracker])

  useEffect(() => {
    if (!controllerRef) return
    const controller: ScrollController = {
      stopMomentum,
      scrollToLine(line) {
        stopMomentum()
        const clamped = Math.max(1, Math.min(Math.max(1, totalLines), line))
        if (useVirtual) {
          const el = listRef.current
          if (!el || !renderer?.scrollToItem) return
          const chunkIdx = Math.floor((clamped - 1) / CODE_CHUNK_LINES)
          const lineInChunk = (clamped - 1) % CODE_CHUNK_LINES
          const offset = lineInChunk * CODE_LINE_HEIGHT - 3 * CODE_LINE_HEIGHT
          renderer.scrollToItem(el.id, chunkIdx, offset)
          topIndexRef.current = chunkIdx
        } else {
          const el = scrollRef.current
          if (!el || !renderer?.scrollTo) return
          const targetY = -Math.max(0, (clamped - 1) * CODE_LINE_HEIGHT - 66)
          renderer.scrollTo(el.id, 0, targetY)
        }
      },
      scrollByLines(deltaLines) {
        resetStallTracker()
        setKbScrollActive(true)
        momentumRef.current?.scrollBySmooth(deltaLines * CODE_LINE_HEIGHT)
      },
      scrollPage(direction, viewportHeight) {
        resetStallTracker()
        setKbScrollActive(true)
        const pagePx = Math.max(180, Math.floor((viewportHeight - 90) * 0.82))
        momentumRef.current?.scrollBySmooth(direction * pagePx)
      },
      scrollToTop() {
        stopMomentum()
        if (useVirtual) {
          if (listRef.current && renderer?.scrollToItem) {
            renderer.scrollToItem(listRef.current.id, 0, 0)
            topIndexRef.current = 0
          }
        } else if (scrollRef.current && renderer?.scrollTo) {
          renderer.scrollTo(scrollRef.current.id, 0, 0)
        }
      },
      scrollToBottom() {
        stopMomentum()
        if (useVirtual) {
          if (listRef.current && renderer?.scrollToItem && chunks.length > 0) {
            renderer.scrollToItem(listRef.current.id, chunks.length - 1, 0)
            topIndexRef.current = chunks.length - 1
          }
        } else {
          controller.scrollToLine(totalLines)
        }
      },
    }
    controllerRef.current = controller
    return () => {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }, [controllerRef, useVirtual, totalLines, chunks.length, renderer, stopMomentum, resetStallTracker])

  const isEmpty = code.length === 0

  return (
    <div
      onScroll={kbScrollActive ? stopMomentum : undefined}
      onMouseDown={kbScrollActive ? stopMomentum : undefined}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        minWidth: 0,
        minHeight: 0,
        position: 'relative',
        backgroundColor: palette.canvasBg,
      }}
    >
      {isEmpty ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            padding: 28,
            gap: 6,
            userSelect: 'none',
          }}
        >
          <text style={{ fontSize: 13.5, color: palette.textMuted }}>
            Empty file. Press ^E (or click Edit) to start writing.
          </text>
        </div>
      ) : useVirtual ? (
        <div
          testId="code-scroll"
          style={{
            display: 'flex',
            flexDirection: 'column',
            flexGrow: 1,
            minWidth: 0,
            minHeight: 0,
            backgroundColor: palette.canvasBg,
          }}
        >
          <virtual-list
            ref={listRef}
            estimatedItemHeight={CODE_CHUNK_LINES * CODE_LINE_HEIGHT}
            overdraw={120}
            style={{
              flexGrow: 1,
              minHeight: 0,
              width: '100%',
              scrollbarColor: palette.scrollbar,
              scrollbarWidth: 6,
            }}
          >
            {chunks.map((chunk, idx) => {
              const rowHighlight =
                highlight && chunkMatchOffsets
                  ? { ...highlight, matchIndexOffset: chunkMatchOffsets[idx] ?? 0 }
                  : undefined
              return (
                <div
                  key={chunk.key}
                  highlight={rowHighlight}
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    width: '100%',
                    paddingTop: idx === 0 ? 14 : 0,
                    paddingBottom: idx === chunks.length - 1 ? 48 : 0,
                    paddingRight: 20,
                  }}
                >
                  {showLineNumbers && (
                    <div
                      style={{
                        width: gutterWidth,
                        flexShrink: 0,
                        paddingLeft: 10,
                        paddingRight: 16,
                        userSelect: 'none',
                      }}
                    >
                      <text
                        style={{
                          fontFamily: palette.fontMono,
                          fontSize: CODE_FONT_SIZE,
                          lineHeight: CODE_LINE_HEIGHT,
                          color: palette.gutterText,
                          textAlign: 'right',
                        }}
                      >
                        {chunk.lineNumbersText}
                      </text>
                    </div>
                  )}
                  <code
                    code={chunk.code}
                    language={effectiveLanguage !== 'text' ? effectiveLanguage : undefined}
                    path={effectiveLanguage !== 'text' ? (filePath ?? undefined) : undefined}
                    showLineNumbers={false}
                    theme={palette.gpuix}
                    style={{
                      flexGrow: 1,
                      minWidth: 0,
                      paddingLeft: showLineNumbers ? 0 : 16,
                    }}
                  />
                </div>
              )
            })}
          </virtual-list>
        </div>
      ) : (
        <div
          ref={scrollRef}
          testId="code-scroll"
          highlight={highlight ?? undefined}
          onHighlight={highlight && onHighlight ? (e) => onHighlight(e.matchCount ?? 0) : undefined}
          style={{
            display: 'flex',
            flexDirection: 'column',
            flexGrow: 1,
            minWidth: 0,
            minHeight: 0,
            overflowY: 'scroll',
            scrollbarColor: palette.scrollbar,
            scrollbarWidth: 6,
            backgroundColor: palette.canvasBg,
          }}
        >
          <code
            testId="code-view"
            code={displayCode}
            language={effectiveLanguage !== 'text' ? effectiveLanguage : undefined}
            path={effectiveLanguage !== 'text' ? (filePath ?? undefined) : undefined}
            showLineNumbers={showLineNumbers}
            theme={palette.gpuix}
            style={{
              minWidth: 0,
              paddingTop: 14,
              paddingBottom: 48,
              paddingLeft: 16,
              paddingRight: 20,
            }}
          />
        </div>
      )}

      {readOnly && (
        <div
          style={{
            position: 'absolute',
            top: 12,
            right: 16,
            paddingTop: 4,
            paddingBottom: 4,
            paddingLeft: 10,
            paddingRight: 10,
            borderRadius: 8,
            backgroundColor: palette.navigationBg,
            borderWidth: 1,
            borderColor: palette.border,
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          <text style={{ fontSize: 11, color: palette.textMuted }}>Read-only</text>
        </div>
      )}
    </div>
  )
})

export interface MarkdownPaneProps {
  palette: NanoxPalette
  source: string
  highlight?: HighlightSpec | null
  compact?: boolean
  onLinkClick: (url: string) => void
  onMatchCountChange?: (total: number) => void
  controllerRef?: React.MutableRefObject<ScrollController | null>
}

/**
 * Virtualized GPUIX Markdown viewer (matching Object Studio's `note-view.tsx` architecture).
 *
 * Splits the document into top-level blocks rendered inside GPUIX `<virtual-list>`, so GPUI
 * handles native wheel/trackpad scrolling directly in Rust with zero JS FFI backpressure
 * (instant reversal on hard flicks) while keyboard scrolling uses smooth momentum.
 */
export const MarkdownPane = memo(function MarkdownPane({
  palette,
  source,
  highlight,
  compact = false,
  onLinkClick,
  onMatchCountChange,
  controllerRef,
}: MarkdownPaneProps) {
  const { renderer } = useGpuix()
  const windowSize = useWindowSize()
  const listRef = useRef<PublicInstance | null>(null)
  const topIndexRef = useRef(0)
  const stallCountRef = useRef(0)
  const lastObservedPosRef = useRef<string | null>(null)
  const momentumRef = useRef<ScrollMomentum | null>(null)
  const [activeHeading, setActiveHeading] = useState(0)
  const [kbScrollActive, setKbScrollActive] = useState(false)

  const { blocks, headings } = useMemo(() => splitMarkdownBlocks(source), [source])
  const isEmpty = blocks.length === 0
  const showRail = !compact && headings.length >= 3

  // Per-block search match offsets so activeIndex works accurately inside virtual-list
  const searchMeta = useMemo(() => {
    if (!highlight?.query) return null
    const offsets: number[] = []
    let total = 0
    for (const block of blocks) {
      offsets.push(total)
      const lines = block.source.split('\n')
      for (const l of lines) {
        total += findRanges({
          text: l,
          query: highlight.query,
          caseSensitive: highlight.caseSensitive,
          wholeWord: highlight.wholeWord,
        }).length
      }
    }
    return { offsets, total }
  }, [blocks, highlight?.query, highlight?.caseSensitive, highlight?.wholeWord])

  useEffect(() => {
    if (searchMeta && onMatchCountChange) {
      onMatchCountChange(searchMeta.total)
    }
  }, [searchMeta, onMatchCountChange])

  // Refresh SectionRail's active heading on demand (e.g. when hovering the rail)
  // rather than attaching `onVisibleRange`, which fires across FFI on every wheel tick
  // and stalls hard flicks in terminal mode.
  const syncActiveHeading = useCallback(() => {
    if (!showRail || !listRef.current || !renderer?.getListScrollTop) return
    const cur = renderer.getListScrollTop(listRef.current.id)
    if (!cur) return
    const first = Math.floor(cur[0] ?? 0)
    topIndexRef.current = first
    let active = 0
    for (let i = 0; i < headings.length; i++) {
      if (headings[i]!.rowIndex <= first) active = i
      else break
    }
    setActiveHeading((prev) => (prev === active ? prev : active))
  }, [showRail, renderer, headings])

  const resetStallTracker = useCallback(() => {
    stallCountRef.current = 0
    lastObservedPosRef.current = null
  }, [])

  const stopMomentum = useCallback(() => {
    resetStallTracker()
    momentumRef.current?.stop()
    setKbScrollActive(false)
  }, [resetStallTracker])

  const applyPixelDelta = useCallback(
    (deltaPx: number): boolean => {
      const el = listRef.current
      if (!el || !renderer?.scrollToItem || blocks.length === 0) return false
      const cur = renderer.getListScrollTop?.(el.id)
      const curIdx = cur ? (cur[0] ?? topIndexRef.current) : topIndexRef.current
      const curOff = cur ? (cur[1] ?? 0) : 0
      if (deltaPx < 0 && curIdx === 0 && curOff <= 0.1) {
        return false
      }
      const posKey = `${curIdx}:${Math.round(curOff * 2)}`
      if (lastObservedPosRef.current === posKey) {
        stallCountRef.current++
        if (stallCountRef.current >= 2) return false
      } else {
        stallCountRef.current = 0
        lastObservedPosRef.current = posKey
      }
      renderer.scrollToItem(el.id, curIdx, curOff + deltaPx)
      return true
    },
    [blocks.length, renderer],
  )

  useEffect(() => {
    const m = new ScrollMomentum({
      applyDelta: applyPixelDelta,
      isTerminal,
      onStop: () => setKbScrollActive(false),
    })
    momentumRef.current = m
    return () => {
      m.dispose()
      if (momentumRef.current === m) momentumRef.current = null
    }
  }, [applyPixelDelta])

  const jumpToRow = useCallback(
    (rowIndex: number, offset = 0) => {
      stopMomentum()
      const el = listRef.current
      if (!el || !renderer?.scrollToItem || blocks.length === 0) return
      const clamped = Math.max(0, Math.min(blocks.length - 1, rowIndex))
      renderer.scrollToItem(el.id, clamped, offset)
      topIndexRef.current = clamped
    },
    [blocks.length, renderer, stopMomentum],
  )

  const handleSelectHeading = useCallback(
    (heading: MarkdownBlockHeading, index: number) => {
      setActiveHeading(index)
      jumpToRow(heading.rowIndex, 0)
    },
    [jumpToRow],
  )

  useEffect(() => {
    if (!controllerRef) return
    const controller: ScrollController = {
      stopMomentum,
      scrollToLine(line) {
        let targetIdx = 0
        for (let i = 0; i < blocks.length; i++) {
          if (blocks[i]!.startLine <= line) targetIdx = i
          else break
        }
        jumpToRow(targetIdx, 0)
      },
      scrollByLines(deltaLines) {
        resetStallTracker()
        setKbScrollActive(true)
        momentumRef.current?.scrollBySmooth(deltaLines * 28)
      },
      scrollPage(direction, viewportHeight) {
        resetStallTracker()
        setKbScrollActive(true)
        const pagePx = Math.max(200, Math.floor((viewportHeight - 90) * 0.82))
        momentumRef.current?.scrollBySmooth(direction * pagePx)
      },
      scrollToTop() {
        jumpToRow(0, 0)
      },
      scrollToBottom() {
        jumpToRow(blocks.length - 1, 0)
      },
      scrollToAnchor(anchor) {
        const targetSlug = slugifyHeading(anchor)
        const idx = headings.findIndex((h) => slugifyHeading(h.text) === targetSlug)
        if (idx === -1) return false
        const h = headings[idx]!
        setActiveHeading(idx)
        jumpToRow(h.rowIndex, 0)
        return true
      },
    }
    controllerRef.current = controller
    return () => {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }, [controllerRef, blocks, headings, jumpToRow, stopMomentum, resetStallTracker])

  // Keep rows flat (single wrapper div, no nested flex centering container) and memoized
  // so GPUIX's virtual-list scroll ticks stay fast even under hard trackpad flicks.
  const sidePad = compact
    ? 24
    : Math.max(48, Math.floor((windowSize.width - PAGE_MAX_WIDTH) / 2))

  const rowViews = useMemo(() => {
    const padTop = compact ? 24 : 40
    const padBottom = 120
    const blockGap = palette.gpuix.metrics?.mdBlockGap ?? 18
    const blockTheme = {
      ...palette.gpuix,
      metrics: {
        ...palette.gpuix.metrics,
        mdBlockGap: 10,
      },
    }

    return blocks.map((block, index) => {
      const rowHighlight =
        highlight && searchMeta
          ? { ...highlight, matchIndexOffset: searchMeta.offsets[index] ?? 0 }
          : undefined
      return (
        <div
          key={block.key}
          highlight={rowHighlight}
          style={{
            width: '100%',
            paddingLeft: sidePad,
            paddingRight: sidePad,
            paddingTop: index === 0 ? padTop : 0,
            paddingBottom: index === blocks.length - 1 ? padBottom : blockGap,
          }}
        >
          <markdown
            testId={index === 0 ? 'markdown-view' : undefined}
            source={block.source}
            theme={blockTheme}
            onLinkClick={(e) => {
              if (e.value) onLinkClick(e.value)
            }}
          />
        </div>
      )
    })
  }, [blocks, compact, sidePad, palette, highlight, searchMeta, onLinkClick])

  return (
    <div
      testId="markdown-scroll"
      onScroll={kbScrollActive ? stopMomentum : undefined}
      onMouseDown={kbScrollActive ? stopMomentum : undefined}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        minWidth: 0,
        minHeight: 0,
        position: 'relative',
        backgroundColor: palette.canvasBg,
      }}
    >
      {isEmpty ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            paddingTop: 40,
            paddingLeft: 48,
            paddingRight: 48,
          }}
        >
          <div style={{ width: '100%', maxWidth: PAGE_MAX_WIDTH }}>
            <text style={{ fontSize: 15, color: palette.textMuted }}>
              Empty markdown document. Press ^E (or ^P for Split) to start writing.
            </text>
          </div>
        </div>
      ) : (
        <virtual-list
          ref={listRef}
          estimatedItemHeight={64}
          overdraw={100}
          style={{
            flexGrow: 1,
            minHeight: 0,
            width: '100%',
            scrollbarColor: palette.scrollbar,
            scrollbarWidth: 6,
          }}
        >
          {rowViews}
        </virtual-list>
      )}

      {/* Object Studio soft bottom fade so text never clips harshly against the bar */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 24,
          pointerEvents: 'none',
          background: {
            type: 'linear-gradient',
            angle: 180,
            stops: [
              { color: `${palette.canvasBg}00`, position: 0 },
              { color: palette.canvasBg, position: 1 },
            ],
          },
        }}
      />

      {showRail && (
        <SectionRail
          palette={palette}
          headings={headings}
          activeIndex={activeHeading}
          onOpen={syncActiveHeading}
          onSelect={handleSelectHeading}
        />
      )}
    </div>
  )
})

export interface DiffPaneProps {
  palette: NanoxPalette
  patch: string
  collapsedPaths: string[]
  highlight?: HighlightSpec | null
  onHighlight?: (matchCount: number) => void
  onToggleFile: (path: string) => void
  onLineClick: (info: string) => void
}

export const DiffPane = memo(function DiffPane({
  palette,
  patch,
  collapsedPaths,
  highlight,
  onHighlight,
  onToggleFile,
  onLineClick,
}: DiffPaneProps) {
  return (
    <div
      testId="diff-container"
      highlight={highlight ?? undefined}
      onHighlight={highlight && onHighlight ? (e) => onHighlight(e.matchCount ?? 0) : undefined}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        minWidth: 0,
        minHeight: 0,
        padding: 14,
        backgroundColor: palette.canvasBg,
      }}
    >
      <diff
        testId="diff-view"
        scroll
        wordDiff
        patch={patch}
        collapsedPaths={collapsedPaths}
        theme={palette.gpuix}
        style={{ flexGrow: 1, minHeight: 0 }}
        onToggleFile={(e) => {
          if (e.value) onToggleFile(e.value)
        }}
        onLineClick={(e) => {
          const lineNum = e.newLine ?? e.oldLine
          if (lineNum !== undefined) {
            onLineClick(`Line ${lineNum}`)
          }
        }}
      />
    </div>
  )
})
