import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  findRanges,
  isTerminal,
  useGpuix,
  useWindowSize,
  type HighlightSpec,
  type KeyEvent,
  type PublicInstance,
} from '@gpuix/react'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { InitialModeOption, ThemeName } from './args.ts'
import {
  countLines,
  countMarkdownWords,
  detectLanguage,
  formatBytes,
  formatDisplayPath,
  isBinaryExtension,
  isBinaryFile,
  loadDocument,
  saveDocument,
  type LoadedDocument,
} from './file.ts'
import { parseMarkdownLink } from './markdown-blocks.ts'
import { getPalette } from './theme.ts'
import { HeaderBar, type ViewMode } from './components/HeaderBar.tsx'
import { FindBar } from './components/FindBar.tsx'
import { PromptBar, type PromptKind } from './components/PromptBar.tsx'
import { ShortcutBar } from './components/ShortcutBar.tsx'
import { HelpModal } from './components/HelpModal.tsx'
import { EditorPane } from './components/EditorPane.tsx'
import {
  CodePane,
  DiffPane,
  MarkdownPane,
  type ScrollController,
} from './components/DocumentViews.tsx'

export interface NanoxAppProps {
  initialDoc: LoadedDocument
  initialMode?: InitialModeOption
  initialLine?: number | null
  initialTheme?: ThemeName
  initialShowLineNumbers?: boolean
  readOnly?: boolean
  languageOverride?: string | null
  windowKeyHandlerRef?: React.MutableRefObject<((event: KeyEvent) => void) | null>
  onQuit?: () => void
  onTitleChange?: (title: string) => void
}

export function resolveInitialMode(
  doc: LoadedDocument,
  requested: InitialModeOption,
  readOnly: boolean,
): ViewMode {
  if (requested === 'edit' && !readOnly) return 'edit'
  if (requested === 'split' && !readOnly) return 'split'
  if (requested === 'source') return 'code'
  if (requested === 'view') {
    if (doc.kind === 'markdown') return 'rendered'
    if (doc.kind === 'diff') return 'diff'
    return 'code'
  }
  // Auto mode: brand-new empty files open directly in edit mode (just like nano)
  if (doc.isNewFile && doc.content.length === 0 && !readOnly) {
    return doc.kind === 'markdown' ? 'split' : 'edit'
  }
  if (doc.kind === 'markdown') return 'rendered'
  if (doc.kind === 'diff') return 'diff'
  return 'code'
}

