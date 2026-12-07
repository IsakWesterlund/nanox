import React, { useMemo, useState } from 'react'
import type { PublicInstance } from '@gpuix/react'
import {
  CODE_FONT_SIZE,
  CODE_LINE_HEIGHT,
  NOTE_SOURCE_FONT_SIZE,
  NOTE_SOURCE_LINE_HEIGHT,
  PAGE_MAX_WIDTH,
  type NanoxPalette,
} from '../theme.ts'

export interface EditorPaneProps {
  palette: NanoxPalette
  value: string
  readOnly: boolean
  isMarkdown?: boolean
  centered?: boolean
  scrollRef: React.RefObject<PublicInstance | null>
  autoFocus?: boolean
  onChange: (next: string) => void
}

/**
 * Matches Object Studio's `note-pane.tsx` editor layout:
 * - Derives exact `rows` from the pane height via `onLayout` so the native GPUI
 *   `<textarea>` fills the pane and handles its own scrolling + caret-in-view tracking.
 * - Uses 13px/20px Menlo for code and 15px/26px Menlo (centered to 820px) for standalone Markdown.
 */
export function EditorPane({
  palette,
  value,
  readOnly,
  isMarkdown = false,
  centered = false,
  scrollRef,
  autoFocus = true,
  onChange,
}: EditorPaneProps) {
  const fontSize = isMarkdown ? NOTE_SOURCE_FONT_SIZE : CODE_FONT_SIZE
  const lineHeight = isMarkdown ? NOTE_SOURCE_LINE_HEIGHT : CODE_LINE_HEIGHT
  const paddingTop = centered ? 32 : 14
  const paddingBottom = 24
  const paddingX = centered ? 48 : 18

  const [rows, setRows] = useState(24)

  const editorTheme = useMemo(
    () => ({
      ...palette.gpuix,
      fontSans: palette.fontMono,
      caret: palette.accent,
    }),
    [palette],
  )

  return (
    <div
      ref={scrollRef}
      testId="editor-pane"
      onLayout={(event) => {
        const h = event.height ?? 0
        if (h > 0) {
          const nextRows = Math.max(
            4,
            Math.floor((h - paddingTop - paddingBottom) / lineHeight),
          )
          setRows(nextRows)
        }
      }}
      style={{
        display: 'flex',
        flexDirection: 'row',
        justifyContent: centered ? 'center' : 'start',
        flexGrow: 1,
        minWidth: 0,
        minHeight: 0,
        backgroundColor: palette.canvasBg,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: centered ? PAGE_MAX_WIDTH : undefined,
          minWidth: 0,
          minHeight: 0,
          paddingTop,
          paddingBottom,
          paddingLeft: paddingX,
          paddingRight: paddingX,
        }}
      >
        <textarea
          testId="editor-textarea"
          autoFocus={autoFocus}
          value={value}
          readOnly={readOnly}
          placeholder="Start typing... (^O to Write Out, ^X to Exit)"
          minRows={rows}
          maxRows={rows}
          theme={editorTheme}
          onChange={(e) => {
            if (!readOnly) {
              onChange(e.value ?? '')
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'tab' && !readOnly) {
              e.preventDefault()
            }
          }}
          style={{
            flexGrow: 1,
            minHeight: 0,
            width: '100%',
            fontFamily: palette.fontMono,
            fontSize,
            lineHeight,
            color: palette.textSecondary,
            backgroundColor: palette.canvasBg,
          }}
        />
      </div>
    </div>
  )
}
