import React from 'react'
import { NANOX_VERSION } from '../args.ts'
import type { NanoxPalette } from '../theme.ts'

export interface HelpModalProps {
  palette: NanoxPalette
  onClose: () => void
}

interface ShortcutGroup {
  title: string
  rows: Array<[string, string]>
}

const GROUPS: ShortcutGroup[] = [
  {
    title: 'Nano Core',
    rows: [
      ['^X / Cmd+Q', 'Exit (prompts if modified)'],
      ['^O / Cmd+S', 'Write Out / Save file'],
      ['^W / Cmd+F', 'Where Is (search highlights)'],
      ['^\\ / Alt+R', 'Find & Replace'],
      ['^_ / Cmd+G', 'Go To Line number'],
      ['^R / Cmd+O', 'Open another file'],
      ['^G / ?', 'Toggle this help sheet'],
    ],
  },
  {
    title: 'View & Display',
    rows: [
      ['^E / e / i', 'Toggle Edit / View mode'],
      ['^P / s', 'Toggle Split live preview'],
      ['^M', 'Toggle Markdown Rendered / Source'],
      ['^N / l', 'Toggle line numbers'],
      ['^T', 'Toggle Dark / Light studio theme'],
      ['Drag + Cmd+C', 'Copy selected text anywhere'],
    ],
  },
  {
    title: 'Navigation (View Mode)',
    rows: [
      ['↑ / ↓  or  k / j', 'Scroll up / down'],
      ['^Y / ^V  or  PgUp / PgDn', 'Previous / Next page'],
      ['Home / End  or  g / G', 'Jump to top / bottom'],
      ['/  or  :', 'Quick Find / Go To Line'],
      ['q', 'Quick Exit'],
    ],
  },
]

export function HelpModal({ palette, onClose }: HelpModalProps) {
  return (
    <div
      testId="help-modal-backdrop"
      onClick={onClose}
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: palette.modalBackdrop,
        userSelect: 'none',
      }}
    >
      <div
        testId="help-modal"
        onClick={(e) => {
          // Clicking inside the dialog does not dismiss it
          void e
        }}
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: 640,
          maxHeight: '100%',
          borderRadius: 12,
          backgroundColor: palette.chromeBg,
          borderWidth: 1,
          borderColor: palette.borderStrong,
          overflow: 'hidden',
        }}
      >
        {/* Title row */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 14,
            paddingBottom: 14,
            paddingLeft: 18,
            paddingRight: 18,
            borderBottomWidth: 1,
            borderColor: palette.border,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <text style={{ fontSize: 14.5, fontWeight: 700, color: palette.text }}>
              nanox Shortcuts
            </text>
            <text style={{ fontSize: 11.5, color: palette.textFaint }}>
              {`v${NANOX_VERSION} · GPUIX Terminal`}
            </text>
          </div>
          <div
            testId="help-close-btn"
            role="button"
            onClick={onClose}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 9,
              paddingRight: 9,
              borderRadius: 6,
              cursor: 'pointer',
              backgroundColor: palette.surfaceBg,
              borderWidth: 1,
              borderColor: palette.border,
              hover: { backgroundColor: palette.surfaceHover },
            }}
          >
            <text style={{ fontSize: 11.5, color: palette.textMuted }}>Esc</text>
          </div>
        </div>

        {/* Body */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            padding: 16,
            overflowY: 'scroll',
            scrollbarColor: palette.scrollbar,
            scrollbarWidth: 6,
          }}
        >
          {GROUPS.map((group) => (
            <div
              key={group.title}
              style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
            >
              <text
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: palette.accentText,
                }}
              >
                {group.title.toUpperCase()}
              </text>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  borderRadius: 8,
                  backgroundColor: palette.surfaceBg,
                  borderWidth: 1,
                  borderColor: palette.border,
                  overflow: 'hidden',
                }}
              >
                {group.rows.map(([keys, desc], idx) => (
                  <div
                    key={keys}
                    style={{
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 5,
                      paddingBottom: 5,
                      paddingLeft: 12,
                      paddingRight: 12,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderColor: palette.border,
                    }}
                  >
                    <text style={{ fontSize: 11.5, fontWeight: 600, color: palette.keycapText }}>
                      {keys}
                    </text>
                    <text style={{ fontSize: 11.5, color: palette.textMuted }}>{desc}</text>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