export function NanoxApp({
  initialDoc,
  initialMode = 'auto',
  initialLine = null,
  initialTheme = 'dark',
  initialShowLineNumbers = true,
  readOnly = false,
  languageOverride = null,
  windowKeyHandlerRef,
  onQuit,
  onTitleChange,
}: NanoxAppProps) {
  const { renderer } = useGpuix()
  const windowSize = useWindowSize()
  const compact = windowSize.width < 740

  const [doc, setDoc] = useState<LoadedDocument>(initialDoc)
  const [docVersion, setDocVersion] = useState(0)
  const [backStack, setBackStack] = useState<string[]>([])
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null)
  const [content, setContent] = useState<string>(initialDoc.content)
  const [savedContent, setSavedContent] = useState<string>(initialDoc.content)
  const [mode, setMode] = useState<ViewMode>(() =>
    resolveInitialMode(initialDoc, initialMode, readOnly),
  )
  const [themeName, setThemeName] = useState<ThemeName>(initialTheme)
  const [showLineNumbers, setShowLineNumbers] = useState<boolean>(initialShowLineNumbers)
  const [currentLine, setCurrentLine] = useState<number | null>(initialLine)

  // Search & Replace state
  const [findOpen, setFindOpen] = useState(false)
  const [showReplace, setShowReplace] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [replaceValue, setReplaceValue] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [activeMatch, setActiveMatch] = useState(0)
  const [nativeMatchCount, setNativeMatchCount] = useState<number | null>(null)

  // Prompt & overlays
  const [promptKind, setPromptKind] = useState<PromptKind | null>(null)
  const [promptValue, setPromptValue] = useState('')
  const [exitAfterSave, setExitAfterSave] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [collapsedDiffPaths, setCollapsedDiffPaths] = useState<string[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const rootRef = useRef<PublicInstance | null>(null)
  const editorScrollRef = useRef<PublicInstance | null>(null)
  const paneControllerRef = useRef<ScrollController | null>(null)
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastKeystrokeIdRef = useRef<number | undefined>(undefined)

  const palette = useMemo(() => getPalette(themeName), [themeName])
  const modified = content !== savedContent
  const deferredContent = useDeferredValue(content)
  const deferredFindQuery = useDeferredValue(findQuery)
  const previewContent = content.length >= 30_000 ? deferredContent : content
  const activeFindQuery = content.length >= 30_000 ? deferredFindQuery : findQuery
  const lineCount = useMemo(() => countLines(content), [content])
  const wordCount = useMemo(
    () => (doc.kind === 'markdown' ? countMarkdownWords(content) : 0),
    [content, doc.kind],
  )
  const sizeLabel = useMemo(
    () => formatBytes(Buffer.byteLength(content, 'utf8')),
    [content],
  )

  const flashStatus = useCallback((msg: string, durationMs = 3000) => {
    setStatusMessage(msg)
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    statusTimerRef.current = setTimeout(() => {
      setStatusMessage(null)
    }, durationMs)
  }, [])

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    }
  }, [])

  useEffect(() => {
    const title = `${modified ? '● ' : ''}${doc.displayName} — nanox`
    onTitleChange?.(title)
    if (!isTerminal()) {
      renderer?.setWindowTitle?.(title)
    }
  }, [doc.displayName, modified, onTitleChange, renderer])

  // Compute match lines from source text for accurate navigation & replace
  const contentMatches = useMemo(() => {
    if (!findOpen || !activeFindQuery)
      return [] as Array<{ line: number; start: number; end: number }>
    const lines = content.split('\n')
    const results: Array<{ line: number; start: number; end: number }> = []
    let offset = 0
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i]!
      const ranges = findRanges({
        text: lineText,
        query: activeFindQuery,
        caseSensitive,
        wholeWord,
      })
      for (const [s, e] of ranges) {
        results.push({ line: i + 1, start: offset + s, end: offset + e })
      }
      offset += lineText.length + 1
    }
    return results
  }, [content, findOpen, activeFindQuery, caseSensitive, wholeWord])

  const totalMatches =
    mode === 'rendered' || mode === 'diff'
      ? (nativeMatchCount ?? contentMatches.length)
      : contentMatches.length

  useEffect(() => {
    if (totalMatches === 0) {
      setActiveMatch(0)
    } else if (activeMatch >= totalMatches) {
      setActiveMatch(0)
    }
  }, [totalMatches, activeMatch])

  const highlightSpec: HighlightSpec | null = useMemo(() => {
    if (!findOpen || !activeFindQuery) return null
    return {
      query: activeFindQuery,
      caseSensitive,
      wholeWord,
      activeIndex: activeMatch,
      color: palette.highlightColor,
      activeColor: palette.highlightActiveColor,
      radius: 3,
    }
  }, [
    findOpen,
    activeFindQuery,
    caseSensitive,
    wholeWord,
    activeMatch,
    palette.highlightColor,
    palette.highlightActiveColor,
  ])

  const scrollToLine = useCallback(
    (lineNum: number, announce = true) => {
      const clamped = Math.max(1, Math.min(lineCount, lineNum))
      setCurrentLine(clamped)
      paneControllerRef.current?.scrollToLine(clamped)
      if (announce) {
        flashStatus(`[ Line ${clamped} of ${lineCount} ]`)
      }
    },
    [lineCount, flashStatus],
  )

  // Jump to initial +LINE once mounted
  const didInitialJumpRef = useRef(false)
  useEffect(() => {
    if (initialLine && !didInitialJumpRef.current) {
      didInitialJumpRef.current = true
      const timer = setTimeout(() => {
        scrollToLine(initialLine, true)
      }, 30)
      return () => clearTimeout(timer)
    }
  }, [initialLine, scrollToLine])

  // Apply pending #anchor jump after navigating to a markdown file
  useEffect(() => {
    if (!pendingAnchor) return
    const timer = setTimeout(() => {
      const jumped = paneControllerRef.current?.scrollToAnchor?.(pendingAnchor)
      if (jumped) {
        flashStatus(`[ #${pendingAnchor} ]`)
      }
      setPendingAnchor(null)
    }, 30)
    return () => clearTimeout(timer)
  }, [pendingAnchor, docVersion, flashStatus])

  const focusRoot = useCallback(() => {
    if (rootRef.current && renderer?.focusElement) {
      renderer.focusElement(rootRef.current.id)
    }
  }, [renderer])

  const performExit = useCallback(() => {
    if (onQuit) {
      onQuit()
    } else {
      process.exit(0)
    }
  }, [onQuit])

  const performSaveToPath = useCallback(
    (targetPath: string, thenExit = false) => {
      if (readOnly) {
        flashStatus('[ Read-only mode ]')
        return
      }
      const trimmed = targetPath.trim()
      if (!trimmed) {
        flashStatus('[ Cancelled: no filename ]')
        return
      }
      try {
        const result = saveDocument(trimmed, content)
        const detected = detectLanguage(result.absPath, content, languageOverride)
        const nextDoc: LoadedDocument = {
          filePath: result.absPath,
          displayName: result.absPath.split('/').pop() ?? trimmed,
          displayPath: formatDisplayPath(result.absPath),
          content,
          isNewFile: false,
          language: detected.lang,
          languageLabel: detected.label,
          kind: detected.kind,
        }
        setDoc(nextDoc)
        setSavedContent(content)
        setPromptKind(null)
        setExitAfterSave(false)
        flashStatus(`[ Wrote ${result.lines} lines to ${nextDoc.displayName} ]`)
        if (thenExit) {
          performExit()
        }
      } catch (err) {
        flashStatus(`[ Save failed: ${err instanceof Error ? err.message : String(err)} ]`, 5000)
      }
    },
    [readOnly, content, languageOverride, flashStatus, performExit],
  )

  const openPath = useCallback(
    (
      targetPath: string,
      options?: { pushHistory?: boolean; anchor?: string | null },
    ) => {
      const trimmed = targetPath.trim()
      if (!trimmed) {
        setPromptKind(null)
        return
      }
      try {
        const loaded = loadDocument(trimmed, languageOverride)
        if (options?.pushHistory && doc.filePath && doc.filePath !== loaded.filePath) {
          const prevPath = doc.filePath
          setBackStack((prev) => [...prev.slice(-19), prevPath])
        }
        setDoc(loaded)
        setDocVersion((v) => v + 1)
        setContent(loaded.content)
        setSavedContent(loaded.content)
        setMode(resolveInitialMode(loaded, 'auto', readOnly))
        setCurrentLine(null)
        setPromptKind(null)
        setFindOpen(false)
        setCollapsedDiffPaths([])
        setPendingAnchor(options?.anchor ?? null)
        flashStatus(
          loaded.isNewFile
            ? `[ New file: ${loaded.displayName} ]`
            : `[ Opened ${loaded.displayName} (${countLines(loaded.content)} lines) ]`,
        )
      } catch (err) {
        flashStatus(`[ Open failed: ${err instanceof Error ? err.message : String(err)} ]`, 5000)
      }
    },
    [doc.filePath, languageOverride, readOnly, flashStatus],
  )

  const handleGoBack = useCallback(() => {
    if (backStack.length === 0) return
    if (modified) {
      flashStatus('[ Save or discard changes before going back ]')
      return
    }
    const prevPath = backStack[backStack.length - 1]!
    setBackStack((prev) => prev.slice(0, -1))
    openPath(prevPath, { pushHistory: false })
  }, [backStack, modified, flashStatus, openPath])

  const handleRequestSave = useCallback(
    (quick = false) => {
      if (readOnly) {
        flashStatus('[ Read-only mode ]')
        return
      }
      if (quick && doc.filePath) {
        performSaveToPath(doc.filePath, false)
        return
      }
      setHelpOpen(false)
      setFindOpen(false)
      setExitAfterSave(false)
      setPromptKind('save')
      setPromptValue(doc.filePath ?? '')
    },
    [readOnly, doc.filePath, performSaveToPath, flashStatus],
  )

  const handleRequestExit = useCallback(() => {
    if (!modified) {
      performExit()
      return
    }
    setHelpOpen(false)
    setFindOpen(false)
    setPromptKind('confirm-exit')
  }, [modified, performExit])

  const handleToggleEdit = useCallback(() => {
    if (readOnly) {
      flashStatus('[ Read-only mode ]')
      return
    }
    setMode((prev) => {
      if (prev === 'edit') {
        if (doc.kind === 'markdown') return 'rendered'
        if (doc.kind === 'diff') return 'diff'
        return 'code'
      }
      return 'edit'
    })
  }, [readOnly, doc.kind, flashStatus])

  const handleToggleSplit = useCallback(() => {
    if (readOnly) {
      flashStatus('[ Read-only mode ]')
      return
    }
    setMode((prev) => {
      if (prev === 'split') {
        return doc.kind === 'markdown' ? 'rendered' : 'code'
      }
      return 'split'
    })
  }, [readOnly, doc.kind, flashStatus])

  const handleToggleMarkdownView = useCallback(() => {
    if (doc.kind !== 'markdown') return
    setMode((prev) => (prev === 'rendered' ? 'code' : 'rendered'))
  }, [doc.kind])

  const handleOpenFind = useCallback(
    (withReplace = false) => {
      setHelpOpen(false)
      setPromptKind(null)
      setFindOpen(true)
      setShowReplace(withReplace && !readOnly)
    },
    [readOnly],
  )

  const handleCloseFind = useCallback(() => {
    setFindOpen(false)
    setShowReplace(false)
    focusRoot()
  }, [focusRoot])

  const handleNextMatch = useCallback(() => {
    if (totalMatches === 0) return
    const next = (activeMatch + 1) % totalMatches
    setActiveMatch(next)
    const hit = contentMatches[next]
    if (hit && mode !== 'diff') {
      scrollToLine(hit.line, false)
    }
  }, [totalMatches, activeMatch, contentMatches, mode, scrollToLine])

  const handlePrevMatch = useCallback(() => {
    if (totalMatches === 0) return
    const prev = (activeMatch - 1 + totalMatches) % totalMatches
    setActiveMatch(prev)
    const hit = contentMatches[prev]
    if (hit && mode !== 'diff') {
      scrollToLine(hit.line, false)
    }
  }, [totalMatches, activeMatch, contentMatches, mode, scrollToLine])

  const handleReplaceNext = useCallback(() => {
    if (readOnly || !findQuery || contentMatches.length === 0) return
    const idx = Math.min(activeMatch, contentMatches.length - 1)
    const target = contentMatches[idx]
    if (!target) return
    const nextContent =
      content.slice(0, target.start) + replaceValue + content.slice(target.end)
    setContent(nextContent)
    flashStatus('[ Replaced 1 occurrence ]')
  }, [readOnly, findQuery, contentMatches, activeMatch, content, replaceValue, flashStatus])

  const handleReplaceAll = useCallback(() => {
    if (readOnly || !findQuery || contentMatches.length === 0) return
    let result = ''
    let cursor = 0
    for (const m of contentMatches) {
      result += content.slice(cursor, m.start) + replaceValue
      cursor = m.end
    }
    result += content.slice(cursor)
    const count = contentMatches.length
    setContent(result)
    flashStatus(`[ Replaced ${count} occurrence${count === 1 ? '' : 's'} ]`)
  }, [readOnly, findQuery, contentMatches, content, replaceValue, flashStatus])

  const handlePromptSubmit = useCallback(() => {
    if (promptKind === 'save') {
      performSaveToPath(promptValue, exitAfterSave)
    } else if (promptKind === 'goto') {
      const parsed = Number.parseInt(promptValue.trim(), 10)
      setPromptKind(null)
      if (Number.isFinite(parsed) && parsed > 0) {
        scrollToLine(parsed, true)
      } else {
        flashStatus('[ Invalid line number ]')
      }
      focusRoot()
    } else if (promptKind === 'open') {
      openPath(promptValue, { pushHistory: true })
      focusRoot()
    }
  }, [
    promptKind,
    promptValue,
    exitAfterSave,
    performSaveToPath,
    scrollToLine,
    flashStatus,
    openPath,
    focusRoot,
  ])

  const handleConfirmExitYes = useCallback(() => {
    if (doc.filePath) {
      performSaveToPath(doc.filePath, true)
    } else {
      setExitAfterSave(true)
      setPromptKind('save')
      setPromptValue('')
    }
  }, [doc.filePath, performSaveToPath])

  const handleLinkClick = useCallback(
    (url: string) => {
      if (url.startsWith('http://') || url.startsWith('https://')) {
        flashStatus(`[ Opening ${url} ]`)
        try {
          const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open'
          const child = spawn(cmd, [url], { detached: true, stdio: 'ignore' })
          child.unref()
        } catch {
          flashStatus(`[ Link: ${url} ]`)
        }
        return
      }

      const { pathPart, anchor } = parseMarkdownLink(url)

      // Same-document heading anchor (`#section`)
      if (!pathPart && anchor) {
        const jumped = paneControllerRef.current?.scrollToAnchor?.(anchor)
        flashStatus(jumped ? `[ #${anchor} ]` : `[ Section not found: #${anchor} ]`)
        return
      }

      // Relative file link inside markdown (`AGENTS.md`, `docs/macos.md#build`, `My%20Guide.md`)
      if (pathPart && doc.filePath) {
        let decodedPath = pathPart
        try {
          decodedPath = decodeURIComponent(pathPart)
        } catch {
          // Keep raw path if percent-encoding is malformed
        }
        const candidate = resolve(dirname(doc.filePath), decodedPath)
        if (existsSync(candidate)) {
          if (isBinaryExtension(candidate) || isBinaryFile(candidate)) {
            flashStatus(`[ Opening ${decodedPath} externally ]`)
            try {
              const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open'
              const child = spawn(cmd, [candidate], { detached: true, stdio: 'ignore' })
              child.unref()
            } catch {
              flashStatus(`[ Binary file: ${decodedPath} ]`)
            }
            return
          }
          if (modified) {
            flashStatus('[ Save changes before following file link ]')
          } else {
            openPath(candidate, { pushHistory: true, anchor })
          }
          return
        }
      }

      flashStatus(`[ Link: ${url} ]`)
    },
    [doc.filePath, modified, openPath, flashStatus],
  )

  const handleDiffLineClick = useCallback(
    (info: string) => flashStatus(`[ ${info} ]`),
    [flashStatus],
  )

  const handleKeyDown = useCallback(
    (event: KeyEvent) => {
      if (
        event.keystrokeId !== undefined &&
        lastKeystrokeIdRef.current === event.keystrokeId
      ) {
        return
      }
      lastKeystrokeIdRef.current = event.keystrokeId

      const key = (event.key ?? '').toLowerCase()
      const ctrl = Boolean(event.modifiers?.ctrl)
      const cmd = Boolean(event.modifiers?.cmd)
      const alt = Boolean(event.modifiers?.alt)
      const shift = Boolean(event.modifiers?.shift)

      // Confirm-exit prompt shortcuts (Y / N / Esc)
      if (promptKind === 'confirm-exit') {
        if (key === 'y' || key === 'enter') {
          event.preventDefault()
          handleConfirmExitYes()
          return
        }
        if (key === 'n') {
          event.preventDefault()
          performExit()
          return
        }
        if (key === 'escape' || key === 'c') {
          event.preventDefault()
          setPromptKind(null)
          flashStatus('[ Cancelled ]')
          focusRoot()
          return
        }
        return
      }

      // Escape closes active overlays in priority order
      if (key === 'escape') {
        if (helpOpen) {
          setHelpOpen(false)
          focusRoot()
          return
        }
        if (promptKind !== null) {
          setPromptKind(null)
          setExitAfterSave(false)
          flashStatus('[ Cancelled ]')
          focusRoot()
          return
        }
        if (findOpen) {
          handleCloseFind()
          return
        }
        return
      }

      // Global nano & desktop shortcuts
      if ((ctrl && key === 'x') || (cmd && key === 'q')) {
        event.preventDefault()
        handleRequestExit()
        return
      }
      if (ctrl && key === 'o') {
        event.preventDefault()
        handleRequestSave(false)
        return
      }
      if (cmd && key === 's') {
        event.preventDefault()
        handleRequestSave(true)
        return
      }
      if ((ctrl && key === 'w') || (cmd && key === 'f')) {
        event.preventDefault()
        handleOpenFind(false)
        return
      }
      if ((ctrl && key === '\\') || (alt && key === 'r')) {
        event.preventDefault()
        handleOpenFind(true)
        return
      }
      if (
        (ctrl && (key === '_' || key === '-' || key === '/')) ||
        (cmd && key === 'g')
      ) {
        event.preventDefault()
        setHelpOpen(false)
        setFindOpen(false)
        setPromptKind('goto')
        setPromptValue('')
        return
      }
      if ((ctrl && key === 'r') || (cmd && key === 'o')) {
        event.preventDefault()
        setHelpOpen(false)
        setFindOpen(false)
        setPromptKind('open')
        setPromptValue(doc.filePath ? dirname(doc.filePath) + '/' : '')
        return
      }
      if ((alt && key === 'left') || (cmd && key === '[')) {
        event.preventDefault()
        handleGoBack()
        return
      }
      if (ctrl && key === 'g') {
        event.preventDefault()
        setHelpOpen((v) => !v)
        return
      }
      if (ctrl && key === 'e') {
        event.preventDefault()
        handleToggleEdit()
        return
      }
      if (ctrl && key === 'p') {
        event.preventDefault()
        handleToggleSplit()
        return
      }
      if (ctrl && key === 'm') {
        event.preventDefault()
        handleToggleMarkdownView()
        return
      }
      if (ctrl && key === 't') {
        event.preventDefault()
        setThemeName((t) => (t === 'dark' ? 'light' : 'dark'))
        return
      }
      if (ctrl && key === 'n') {
        event.preventDefault()
        setShowLineNumbers((v) => !v)
        return
      }

      // Classic nano paging (^V next page, ^Y prev page) & navigation in view modes
      const inViewMode = mode !== 'edit' && mode !== 'split'
      const noOverlay = !findOpen && promptKind === null && !helpOpen

      if (inViewMode && noOverlay) {
        if (
          (ctrl && key === 'v') ||
          key === 'pagedown' ||
          (!ctrl && !cmd && !alt && key === 'space')
        ) {
          event.preventDefault()
          paneControllerRef.current?.scrollPage(1, windowSize.height)
          return
        }
        if ((ctrl && key === 'y') || key === 'pageup') {
          event.preventDefault()
          paneControllerRef.current?.scrollPage(-1, windowSize.height)
          return
        }

        if (!ctrl && !cmd && !alt) {
          if (key === 'down' || key === 'j') {
            event.preventDefault()
            paneControllerRef.current?.scrollByLines(2)
            return
          }
          if (key === 'up' || key === 'k') {
            event.preventDefault()
            paneControllerRef.current?.scrollByLines(-2)
            return
          }
          if (key === 'home' || (key === 'g' && !shift)) {
            event.preventDefault()
            paneControllerRef.current?.scrollToTop()
            return
          }
          if (key === 'end' || (key === 'g' && shift)) {
            event.preventDefault()
            paneControllerRef.current?.scrollToBottom()
            return
          }
          if (key === 'b' || key === 'backspace') {
            if (backStack.length > 0) {
              event.preventDefault()
              handleGoBack()
            }
            return
          }
          if (key === '/') {
            event.preventDefault()
            handleOpenFind(false)
            return
          }
          if (key === ':' || (shift && key === ';')) {
            event.preventDefault()
            setPromptKind('goto')
            setPromptValue('')
            return
          }
          if (key === '?' || (shift && key === '/')) {
            event.preventDefault()
            setHelpOpen(true)
            return
          }
          if (key === 'e' || key === 'i') {
            event.preventDefault()
            handleToggleEdit()
            return
          }
          if (key === 's') {
            event.preventDefault()
            handleToggleSplit()
            return
          }
          if (key === 'l') {
            event.preventDefault()
            setShowLineNumbers((v) => !v)
            return
          }
          if (key === 'q') {
            event.preventDefault()
            handleRequestExit()
            return
          }
        }
      }
    },
    [
      promptKind,
      helpOpen,
      findOpen,
      mode,
      windowSize.height,
      doc.filePath,
      backStack.length,
      handleConfirmExitYes,
      performExit,
      flashStatus,
      focusRoot,
      handleCloseFind,
      handleRequestExit,
      handleRequestSave,
      handleOpenFind,
      handleGoBack,
      handleToggleEdit,
      handleToggleSplit,
      handleToggleMarkdownView,
    ],
  )

  useEffect(() => {
    if (windowKeyHandlerRef) {
      windowKeyHandlerRef.current = handleKeyDown
    }
    return () => {
      if (windowKeyHandlerRef) {
        windowKeyHandlerRef.current = null
      }
    }
  }, [windowKeyHandlerRef, handleKeyDown])

  const handleToggleDiffFile = useCallback((path: string) => {
    setCollapsedDiffPaths((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    )
  }, [])

  const docKey = `${doc.filePath ?? 'untitled'}:${docVersion}`

  return (
    <div
      ref={rootRef}
      testId="nanox-root"
      autoFocus={mode !== 'edit' && mode !== 'split'}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onFileDrop={(e) => {
        const first = e.paths?.[0]
        if (!first) return
        if (modified) {
          flashStatus('[ Save or discard changes before opening dropped file ]')
          return
        }
        openPath(first, { pushHistory: true })
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        position: 'relative',
        backgroundColor: palette.canvasBg,
      }}
    >
      <HeaderBar
        palette={palette}
        displayName={doc.displayName}
        displayPath={doc.displayPath}
        languageLabel={doc.languageLabel}
        kind={doc.kind}
        mode={mode}
        modified={modified}
        isNewFile={doc.isNewFile}
        readOnly={readOnly}
        lineCount={lineCount}
        wordCount={wordCount}
        sizeLabel={sizeLabel}
        currentLine={currentLine}
        compact={compact}
        canGoBack={backStack.length > 0}
        onGoBack={handleGoBack}
        onSelectMode={setMode}
        onToggleTheme={() => setThemeName((t) => (t === 'dark' ? 'light' : 'dark'))}
        onToggleLineNumbers={() => setShowLineNumbers((v) => !v)}
        showLineNumbers={showLineNumbers}
        onOpenFind={() => handleOpenFind(false)}
        onSave={() => handleRequestSave(true)}
      />

      {findOpen && (
        <FindBar
          palette={palette}
          query={findQuery}
          replaceValue={replaceValue}
          showReplace={showReplace}
          canReplace={!readOnly}
          caseSensitive={caseSensitive}
          wholeWord={wholeWord}
          activeIndex={activeMatch}
          totalMatches={totalMatches}
          onQueryChange={(q) => {
            setFindQuery(q)
            setActiveMatch(0)
            if (!q) setNativeMatchCount(null)
          }}
          onReplaceValueChange={setReplaceValue}
          onToggleReplace={() => setShowReplace((v) => !v)}
          onToggleCaseSensitive={() => {
            setCaseSensitive((v) => !v)
            setActiveMatch(0)
          }}
          onToggleWholeWord={() => {
            setWholeWord((v) => !v)
            setActiveMatch(0)
          }}
          onNext={handleNextMatch}
          onPrevious={handlePrevMatch}
          onReplaceNext={handleReplaceNext}
          onReplaceAll={handleReplaceAll}
          onClose={handleCloseFind}
        />
      )}

      {/* Main document surface */}
      <div
        testId="workspace"
        style={{
          display: 'flex',
          flexDirection: 'row',
          flexGrow: 1,
          minWidth: 0,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {mode === 'code' && (
          <CodePane
            key={docKey}
            palette={palette}
            code={content}
            language={doc.language}
            filePath={doc.filePath}
            showLineNumbers={showLineNumbers}
            readOnly={readOnly}
            highlight={highlightSpec}
            onHighlight={setNativeMatchCount}
            controllerRef={paneControllerRef}
          />
        )}

        {mode === 'rendered' && (
          <MarkdownPane
            key={docKey}
            palette={palette}
            source={content}
            highlight={highlightSpec}
            compact={compact}
            onLinkClick={handleLinkClick}
            onMatchCountChange={setNativeMatchCount}
            controllerRef={paneControllerRef}
          />
        )}

        {mode === 'diff' && (
          <DiffPane
            key={docKey}
            palette={palette}
            patch={content}
            collapsedPaths={collapsedDiffPaths}
            highlight={highlightSpec}
            onHighlight={setNativeMatchCount}
            onToggleFile={handleToggleDiffFile}
            onLineClick={handleDiffLineClick}
          />
        )}

        {mode === 'edit' && (
          <EditorPane
            key={docKey}
            palette={palette}
            value={content}
            readOnly={readOnly}
            isMarkdown={doc.kind === 'markdown'}
            centered={doc.kind === 'markdown'}
            scrollRef={editorScrollRef}
            autoFocus={!findOpen && promptKind === null && !helpOpen}
            onChange={setContent}
          />
        )}

        {mode === 'split' && (
          <div
            testId="split-view"
            style={{
              display: 'flex',
              flexDirection: 'row',
              flexGrow: 1,
              minWidth: 0,
              minHeight: 0,
            }}
          >
            {/* Left pane: Editor */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                flexGrow: 1,
                flexBasis: 0,
                minWidth: 0,
                minHeight: 0,
                borderRightWidth: 1,
                borderColor: palette.borderStrong,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 5,
                  paddingBottom: 5,
                  paddingLeft: 12,
                  paddingRight: 12,
                  backgroundColor: palette.chromeBg,
                  borderBottomWidth: 1,
                  borderColor: palette.border,
                  userSelect: 'none',
                  flexShrink: 0,
                }}
              >
                <text style={{ fontSize: 10.5, fontWeight: 600, color: palette.textMuted }}>
                  EDITOR
                </text>
                <text style={{ fontSize: 10.5, color: palette.textFaint, whiteSpace: 'nowrap' }}>
                  {`${lineCount} lines`}
                </text>
              </div>
              <EditorPane
                key={docKey}
                palette={palette}
                value={content}
                readOnly={readOnly}
                isMarkdown={doc.kind === 'markdown'}
                centered={false}
                scrollRef={editorScrollRef}
                autoFocus={!findOpen && promptKind === null && !helpOpen}
                onChange={setContent}
              />
            </div>

            {/* Right pane: Live Preview */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                flexGrow: 1,
                flexBasis: 0,
                minWidth: 0,
                minHeight: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 5,
                  paddingBottom: 5,
                  paddingLeft: 12,
                  paddingRight: 12,
                  backgroundColor: palette.chromeBg,
                  borderBottomWidth: 1,
                  borderColor: palette.border,
                  userSelect: 'none',
                  flexShrink: 0,
                }}
              >
                <text style={{ fontSize: 10.5, fontWeight: 600, color: palette.accentText }}>
                  {doc.kind === 'markdown' ? 'LIVE MARKDOWN PREVIEW' : 'SYNTAX PREVIEW'}
                </text>
                <text style={{ fontSize: 10.5, color: palette.textFaint }}>
                  {doc.languageLabel}
                </text>
              </div>
              {doc.kind === 'markdown' ? (
                <MarkdownPane
                  key={docKey}
                  palette={palette}
                  source={previewContent}
                  highlight={highlightSpec}
                  compact
                  onLinkClick={handleLinkClick}
                  onMatchCountChange={setNativeMatchCount}
                  controllerRef={paneControllerRef}
                />
              ) : (
                <CodePane
                  key={docKey}
                  palette={palette}
                  code={previewContent}
                  language={doc.language}
                  filePath={doc.filePath}
                  showLineNumbers={showLineNumbers}
                  highlight={highlightSpec}
                  onHighlight={setNativeMatchCount}
                  controllerRef={paneControllerRef}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {promptKind !== null && (
        <PromptBar
          palette={palette}
          kind={promptKind}
          value={promptValue}
          lineCount={lineCount}
          onChange={setPromptValue}
          onSubmit={handlePromptSubmit}
          onConfirmYes={handleConfirmExitYes}
          onConfirmNo={performExit}
          onCancel={() => {
            setPromptKind(null)
            setExitAfterSave(false)
            flashStatus('[ Cancelled ]')
            focusRoot()
          }}
        />
      )}

      <ShortcutBar
        palette={palette}
        mode={mode}
        readOnly={readOnly}
        compact={compact}
        statusMessage={statusMessage}
        onHelp={() => setHelpOpen((v) => !v)}
        onWriteOut={() => handleRequestSave(false)}
        onWhereIs={() => handleOpenFind(false)}
        onToggleEdit={handleToggleEdit}
        onToggleSplit={handleToggleSplit}
        onGoToLine={() => {
          setHelpOpen(false)
          setFindOpen(false)
          setPromptKind('goto')
          setPromptValue('')
        }}
        onOpenFile={() => {
          setHelpOpen(false)
          setFindOpen(false)
          setPromptKind('open')
          setPromptValue(doc.filePath ? dirname(doc.filePath) + '/' : '')
        }}
        onExit={handleRequestExit}
      />

      {helpOpen && (
        <HelpModal
          palette={palette}
          onClose={() => {
            setHelpOpen(false)
            focusRoot()
          }}
        />
      )}
    </div>
  )
}
