import React from 'react'
import { isTerminal } from '@gpuix/react'
import type { DocumentKind } from '../file.ts'
import type { NanoxPalette } from '../theme.ts'

export type ViewMode = 'rendered' | 'code' | 'diff' | 'split' | 'edit'

export interface HeaderBarProps {
  palette: NanoxPalette
  displayName: string
  displayPath: string
  languageLabel: string
  kind: DocumentKind
  mode: ViewMode
  modified: boolean
  isNewFile: boolean
  readOnly: boolean
  lineCount: number
  wordCount: number
  sizeLabel: string
  currentLine: number | null
  compact: boolean
  canGoBack: boolean
  onGoBack: () => void
  onSelectMode: (mode: ViewMode) => void
  onToggleTheme: () => void
  onToggleLineNumbers: () => void
  showLineNumbers: boolean
  onOpenFind: () => void
  onSave: () => void
}

interface ModeTab {
  id: ViewMode
  label: string
}

export function getAvailableModes(kind: DocumentKind, readOnly: boolean): ModeTab[] {
  if (kind === 'markdown') {
    const base: ModeTab[] = [
      { id: 'rendered', label: 'Rendered' },
      { id: 'code', label: 'Source' },
    ]
    if (!readOnly) {
      base.push({ id: 'split', label: 'Split' }, { id: 'edit', label: 'Edit' })
    }
    return base
  }
  if (kind === 'diff') {
    const base: ModeTab[] = [
      { id: 'diff', label: 'Diff' },
      { id: 'code', label: 'Source' },
    ]
    if (!readOnly) {
      base.push({ id: 'edit', label: 'Edit' })
    }
    return base
  }
  const base: ModeTab[] = [{ id: 'code', label: 'Code' }]
  if (!readOnly) {
    base.push({ id: 'split', label: 'Split' }, { id: 'edit', label: 'Edit' })
  }
  return base
}

