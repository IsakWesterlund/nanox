export interface MarkdownBlock {
  key: string
  source: string
  startLine: number
  isHeading: boolean
  headingDepth: number
  headingText: string
  /** Estimated height in pixels for smooth virtual-list scrolling. */
  estimatedHeight: number
}

export interface MarkdownBlockHeading {
  text: string
  depth: number
  line: number
  rowIndex: number
}

export interface SplitMarkdownResult {
  blocks: MarkdownBlock[]
  headings: MarkdownBlockHeading[]
}

const MAX_LIST_LINES_PER_CHUNK = 8

/**
 * Split a Markdown document into top-level renderable blocks for GPUIX `<virtual-list>`.
 *
 * GPUIX lays out and paints every child of a plain `overflow: scroll` container on every frame,
 * which makes a monolithic 100 KB `<markdown>` take ~200 ms/frame. Splitting into top-level
 * blocks inside `<virtual-list>` keeps frame times at ~2-4 ms regardless of document size.
 */
export function splitMarkdownBlocks(source: string): SplitMarkdownResult {
  const lines = source.split('\n')
  const blocks: MarkdownBlock[] = []
  const headings: MarkdownBlockHeading[] = []

  let curLines: string[] = []
  let curStartLine = 1
  let inFence = false
  let fenceChar = ''
  let fenceLen = 0
  let curIsList = false

  const pushBlock = (blockLines: string[], startLine: number) => {
    // Strip leading/trailing blank lines
    let s = 0
    let e = blockLines.length
    while (s < e && blockLines[s]!.trim() === '') s++
    while (e > s && blockLines[e - 1]!.trim() === '') e--
    if (s >= e) return

    const slice = blockLines.slice(s, e)
    const text = slice.join('\n')
    const actualStartLine = startLine + s
    const firstTrimmed = slice[0]!.trimStart()
    const headingMatch =
      slice.length === 1 ? /^(#{1,6})\s+(.+?)\s*#*$/.exec(firstTrimmed) : null

    const rowIndex = blocks.length
    if (headingMatch) {
      const depth = headingMatch[1]!.length
      const headingText = headingMatch[2]!.replace(/[*_`~]/g, '')
      headings.push({
        text: headingText,
        depth,
        line: actualStartLine,
        rowIndex,
      })
      blocks.push({
        key: `${actualStartLine}:${rowIndex}`,
        source: text,
        startLine: actualStartLine,
        isHeading: true,
        headingDepth: depth,
        headingText,
        estimatedHeight: depth === 1 ? 52 : depth === 2 ? 44 : 38,
      })
      return
    }

    blocks.push({
      key: `${actualStartLine}:${rowIndex}`,
      source: text,
      startLine: actualStartLine,
      isHeading: false,
      headingDepth: 0,
      headingText: '',
      estimatedHeight: Math.max(40, slice.length * 26 + 16),
    })
  }

  const flush = () => {
    if (curLines.length > 0) {
      pushBlock(curLines, curStartLine)
      curLines = []
      curIsList = false
    }
  }

  const isTopLevelListItem = (line: string): boolean =>
    /^([-*+]|\d+[.)])\s+/.test(line)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const lineNum = i + 1
    const trimmed = line.trimStart()

    // Fenced code block open/close
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed)
    if (fenceMatch) {
      const marker = fenceMatch[1]!
      if (!inFence) {
        // Only split before a top-level fence (not an indented fence inside a list item)
        const leadingSpaces = line.length - trimmed.length
        if (leadingSpaces < 2) {
          flush()
          curStartLine = lineNum
        } else if (curLines.length === 0) {
          curStartLine = lineNum
        }
        inFence = true
        fenceChar = marker[0]!
        fenceLen = marker.length
        curLines.push(line)
      } else if (
        marker[0] === fenceChar &&
        marker.length >= fenceLen &&
        trimmed.slice(marker.length).trim() === ''
      ) {
        curLines.push(line)
        inFence = false
        fenceChar = ''
        fenceLen = 0
        // If this fence was a top-level block, flush immediately
        if (!curIsList) {
          flush()
        }
      } else {
        curLines.push(line)
      }
      continue
    }

    if (inFence) {
      if (curLines.length === 0) curStartLine = lineNum
      curLines.push(line)
      continue
    }

    // Blank line terminates current block
    if (trimmed === '') {
      flush()
      continue
    }

    // ATX heading is always its own block
    if (/^#{1,6}\s+/.test(trimmed)) {
      flush()
      pushBlock([line], lineNum)
      continue
    }

    // Thematic break (`---`, `***`, `___`) when not immediately after text (which would be setext h2)
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(trimmed) && curLines.length === 0) {
      pushBlock([line], lineNum)
      continue
    }

    // Chunk very long flat lists so no single virtual-list row is huge
    if (curLines.length === 0) {
      curStartLine = lineNum
      curIsList = isTopLevelListItem(line)
      curLines.push(line)
    } else if (
      curIsList &&
      curLines.length >= MAX_LIST_LINES_PER_CHUNK &&
      isTopLevelListItem(line)
    ) {
      flush()
      curStartLine = lineNum
      curIsList = true
      curLines.push(line)
    } else {
      curLines.push(line)
    }
  }

  flush()

  return { blocks, headings }
}

export interface CodeChunk {
  key: string
  code: string
  startLine: number
  endLine: number
  lineNumbersText: string
  lineCount: number
}

export const CODE_VIRTUALIZE_THRESHOLD = 180
export const CODE_CHUNK_LINES = 30

/** Split large source files into fixed-size line chunks for GPUIX `<virtual-list>`. */
export function splitCodeChunks(code: string, chunkLines = CODE_CHUNK_LINES): CodeChunk[] {
  const lines = code.split('\n')
  const chunks: CodeChunk[] = []
  for (let i = 0; i < lines.length; i += chunkLines) {
    const slice = lines.slice(i, i + chunkLines)
    const startLine = i + 1
    const endLine = i + slice.length
    const nums: string[] = []
    for (let n = startLine; n <= endLine; n++) {
      nums.push(String(n))
    }
    chunks.push({
      key: `${startLine}-${endLine}`,
      code: slice.join('\n'),
      startLine,
      endLine,
      lineNumbersText: nums.join('\n'),
      lineCount: slice.length,
    })
  }
  return chunks
}

/** Parse a markdown link target into a filesystem path (without #fragment) and optional anchor. */
export function parseMarkdownLink(href: string): { pathPart: string; anchor: string | null } {
  const hashIdx = href.indexOf('#')
  if (hashIdx === -1) {
    return { pathPart: href, anchor: null }
  }
  return {
    pathPart: href.slice(0, hashIdx),
    anchor: href.slice(hashIdx + 1) || null,
  }
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
}
