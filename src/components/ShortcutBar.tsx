import React from 'react'
import type { NanoxPalette } from '../theme.ts'
import type { ViewMode } from './HeaderBar.tsx'

export interface ShortcutItem {
  id: string
  keys: string
  label: string
  onPress: () => void
  active?: boolean
}

export interface ShortcutBarProps {
  palette: NanoxPalette
  mode: ViewMode
  readOnly: boolean
  compact: boolean
  statusMessage: string | null
  onHelp: () => void
  onWriteOut: () => void
  onWhereIs: () => void
  onToggleEdit: () => void
  onToggleSplit: () => void
  onGoToLine: () => void
  onOpenFile: () => void
  onExit: () => void
}

export function ShortcutBar({
  palette,
  mode,
  readOnly,
  compact,
  statusMessage,
  onHelp,
  onWriteOut,
  onWhereIs,
  onToggleEdit,
  onToggleSplit,
  onGoToLine,
  onOpenFile,
  onExit,
}: ShortcutBarProps) {
  const isEditing = mode === 'edit' || mode === 'split'

  const items: ShortcutItem[] = [
    { id: 'help', keys: '^G', label: 'Help', onPress: onHelp },
    ...(!readOnly
      ? [{ id: 'save', keys: '^O', label: 'Write Out', onPress: onWriteOut }]
      : []),
    { id: 'find', keys: '^W', label: 'Where Is', onPress: onWhereIs },
    ...(!readOnly
      ? [
          {
            id: 'edit',
            keys: '^E',
            label: isEditing ? 'View' : 'Edit',
            onPress: onToggleEdit,
            active: mode === 'edit',
          },
          {
            id: 'split',
            keys: '^P',
            label: 'Split',
            onPress: onToggleSplit,
            active: mode === 'split',
          },
        ]
      : []),
    { id: 'goto', keys: '^_', label: 'Go To Line', onPress: onGoToLine },
    ...(!compact ? [{ id: 'open', keys: '^R', label: 'Open File', onPress: onOpenFile }] : []),
    { id: 'exit', keys: '^X', label: 'Exit', onPress: onExit },
  ]

  return (
    <div
      testId="shortcut-bar"
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 7,
        paddingBottom: 7,
        paddingLeft: 12,
        paddingRight: 12,
        gap: 10,
        backgroundColor: palette.chromeBg,
        borderTopWidth: 1,
        borderColor: palette.border,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          minWidth: 0,
        }}
      >
        {items.map((item) => (
          <div
            key={item.id}
            testId={`shortcut-${item.id}`}
            role="button"
            aria-label={`${item.label} (${item.keys})`}
            onClick={item.onPress}
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingTop: 2,
              paddingBottom: 2,
              paddingLeft: 5,
              paddingRight: 7,
              borderRadius: 6,
              cursor: 'pointer',
              backgroundColor: item.active ? palette.accentBg : 'transparent',
              hover: { backgroundColor: palette.surfaceHover },
            }}
          >
            <div
              style={{
                paddingTop: 1,
                paddingBottom: 1,
                paddingLeft: 5,
                paddingRight: 5,
                borderRadius: 4,
                backgroundColor: item.active ? palette.accent : palette.keycapBg,
                borderWidth: 1,
                borderColor: item.active ? palette.accent : palette.keycapBorder,
              }}
            >
              <text
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: item.active ? palette.primaryOnAccent : palette.keycapText,
                }}
              >
                {item.keys}
              </text>
            </div>
            <text
              style={{
                fontSize: 11.5,
                color: item.active ? palette.accentText : palette.textMuted,
              }}
            >
              {item.label}
            </text>
          </div>
        ))}
      </div>

      {statusMessage && (
        <div
          testId="status-message"
          style={{
            paddingTop: 2,
            paddingBottom: 2,
            paddingLeft: 8,
            paddingRight: 8,
            borderRadius: 5,
            backgroundColor: palette.surfaceBg,
            borderWidth: 1,
            borderColor: palette.border,
            flexShrink: 0,
          }}
        >
          <text style={{ fontSize: 11, color: palette.text }}>{statusMessage}</text>
        </div>
      )}
    </div>
  )
}
