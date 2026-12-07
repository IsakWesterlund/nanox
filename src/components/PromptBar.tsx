import React from 'react'
import type { NanoxPalette } from '../theme.ts'

export type PromptKind = 'save' | 'goto' | 'open' | 'confirm-exit'

export interface PromptBarProps {
  palette: NanoxPalette
  kind: PromptKind
  value: string
  lineCount: number
  onChange: (val: string) => void
  onSubmit: () => void
  onConfirmYes: () => void
  onConfirmNo: () => void
  onCancel: () => void
}

export function PromptBar({
  palette,
  kind,
  value,
  lineCount,
  onChange,
  onSubmit,
  onConfirmYes,
  onConfirmNo,
  onCancel,
}: PromptBarProps) {
  if (kind === 'confirm-exit') {
    return (
      <div
        testId="prompt-bar"
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 9,
          paddingBottom: 9,
          paddingLeft: 14,
          paddingRight: 14,
          gap: 12,
          backgroundColor: palette.chromeBg,
          borderTopWidth: 1,
          borderColor: palette.dirty,
          flexShrink: 0,
          userSelect: 'none',
        }}
      >
        <text style={{ fontSize: 12.5, fontWeight: 600, color: palette.text }}>
          Save modified buffer before exiting?
        </text>

        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <div
            testId="confirm-exit-yes"
            role="button"
            onClick={onConfirmYes}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 10,
              paddingRight: 10,
              borderRadius: 6,
              cursor: 'pointer',
              backgroundColor: palette.accentBg,
              borderWidth: 1,
              borderColor: palette.accent,
            }}
          >
            <text style={{ fontSize: 12, fontWeight: 600, color: palette.accentText }}>
              Y  Save & Exit
            </text>
          </div>

          <div
            testId="confirm-exit-no"
            role="button"
            onClick={onConfirmNo}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 10,
              paddingRight: 10,
              borderRadius: 6,
              cursor: 'pointer',
              backgroundColor: palette.dangerBg,
              borderWidth: 1,
              borderColor: palette.danger,
            }}
          >
            <text style={{ fontSize: 12, fontWeight: 600, color: palette.danger }}>
              N  Discard
            </text>
          </div>

          <div
            testId="confirm-exit-cancel"
            role="button"
            onClick={onCancel}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 10,
              paddingRight: 10,
              borderRadius: 6,
              cursor: 'pointer',
              backgroundColor: palette.surfaceBg,
              borderWidth: 1,
              borderColor: palette.border,
            }}
          >
            <text style={{ fontSize: 12, color: palette.textMuted }}>Esc  Cancel</text>
          </div>
        </div>
      </div>
    )
  }

  const label =
    kind === 'save'
      ? 'File Name to Write:'
      : kind === 'goto'
        ? `Go to line (1–${lineCount}):`
        : 'File to Open:'

  const placeholder =
    kind === 'save'
      ? 'path/to/file.ts'
      : kind === 'goto'
        ? 'Line number'
        : 'path/to/file.md'

  const submitLabel =
    kind === 'save' ? 'Write Out' : kind === 'goto' ? 'Jump' : 'Open'

  return (
    <div
      testId="prompt-bar"
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: 8,
        paddingBottom: 8,
        paddingLeft: 14,
        paddingRight: 14,
        gap: 10,
        backgroundColor: palette.chromeBg,
        borderTopWidth: 1,
        borderColor: palette.accent,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      <text style={{ fontSize: 12, fontWeight: 600, color: palette.accentText, flexShrink: 0 }}>
        {label}
      </text>

      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          flexGrow: 1,
          minWidth: 0,
          height: 28,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 6,
          backgroundColor: palette.surfaceBg,
          borderWidth: 1,
          borderColor: palette.borderStrong,
        }}
      >
        <input
          testId="prompt-input"
          autoFocus
          value={value}
          placeholder={placeholder}
          theme={palette.gpuix}
          onChange={(e) => onChange(e.value ?? '')}
          onSubmit={onSubmit}
          onKeyDown={(e) => {
            if (e.key === 'escape') {
              e.stopPropagation()
              onCancel()
            }
          }}
          style={{
            flexGrow: 1,
            minWidth: 0,
            fontSize: 12.5,
            color: palette.text,
          }}
        />
      </div>

      <div
        testId="prompt-submit"
        role="button"
        onClick={onSubmit}
        style={{
          paddingTop: 4,
          paddingBottom: 4,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 6,
          cursor: 'pointer',
          backgroundColor: palette.accentBg,
          borderWidth: 1,
          borderColor: palette.accent,
          flexShrink: 0,
        }}
      >
        <text style={{ fontSize: 12, fontWeight: 600, color: palette.accentText }}>
          {submitLabel}
        </text>
      </div>

      <div
        testId="prompt-cancel"
        role="button"
        onClick={onCancel}
        style={{
          paddingTop: 4,
          paddingBottom: 4,
          paddingLeft: 8,
          paddingRight: 8,
          borderRadius: 6,
          cursor: 'pointer',
          backgroundColor: palette.surfaceBg,
          borderWidth: 1,
          borderColor: palette.border,
          flexShrink: 0,
        }}
      >
        <text style={{ fontSize: 12, color: palette.textMuted }}>Cancel</text>
      </div>
    </div>
  )
}