export function HeaderBar({
  palette,
  displayName,
  displayPath,
  languageLabel,
  kind,
  mode,
  modified,
  isNewFile,
  readOnly,
  lineCount,
  wordCount,
  sizeLabel,
  currentLine,
  compact,
  canGoBack,
  onGoBack,
  onSelectMode,
  onToggleTheme,
  onToggleLineNumbers,
  showLineNumbers,
  onOpenFind,
  onSave,
}: HeaderBarProps) {
  const macDesktopWindow = process.platform === 'darwin' && !isTerminal()
  const tabs = getAvailableModes(kind, readOnly)
  const showPathSubtitle = !compact && displayPath !== displayName

  return (
    <div
      testId="header-bar"
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 42,
        paddingLeft: macDesktopWindow ? 80 : 14,
        paddingRight: 14,
        gap: 12,
        backgroundColor: palette.chromeBg,
        borderBottomWidth: 1,
        borderColor: palette.border,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      {/* Left: brand + file identity */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          minWidth: 0,
          flexShrink: 1,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            paddingTop: 3,
            paddingBottom: 3,
            paddingLeft: 8,
            paddingRight: 8,
            borderRadius: 6,
            backgroundColor: palette.accentBg,
            borderWidth: 1,
            borderColor: palette.accentBorder,
            flexShrink: 0,
          }}
        >
          <text
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              color: palette.accentText,
            }}
          >
            nanox
          </text>
        </div>

        {canGoBack && (
          <div
            testId="header-back-btn"
            role="button"
            aria-label="Go back to previous file"
            onClick={onGoBack}
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              paddingTop: 3,
              paddingBottom: 3,
              paddingLeft: 8,
              paddingRight: 8,
              borderRadius: 6,
              backgroundColor: palette.surfaceBg,
              borderWidth: 1,
              borderColor: palette.border,
              cursor: 'pointer',
              flexShrink: 0,
              hover: { backgroundColor: palette.surfaceHover },
            }}
          >
            <text style={{ fontSize: 11.5, color: palette.textMuted }}>← Back</text>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            minWidth: 0,
            flexShrink: 1,
          }}
        >
          <text
            testId="header-filename"
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: palette.text,
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
            }}
          >
            {displayName}
          </text>

          {showPathSubtitle && (
            <text
              style={{
                fontSize: 11.5,
                color: palette.textFaint,
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
              }}
            >
              {displayPath}
            </text>
          )}

          {modified && (
            <div
              testId="modified-badge"
              onClick={onSave}
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingTop: 2,
                paddingBottom: 2,
                paddingLeft: 7,
                paddingRight: 7,
                borderRadius: 99,
                backgroundColor: palette.accentBg,
                borderWidth: 1,
                borderColor: palette.accentBorder,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  backgroundColor: palette.dirty,
                }}
              />
              <text style={{ fontSize: 10.5, fontWeight: 600, color: palette.dirty }}>
                Modified
              </text>
            </div>
          )}

          {!modified && isNewFile && (
            <div
              style={{
                paddingTop: 2,
                paddingBottom: 2,
                paddingLeft: 7,
                paddingRight: 7,
                borderRadius: 99,
                backgroundColor: palette.surfaceActive,
                flexShrink: 0,
              }}
            >
              <text style={{ fontSize: 10.5, color: palette.textMuted }}>New File</text>
            </div>
          )}

          {readOnly && (
            <div
              style={{
                paddingTop: 2,
                paddingBottom: 2,
                paddingLeft: 7,
                paddingRight: 7,
                borderRadius: 99,
                backgroundColor: palette.surfaceActive,
                flexShrink: 0,
              }}
            >
              <text style={{ fontSize: 10.5, color: palette.textMuted }}>Read-Only</text>
            </div>
          )}
        </div>
      </div>

      {/* Right: mode switcher + metadata + quick toggles */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          flexShrink: 0,
        }}
      >
        {/* Segmented mode switcher */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            padding: 3,
            borderRadius: 8,
            backgroundColor: palette.surfaceBg,
            borderWidth: 1,
            borderColor: palette.border,
          }}
        >
          {tabs.map((tab) => {
            const active = mode === tab.id
            return (
              <div
                key={tab.id}
                testId={`mode-${tab.id}`}
                role="button"
                aria-label={`Switch to ${tab.label} mode`}
                aria-selected={active}
                onClick={() => onSelectMode(tab.id)}
                style={{
                  paddingTop: 3,
                  paddingBottom: 3,
                  paddingLeft: 9,
                  paddingRight: 9,
                  borderRadius: 5,
                  cursor: 'pointer',
                  backgroundColor: active ? palette.surfaceActive : 'transparent',
                  hover: {
                    backgroundColor: active ? palette.surfaceActive : palette.surfaceHover,
                  },
                }}
              >
                <text
                  style={{
                    fontSize: 11.5,
                    fontWeight: active ? 600 : 400,
                    color: active ? palette.text : palette.textMuted,
                  }}
                >
                  {tab.label}
                </text>
              </div>
            )
          })}
        </div>

        {/* Language & file stats */}
        {!compact && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div
              style={{
                paddingTop: 3,
                paddingBottom: 3,
                paddingLeft: 8,
                paddingRight: 8,
                borderRadius: 6,
                backgroundColor: palette.surfaceBg,
                borderWidth: 1,
                borderColor: palette.border,
              }}
            >
              <text
                testId="header-lang"
                style={{ fontSize: 11, fontWeight: 500, color: palette.textMuted }}
              >
                {languageLabel}
              </text>
            </div>

            <text
              testId="header-stats"
              style={{ fontSize: 11, color: palette.textFaint }}
            >
              {currentLine !== null
                ? `Ln ${currentLine}/${lineCount} · ${sizeLabel}`
                : kind === 'markdown'
                  ? `${wordCount.toLocaleString()} words · ${lineCount} ln`
                  : `${lineCount} ln · ${sizeLabel}`}
            </text>
          </div>
        )}

        {/* Quick actions */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
          }}
        >
          {(mode === 'code' || (mode === 'split' && kind !== 'markdown')) && (
            <div
              testId="toggle-linenumbers"
              role="button"
              aria-label="Toggle line numbers"
              onClick={onToggleLineNumbers}
              style={{
                paddingTop: 4,
                paddingBottom: 4,
                paddingLeft: 7,
                paddingRight: 7,
                borderRadius: 6,
                cursor: 'pointer',
                backgroundColor: showLineNumbers ? palette.surfaceActive : 'transparent',
                hover: { backgroundColor: palette.surfaceHover },
              }}
            >
              <text
                style={{
                  fontSize: 11,
                  color: showLineNumbers ? palette.text : palette.textFaint,
                }}
              >
                #
              </text>
            </div>
          )}

          <div
            testId="open-find-btn"
            role="button"
            aria-label="Find in file"
            onClick={onOpenFind}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 8,
              paddingRight: 8,
              borderRadius: 6,
              cursor: 'pointer',
              backgroundColor: 'transparent',
              hover: { backgroundColor: palette.surfaceHover },
            }}
          >
            <text style={{ fontSize: 11, color: palette.textMuted }}>Find</text>
          </div>

          <div
            testId="toggle-theme-btn"
            role="button"
            aria-label="Toggle color theme"
            onClick={onToggleTheme}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 8,
              paddingRight: 8,
              borderRadius: 6,
              cursor: 'pointer',
              backgroundColor: 'transparent',
              hover: { backgroundColor: palette.surfaceHover },
            }}
          >
            <text style={{ fontSize: 11, color: palette.textMuted }}>
              {palette.name === 'dark' ? 'Light' : 'Dark'}
            </text>
          </div>
        </div>
      </div>
    </div>
  )
}
