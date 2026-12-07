import type { GpuixTheme } from '@gpuix/react'
import type { ThemeName } from './args.ts'

export interface NanoxPalette {
  name: ThemeName
  canvasBg: string
  chromeBg: string
  navigationBg: string
  surfaceBg: string
  floatingBg: string
  inputBg: string
  surfaceHover: string
  surfaceActive: string
  border: string
  borderStrong: string
  text: string
  textSecondary: string
  textMuted: string
  textFaint: string
  accent: string
  accentHover: string
  accentBg: string
  accentBorder: string
  accentText: string
  primaryOnAccent: string
  keycapBg: string
  keycapBorder: string
  keycapText: string
  dirty: string
  success: string
  danger: string
  dangerBg: string
  scrollbar: string
  highlightColor: string
  highlightActiveColor: string
  gutterText: string
  gutterBg: string
  modalBackdrop: string
  fontSans: string
  fontMono: string
  gpuix: GpuixTheme
}

// Matches Object Studio's code-view.tsx & note-pane.tsx metrics
export const CODE_FONT_SIZE = 13
export const CODE_LINE_HEIGHT = 20
export const NOTE_SOURCE_FONT_SIZE = 15
export const NOTE_SOURCE_LINE_HEIGHT = 26
export const PAGE_MAX_WIDTH = 820

const IS_MAC = process.platform === 'darwin'
const DEFAULT_SANS_FONT = IS_MAC ? '.SystemUIFont' : 'DejaVu Sans'
const DEFAULT_MONO_FONT = IS_MAC ? 'Menlo' : 'DejaVu Sans Mono'

/**
 * Object Studio dark palette (`theme-palette.json` + `highlight.ts` + `inline-text.tsx`):
 * - Warm graphite surfaces (#1F1F20 / #232324 / #2B2B2C)
 * - Single warm amber accent (#E4AF78)
 * - Soft reading prose (#C7C7CC) vs crisp headings (#ECECEE)
 * - Syntax: GitHub Dark Default with violet keywords (#C3A6FF) and green strings (#A5D98C)
 */
export const DARK_PALETTE: NanoxPalette = {
  name: 'dark',
  canvasBg: '#1F1F20',
  chromeBg: '#232324',
  navigationBg: '#262627',
  surfaceBg: '#2B2B2C',
  floatingBg: '#2B2B2CFA',
  inputBg: '#333335',
  surfaceHover: '#FFFFFF0D',
  surfaceActive: '#FFFFFF14',
  border: '#FFFFFF10',
  borderStrong: '#FFFFFF24',
  text: '#ECECEE',
  textSecondary: '#C7C7CC',
  textMuted: '#A3A3AB',
  textFaint: '#6E6E78',
  accent: '#E4AF78',
  accentHover: '#F0C493',
  accentBg: '#E4AF781F',
  accentBorder: '#E4AF7852',
  accentText: '#E4AF78',
  primaryOnAccent: '#141416',
  keycapBg: '#2B2B2C',
  keycapBorder: '#FFFFFF1A',
  keycapText: '#ECECEE',
  dirty: '#E4AF78',
  success: '#A5D98C',
  danger: '#FF9292',
  dangerBg: '#40292E',
  scrollbar: '#FFFFFF26',
  highlightColor: '#E4AF7838',
  highlightActiveColor: '#E4AF788C',
  gutterText: '#6E6E78',
  gutterBg: '#1C1C1D',
  modalBackdrop: '#000000B8',
  fontSans: DEFAULT_SANS_FONT,
  fontMono: DEFAULT_MONO_FONT,
  gpuix: {
    appearance: 'dark',
    bg: '#1F1F20',
    border: '#FFFFFF14',
    text: '#C7C7CC',
    textMuted: '#A3A3AB',
    textFaint: '#6E6E78',
    textDim: '#585860',
    accent: '#E4AF78',
    caret: '#E4AF78',
    codeText: '#ECECEE',
    codeWash: '#FFFFFF0C',
    diffAdd: '#A5D98C',
    diffDel: '#FF9292',
    diffHunkBg: '#E4AF781A',
    fontSans: DEFAULT_SANS_FONT,
    fontMono: DEFAULT_MONO_FONT,
    syntax: {
      // GitHub Dark Default with Object Studio's signature violet keywords & green strings
      comment: '#8B949E',
      keyword: '#C3A6FF',
      string: '#A5D98C',
      stringSpecial: '#86C9D4',
      escape: '#E4AF78',
      number: '#79C0FF',
      boolean: '#79C0FF',
      typeName: '#FFA657',
      typeBuiltin: '#FFA657',
      constructor: '#FFA657',
      function: '#D2A8FF',
      functionBuiltin: '#79C0FF',
      macroName: '#C3A6FF',
      property: '#79C0FF',
      constant: '#79C0FF',
      variable: '#ECECEE',
      variableSpecial: '#E4AF78',
      parameter: '#C7C7CC',
      operator: '#C3A6FF',
      punctuation: '#A3A3AB',
      tag: '#A5D98C',
      attribute: '#79C0FF',
      label: '#E4AF78',
      invalid: '#FF9292',
    },
    metrics: {
      codeTextSize: CODE_FONT_SIZE,
      codeLineHeight: CODE_LINE_HEIGHT,
      codeGutterDigitWidth: 8,
      codeGutterPaddingRight: 16,
      codeGutterMinWidth: 38,
      mdTextSize: 16,
      mdLineHeight: 28,
      mdBlockGap: 18,
      mdHeadingSizes: [30, 24, 20, 18],
      mdHeadingLineHeights: [38, 30, 26, 24],
      mdTableCellPadding: 10,
      mdInlineCodeRadius: 5,
      mdCodePaddingX: 14,
      mdCodePaddingY: 14,
      mdCodeRadius: 8,
      mdCodeHeaderPaddingY: 6,
      mdCodeHeaderTextSize: 11,
      diffTextSize: 13,
      diffLineHeight: 20,
    },
  },
}

