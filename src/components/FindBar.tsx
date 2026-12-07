import React from 'react'
import type { NanoxPalette } from '../theme.ts'

export interface FindBarProps {
  palette: NanoxPalette
  query: string
  replaceValue: string
  showReplace: boolean
  canReplace: boolean
  caseSensitive: boolean
  wholeWord: boolean
  activeIndex: number
  totalMatches: number
  onQueryChange: (val: string) => void
  onReplaceValueChange: (val: string) => void
  onToggleReplace: () => void
  onToggleCaseSensitive: () => void
  onToggleWholeWord: () => void
  onNext: () => void
  onPrevious: () => void
  onReplaceNext: () => void
  onReplaceAll: () => void
  onClose: () => void
}

export function FindBar({
  palette,
  query,
  replaceValue,
  showReplace,
  canReplace,
  caseSensitive,
  wholeWord,
  activeIndex,
  totalMatches,
  onQueryChange,
  onReplaceValueChange,
  onToggleReplace,
  onToggleCaseSensitive,
  onToggleWholeWord,
  onNext,
  onPrevious,
  onReplaceNext,
  onReplaceAll,
  onClose,
}: FindBarProps) {
  const countLabel =
    query.length === 0
      ? ''
      : totalMatches === 0
        ? 'No matches'
        : `${Math.min(activeIndex + 1, totalMatches)} / ${totalMatches}`

  return (
    <div
      testId="find-bar"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        paddingTop: 8,
        paddingBottom: 8,
        paddingLeft: 14,
        paddingRight: 14,
        backgroundColor: palette.chromeBg,
        borderBottomWidth: 1,
        borderColor: palette.border,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      {/* Search row */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <text style={{ fontSize: 11.5, fontWeight: 600, color: palette.textMuted, width: 64 }}>
          Where Is
        </text>

        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            flexGrow: 1,
            minWidth: 0,
            maxWidth: 420,
            height: 28,
            paddingLeft: 10,
            paddingRight: 8,
            borderRadius: 6,
            backgroundColor: palette.surfaceBg,
            borderWidth: 1,
            borderColor: palette.borderStrong,
          }}
        >
          <input
            testId="find-input"
            autoFocus
            value={query}
            placeholder="Search text..."
            theme={palette.gpuix}
            onChange={(e) => onQueryChange(e.value ?? '')}
            onSubmit={onNext}
            onKeyDown={(e) => {
              if (e.key === 'escape') {
                e.stopPropagation()
                onClose()
              } else if (e.key === 'enter' && e.modifiers?.shift) {
                e.stopPropagation()
                onPrevious()
              }
            }}
            style={{
              flexGrow: 1,
              minWidth: 0,
              fontSize: 12.5,
              color: palette.text,
            }}
          />
          {countLabel.length > 0 && (
            <text
              testId="find-count"
              style={{
                fontSize: 11,
                color: totalMatches === 0 ? palette.danger : palette.textMuted,
                marginLeft: 8,
                flexShrink: 0,
              }}
            >
              {countLabel}
            </text>
          )}
        </div>

        {/* Case sensitive toggle */}
        <div
          testId="find-case-toggle"
          role="button"
          aria-label="Toggle case sensitive"
          onClick={onToggleCaseSensitive}
          style={{
            paddingTop: 4,
            paddingBottom: 4,
            paddingLeft: 7,
            paddingRight: 7,
            borderRadius: 5,
            cursor: 'pointer',
            backgroundColor: caseSensitive ? palette.accentBg : palette.surfaceBg,
            borderWidth: 1,
            borderColor: caseSensitive ? palette.accent : palette.border,
          }}
        >
          <text
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: caseSensitive ? palette.accentText : palette.textMuted,
            }}
          >
            Aa
          </text>
        </div>

        {/* Whole word toggle */}
        <div
          testId="find-word-toggle"
          role="button"
          aria-label="Toggle whole word"
          onClick={onToggleWholeWord}
          style={{
            paddingTop: 4,
            paddingBottom: 4,
            paddingLeft: 7,
            paddingRight: 7,
            borderRadius: 5,
            cursor: 'pointer',
            backgroundColor: wholeWord ? palette.accentBg : palette.surfaceBg,
            borderWidth: 1,
            borderColor: wholeWord ? palette.accent : palette.border,
          }}
        >
          <text
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: wholeWord ? palette.accentText : palette.textMuted,
            }}
          >
            W
          </text>
        </div>

        {/* Prev / Next */}
        <div
          testId="find-prev"
          role="button"
          aria-label="Previous match"
          onClick={onPrevious}
          style={{
            paddingTop: 4,
            paddingBottom: 4,
            paddingLeft: 8,
            paddingRight: 8,
            borderRadius: 5,
            cursor: 'pointer',
            backgroundColor: palette.surfaceBg,
            borderWidth: 1,
            borderColor: palette.border,
            hover: { backgroundColor: palette.surfaceHover },
          }}
        >
          <text style={{ fontSize: 11.5, color: palette.text }}>↑</text>
        </div>

        <div
          testId="find-next"
          role="button"
          aria-label="Next match"
          onClick={onNext}
          style={{
            paddingTop: 4,
            paddingBottom: 4,
            paddingLeft: 8,
            paddingRight: 8,
            borderRadius: 5,
            cursor: 'pointer',
            backgroundColor: palette.surfaceBg,
            borderWidth: 1,
            borderColor: palette.border,
            hover: { backgroundColor: palette.surfaceHover },
          }}
        >
          <text style={{ fontSize: 11.5, color: palette.text }}>↓</text>
        </div>

        {canReplace && (
          <div
            testId="find-replace-toggle"
            role="button"
            aria-label="Toggle replace"
            onClick={onToggleReplace}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 8,
              paddingRight: 8,
              borderRadius: 5,
              cursor: 'pointer',
              backgroundColor: showReplace ? palette.accentBg : palette.surfaceBg,
              borderWidth: 1,
              borderColor: showReplace ? palette.accent : palette.border,
            }}
          >
            <text
              style={{
                fontSize: 11,
                color: showReplace ? palette.accentText : palette.textMuted,
              }}
            >
              Replace
            </text>
          </div>
        )}

        <div
          testId="find-close"
          role="button"
          aria-label="Close find bar"
          onClick={onClose}
          style={{
            paddingTop: 4,
            paddingBottom: 4,
            paddingLeft: 8,
            paddingRight: 8,
            borderRadius: 5,
            cursor: 'pointer',
            backgroundColor: 'transparent',
            hover: { backgroundColor: palette.surfaceHover },
          }}
        >
          <text style={{ fontSize: 11.5, color: palette.textMuted }}>Esc</text>
        </div>
      </div>

      {/* Replace row */}
      {showReplace && canReplace && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <text style={{ fontSize: 11.5, fontWeight: 600, color: palette.textMuted, width: 64 }}>
            Replace
          </text>

          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              flexGrow: 1,
              minWidth: 0,
              maxWidth: 420,
              height: 28,
              paddingLeft: 10,
              paddingRight: 8,
              borderRadius: 6,
              backgroundColor: palette.surfaceBg,
              borderWidth: 1,
              borderColor: palette.borderStrong,
            }}
          >
            <input
              testId="replace-input"
              value={replaceValue}
              placeholder="Replace with..."
              theme={palette.gpuix}
              onChange={(e) => onReplaceValueChange(e.value ?? '')}
              onSubmit={onReplaceNext}
              onKeyDown={(e) => {
                if (e.key === 'escape') {
                  e.stopPropagation()
                  onClose()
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
            testId="replace-one-btn"
            role="button"
            aria-label="Replace next occurrence"
            onClick={onReplaceNext}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 10,
              paddingRight: 10,
              borderRadius: 5,
              cursor: 'pointer',
              backgroundColor: palette.surfaceBg,
              borderWidth: 1,
              borderColor: palette.border,
              hover: { backgroundColor: palette.surfaceHover },
            }}
          >
            <text style={{ fontSize: 11.5, color: palette.text }}>Replace</text>
          </div>

          <div
            testId="replace-all-btn"
            role="button"
            aria-label="Replace all occurrences"
            onClick={onReplaceAll}
            style={{
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 10,
              paddingRight: 10,
              borderRadius: 5,
              cursor: 'pointer',
              backgroundColor: palette.accentBg,
              borderWidth: 1,
              borderColor: palette.accent,
              hover: { backgroundColor: palette.surfaceActive },
            }}
          >
            <text style={{ fontSize: 11.5, fontWeight: 600, color: palette.accentText }}>
              Replace All
            </text>
          </div>
        </div>
      )}
    </div>
  )
}