/**
 * Matching warm-paper Light counterpart to Object Studio's graphite theme.
 */
export const LIGHT_PALETTE: NanoxPalette = {
  name: 'light',
  canvasBg: '#F9F8F6',
  chromeBg: '#F1EFEA',
  navigationBg: '#ECE9E3',
  surfaceBg: '#FFFFFF',
  floatingBg: '#FFFFFFFA',
  inputBg: '#FFFFFF',
  surfaceHover: '#0000000A',
  surfaceActive: '#00000012',
  border: '#00000012',
  borderStrong: '#00000024',
  text: '#1C1C1E',
  textSecondary: '#3A3A40',
  textMuted: '#6E6E78',
  textFaint: '#9A9AA4',
  accent: '#B8742A',
  accentHover: '#9E611F',
  accentBg: '#B8742A1A',
  accentBorder: '#B8742A4A',
  accentText: '#9E611F',
  primaryOnAccent: '#FFFFFF',
  keycapBg: '#FFFFFF',
  keycapBorder: '#0000001E',
  keycapText: '#2C2C32',
  dirty: '#B8742A',
  success: '#2E7D32',
  danger: '#C62828',
  dangerBg: '#C6282818',
  scrollbar: '#00000024',
  highlightColor: '#E4AF7855',
  highlightActiveColor: '#D98A32AA',
  gutterText: '#9A9AA4',
  gutterBg: '#F4F2EE',
  modalBackdrop: '#14141666',
  fontSans: DEFAULT_SANS_FONT,
  fontMono: DEFAULT_MONO_FONT,
  gpuix: {
    appearance: 'light',
    bg: '#F9F8F6',
    border: '#00000014',
    text: '#3A3A40',
    textMuted: '#6E6E78',
    textFaint: '#9A9AA4',
    textDim: '#B6B6BE',
    accent: '#B8742A',
    caret: '#B8742A',
    codeText: '#1C1C1E',
    codeWash: '#00000008',
    diffAdd: '#2E7D32',
    diffDel: '#C62828',
    diffHunkBg: '#B8742A16',
    fontSans: DEFAULT_SANS_FONT,
    fontMono: DEFAULT_MONO_FONT,
    syntax: {
      comment: '#7A828E',
      keyword: '#6F42C1',
      string: '#2E7D32',
      stringSpecial: '#0F766E',
      escape: '#B8742A',
      number: '#0550AE',
      boolean: '#0550AE',
      typeName: '#953800',
      typeBuiltin: '#953800',
      constructor: '#953800',
      function: '#6639BA',
      functionBuiltin: '#0550AE',
      macroName: '#6F42C1',
      property: '#0550AE',
      constant: '#0550AE',
      variable: '#1C1C1E',
      variableSpecial: '#953800',
      parameter: '#3A3A40',
      operator: '#6F42C1',
      punctuation: '#6E6E78',
      tag: '#2E7D32',
      attribute: '#0550AE',
      label: '#953800',
      invalid: '#C62828',
    },
    metrics: {
      codeTextSize: CODE_FONT_SIZE,
      codeLineHeight: CODE_LINE_HEIGHT,
      codeGutterDigitWidth: 8,
      codeGutterPaddingRight: 16,
      codeGutterMinWidth: 38,
      mdTextSize: 16,
      mdLineHeight: 28,
      mdBlockGap: 18,
      mdHeadingSizes: [30, 24, 20, 18],
      mdHeadingLineHeights: [38, 30, 26, 24],
      mdTableCellPadding: 10,
      mdInlineCodeRadius: 5,
      mdCodePaddingX: 14,
      mdCodePaddingY: 14,
      mdCodeRadius: 8,
      mdCodeHeaderPaddingY: 6,
      mdCodeHeaderTextSize: 11,
      diffTextSize: 13,
      diffLineHeight: 20,
    },
  },
}

export function getPalette(theme: ThemeName): NanoxPalette {
  return theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE
}
