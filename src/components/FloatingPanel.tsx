import { AlertTriangle, FilePlus2, NotebookPen, Plus } from 'lucide-react'
import {
  Resizable,
  type Enable,
  type HandleClassName,
  type HandleStyles,
  type ResizeCallback,
  type ResizeStartCallback,
} from 're-resizable'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react'
import type { PanelState } from '../content/panelBus'
import type { SelectionDetails } from '../utils/textFragment'
import { useDraggable } from '../hooks/useDraggable'
import type { UseNotesResult } from '../hooks/useNotes'
import type { NoteFilter, PanelPosition, PanelSize, PanelView } from '../types/note'
import { cx } from '../utils/cx'
import { filterNotes } from '../utils/noteUtils'
import {
  clampPosition,
  defaultPanelPosition,
  getPanelSize,
  getResizeLimits,
  resizePanelPosition,
  type ResizeLimits,
} from '../utils/position'
import { NoteEditor } from './NoteEditor'
import { BUBBLE_SIZE, MinimizedBubble } from './MinimizedBubble'
import { NoteList } from './NoteList'
import { PanelHeader } from './PanelHeader'
import { SaveStatus } from './SaveStatus'
import { ThemeToggle } from './ThemeToggle'

interface FloatingPanelProps {
  store: UseNotesResult
  panelState: PanelState
  getPageSelection: () => SelectionDetails
  onClose: () => void
}

interface ToastState {
  key: number
  text: string
}

const FAB_COMPACT_WIDTH = 360
const FAB_COMPACT_HEIGHT = 380

const RESIZE_ENABLE: Enable = {
  top: true,
  right: true,
  bottom: true,
  left: true,
  topRight: true,
  bottomRight: true,
  bottomLeft: true,
  topLeft: true,
}

const RESIZE_HANDLE_CLASSES: HandleClassName = {
  top: 'keep-notes-resize-handle keep-notes-resize-top',
  right: 'keep-notes-resize-handle keep-notes-resize-right',
  bottom: 'keep-notes-resize-handle keep-notes-resize-bottom',
  left: 'keep-notes-resize-handle keep-notes-resize-left',
  topRight: 'keep-notes-resize-handle keep-notes-resize-top-right',
  bottomRight:
    'keep-notes-resize-handle keep-notes-resize-bottom-right keep-notes-resize-grip text-ink-400 dark:text-ink-500',
  bottomLeft: 'keep-notes-resize-handle keep-notes-resize-bottom-left',
  topLeft: 'keep-notes-resize-handle keep-notes-resize-top-left',
}

const RESIZE_HANDLE_STYLES: HandleStyles = {
  top: { top: 0, left: 14, right: 14, width: 'auto', height: 8 },
  right: { right: 0, top: 14, bottom: 14, left: undefined, width: 8, height: 'auto' },
  bottom: { bottom: 0, left: 14, right: 14, top: undefined, width: 'auto', height: 8 },
  left: { left: 0, top: 14, bottom: 14, width: 8, height: 'auto' },
  topLeft: { top: 0, left: 0, width: 18, height: 18 },
  topRight: { top: 0, right: 0, width: 18, height: 18 },
  bottomLeft: { bottom: 0, left: 0, width: 18, height: 18 },
  bottomRight: { bottom: 0, right: 0, width: 18, height: 18 },
}

const PANEL_ACCESSIBILITY_PROPS: Record<string, unknown> = {
  role: 'dialog',
  'aria-modal': 'false',
  'aria-label': 'Keep Notes',
  tabIndex: -1,
  'data-keep-notes-panel': '',
}

function EmptyState({
  hasNotes,
  onCreate,
  onBrowse,
}: Readonly<{
  hasNotes: boolean
  onCreate: () => void
  onBrowse: () => void
}>) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-500/10 dark:text-brand-300">
        <NotebookPen size={22} strokeWidth={1.8} aria-hidden="true" />
      </div>
      <h2 className="mt-3 text-[14px] font-semibold tracking-[-0.01em] text-ink-800 dark:text-ink-100">
        {hasNotes ? 'No note selected' : 'A quiet place for your thoughts'}
      </h2>
      <p className="mt-1 max-w-[230px] text-[11.5px] leading-relaxed text-ink-400 dark:text-ink-500">
        {hasNotes
          ? 'Pick a note from your list or start a fresh one.'
          : 'Capture an idea while you read. Everything stays on this device.'}
      </p>
      <button
        type="button"
        onClick={hasNotes ? onBrowse : onCreate}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-[11.5px] font-medium text-white outline-none transition-colors hover:bg-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/70 focus-visible:ring-offset-2 dark:bg-brand-500 dark:hover:bg-brand-400 dark:focus-visible:ring-offset-ink-900"
      >
        <FilePlus2 size={13} strokeWidth={2.2} aria-hidden="true" />
        {hasNotes ? 'Browse notes' : 'Create your first note'}
      </button>
    </div>
  )
}

function usePanelKeydown({
  panelRef,
  confirmDeleteId,
  handleClose,
  handleCreate,
  handleCancelDelete,
}: Readonly<{
  panelRef: RefObject<HTMLElement | null>
  confirmDeleteId: string | null
  handleClose: () => void
  handleCreate: () => void
  handleCancelDelete: () => void
}>) {
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return

    const handlePanelKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        handleCreate()
        return
      }

      if (event.key !== 'Escape') return

      if (confirmDeleteId) {
        event.preventDefault()
        handleCancelDelete()
        return
      }

      const origin = event.target
      if (
        origin instanceof HTMLElement &&
        (origin.tagName === 'INPUT' ||
          origin.tagName === 'TEXTAREA' ||
          origin.isContentEditable ||
          origin.hasAttribute('contenteditable'))
      ) {
        event.preventDefault()
        origin.blur()
        panel.focus({ preventScroll: true })
        return
      }

      event.preventDefault()
      handleClose()
    }

    panel.addEventListener('keydown', handlePanelKeyDown)
    return () => panel.removeEventListener('keydown', handlePanelKeyDown)
  }, [confirmDeleteId, handleCancelDelete, handleClose, handleCreate, panelRef])

  useEffect(() => {
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const panel = panelRef.current
      if (!panel || event.composedPath().includes(panel)) return

      const active = document.activeElement
      if (active === document.body || active === null) {
        event.preventDefault()
        handleClose()
      }
    }

    globalThis.addEventListener('keydown', handleWindowKeyDown)
    return () => globalThis.removeEventListener('keydown', handleWindowKeyDown)
  }, [handleClose, panelRef])
}

interface NoteCountInput {
  view: PanelView
  query: string
  listFilter: NoteFilter
  total: number
  shown: number
}

// The tab filter outlives the list view, so only narrow the count while the list is showing.
function getNoteCountLabel({ view, query, listFilter, total, shown }: NoteCountInput): string {
  const narrowed = view === 'list' && (query.length > 0 || listFilter === 'pinned')
  const count = narrowed ? `${shown} of ${total}` : `${total}`
  return `${count} ${total === 1 ? 'note' : 'notes'}`
}

interface PanelResizeProps {
  minWidth?: number
  maxWidth?: number
  minHeight?: number
  maxHeight?: number
  enable?: Enable | false
}

function getResizeProps(minimized: boolean, limits: ResizeLimits): PanelResizeProps {
  if (minimized) return { enable: false }
  return {
    minWidth: limits.minWidth,
    maxWidth: limits.maxWidth,
    minHeight: limits.minHeight,
    maxHeight: limits.maxHeight,
    enable: RESIZE_ENABLE,
  }
}

function resolveInitialPosition(
  saved: PanelPosition | null | undefined,
  size: PanelSize
): PanelPosition {
  const { innerWidth, innerHeight } = globalThis
  return saved
    ? clampPosition(saved, size.width, size.height, innerWidth, innerHeight)
    : defaultPanelPosition(innerWidth, innerHeight, size.width, size.height)
}

function sizeFromDelta(start: PanelSize, delta: { width: number; height: number }): PanelSize {
  return {
    width: Math.max(1, Math.round(start.width + delta.width)),
    height: Math.max(1, Math.round(start.height + delta.height)),
  }
}

function hasSelectedText(selection: { text?: string } | string): boolean {
  const text = typeof selection === 'string' ? selection : (selection.text ?? '')
  return text.trim().length > 0
}

function getPanelClassName(minimized: boolean, busy: boolean): string {
  return cx(
    'keep-notes-panel fixed z-[2147483647] flex animate-keep-notes-in flex-col overflow-hidden text-ink-900 outline-none dark:text-ink-100',
    minimized ? 'keep-notes-bubble rounded-full' : 'keep-notes-glass rounded-[14px] border',
    busy && 'select-none'
  )
}

function LoadErrorBanner({ message, onRetry }: Readonly<{ message: string; onRetry: () => void }>) {
  return (
    <div className="mx-3 mt-2 flex items-start gap-2 rounded-lg border border-accent-200 bg-accent-50 px-2.5 py-2 text-[11px] leading-snug text-accent-800 dark:border-accent-500/30 dark:bg-accent-500/10 dark:text-accent-200">
      <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {message}{' '}
        <button
          type="button"
          onClick={onRetry}
          className="font-semibold underline decoration-accent-500/50 underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-accent-500/60"
        >
          Retry
        </button>
      </div>
    </div>
  )
}

interface NewNoteFabProps {
  compact: boolean
  onCreate: () => void
}

function NewNoteFab({ compact, onCreate }: Readonly<NewNoteFabProps>) {
  return (
    <button
      type="button"
      onClick={onCreate}
      title="New note (Ctrl/Cmd + Enter)"
      aria-label="New note"
      className={cx(
        'absolute z-10 inline-flex items-center rounded-full bg-accent-400 font-bold text-ink-950 ring-1 ring-accent-600/40 outline-none transition-all hover:-translate-y-0.5 hover:bg-accent-300 focus-visible:ring-2 focus-visible:ring-accent-500/70 focus-visible:ring-offset-2 active:translate-y-0 dark:focus-visible:ring-offset-ink-900',
        compact
          ? 'bottom-11 right-3 h-9 gap-1.5 px-4 text-[12px] shadow-[0_4px_12px_rgba(6,141,157,0.45)]'
          : 'bottom-12 right-4 h-12 gap-2 px-6 text-[14px] shadow-[0_6px_16px_rgba(6,141,157,0.4)] hover:shadow-[0_8px_20px_rgba(6,141,157,0.5)]'
      )}
    >
      <Plus size={compact ? 16 : 20} strokeWidth={2.8} aria-hidden="true" />
      New Note
    </button>
  )
}

interface PanelFooterProps {
  showSaveStatus: boolean
  saveState: ComponentProps<typeof SaveStatus>['state']
  saveError: ComponentProps<typeof SaveStatus>['error']
  noteCountLabel: string
  theme: ComponentProps<typeof ThemeToggle>['theme']
  showNewNoteButton: boolean
  onRetrySave: () => void
  onThemeChange: ComponentProps<typeof ThemeToggle>['onChange']
  onCreate: () => void
}

function PanelFooter({
  showSaveStatus,
  saveState,
  saveError,
  noteCountLabel,
  theme,
  showNewNoteButton,
  onRetrySave,
  onThemeChange,
  onCreate,
}: Readonly<PanelFooterProps>) {
  return (
    <footer className="flex h-9 shrink-0 items-center justify-between gap-2 border-t border-ink-200/80 px-3 dark:border-ink-800">
      <div className="min-w-0">
        {showSaveStatus ? (
          <SaveStatus state={saveState} error={saveError} onRetry={onRetrySave} />
        ) : (
          <span className="text-[10.5px] text-ink-400 dark:text-ink-500">{noteCountLabel}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <ThemeToggle theme={theme} onChange={onThemeChange} />
        {showNewNoteButton && (
          <button
            type="button"
            onClick={onCreate}
            title="New note (Ctrl/Cmd + Enter)"
            className="inline-flex h-6 items-center gap-1 rounded-md bg-accent-400 px-2 text-[11px] font-semibold text-ink-900 outline-none transition-colors hover:bg-accent-300 focus-visible:ring-2 focus-visible:ring-accent-500/70"
          >
            <Plus size={12} strokeWidth={2.4} aria-hidden="true" />
            New Note
          </button>
        )}
      </div>
    </footer>
  )
}

export function FloatingPanel({
  store,
  panelState,
  getPageSelection,
  onClose,
}: Readonly<FloatingPanelProps>) {
  const {
    notes,
    selectedNote,
    selectedId,
    settings,
    saveState,
    saveError,
    loadError,
    createNote,
    deleteNote,
    selectNote,
    updateContent,
    updateTitle,
    setPinned,
    setTheme,
    setMinimized,
    setPanelPosition,
    setPanelSize,
    retrySave,
    flushAll,
    reload,
    refreshing,
    refresh,
  } = store

  const [view, setView] = useState<PanelView>('list')
  const [query, setQuery] = useState('')
  const [listFilter, setListFilter] = useState<NoteFilter>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [editorFocusSignal, setEditorFocusSignal] = useState(0)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [isResizing, setIsResizing] = useState(false)
  const [preferredSize, setPreferredSize] = useState<PanelSize | null>(settings.panelSize)
  const [viewport, setViewport] = useState(() => ({
    width: globalThis.innerWidth,
    height: globalThis.innerHeight,
  }))

  const panelRef = useRef<HTMLElement | null>(null)
  const resizableRef = useRef<Resizable | null>(null)
  const resizeStartRef = useRef<{ position: PanelPosition; size: PanelSize } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const panelSize = useMemo(
    () => getPanelSize(viewport.width, viewport.height, preferredSize),
    [preferredSize, viewport.width, viewport.height]
  )

  const [initialPosition] = useState<PanelPosition>(() =>
    resolveInitialPosition(settings.panelPosition, panelSize)
  )

  const {
    position,
    isDragging,
    reclamp,
    getPosition,
    moveTo,
    commitPosition,
    headerDragProps,
  } = useDraggable({
    panelRef,
    initialPosition,
    onDragEnd: setPanelPosition,
  })

  const restLimits = useMemo(
    () => getResizeLimits('bottomRight', position, panelSize, viewport.width, viewport.height),
    [panelSize, position, viewport.height, viewport.width]
  )
  const [lockedLimits, setLockedLimits] = useState<ResizeLimits | null>(null)
  const resizeLimits = isResizing && lockedLimits ? lockedLimits : restLimits

  useLayoutEffect(() => {
    panelRef.current = resizableRef.current?.resizable ?? null
  }, [])

  const filteredNotes = useMemo(() => {
    const matches = filterNotes(notes, query)
    return listFilter === 'pinned' ? matches.filter((note) => note.pinned === true) : matches
  }, [listFilter, notes, query])
  const minimized = settings.panelMinimized

  const showToast = useCallback((text: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ key: Date.now(), text })
    toastTimer.current = setTimeout(() => setToast(null), 2400)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  useEffect(() => {
    if (view === 'list' && saveError) showToast(saveError)
  }, [saveError, showToast, view])

  useEffect(() => {
    const handleResize = () =>
      setViewport({ width: globalThis.innerWidth, height: globalThis.innerHeight })
    globalThis.addEventListener('resize', handleResize)
    return () => globalThis.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    if (!isResizing) reclamp()
  }, [isResizing, minimized, view, viewport.height, viewport.width, reclamp])

  const handleResizeStart = useCallback<ResizeStartCallback>(
    (event, direction, element) => {
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const startPosition = getPosition()
      const startSize = {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      }

      resizeStartRef.current = { position: startPosition, size: startSize }
      setLockedLimits(
        getResizeLimits(
          direction,
          startPosition,
          startSize,
          globalThis.innerWidth,
          globalThis.innerHeight
        )
      )
      setIsResizing(true)
    },
    [getPosition]
  )

  const handleResize = useCallback<ResizeCallback>(
    (_event, direction, _element, delta) => {
      const start = resizeStartRef.current
      if (!start) return

      const nextSize = sizeFromDelta(start.size, delta)
      setPreferredSize(nextSize)

      const nextPosition = resizePanelPosition(direction, start.position, start.size, nextSize)
      if (nextPosition.x !== start.position.x || nextPosition.y !== start.position.y) {
        moveTo(nextPosition)
      }
    },
    [moveTo]
  )

  const handleResizeStop = useCallback<ResizeCallback>(
    (_event, direction, _element, delta) => {
      const start = resizeStartRef.current
      resizeStartRef.current = null
      setIsResizing(false)
      if (!start) return

      const finalSize = sizeFromDelta(start.size, delta)
      setPreferredSize(finalSize)
      setPanelSize(finalSize)
      moveTo(resizePanelPosition(direction, start.position, start.size, finalSize))
      commitPosition()
    },
    [commitPosition, moveTo, setPanelSize]
  )

  const handleCreate = useCallback(() => {
    if (settings.panelMinimized) setMinimized(false)
    const id = createNote()
    if (!id) return
    setView('editor')
    setQuery('')
    setConfirmDeleteId(null)
    setEditorFocusSignal((value) => value + 1)
  }, [createNote, setMinimized, settings.panelMinimized])

  const handleSelect = useCallback(
    (id: string) => {
      selectNote(id)
      setView('editor')
      setQuery('')
      setConfirmDeleteId(null)
      setEditorFocusSignal((value) => value + 1)
    },
    [selectNote]
  )

  const handleToggleView = useCallback(() => {
    setConfirmDeleteId(null)
    if (view === 'list') {
      setView('editor')
      setEditorFocusSignal((value) => value + 1)
    } else {
      setView('list')
      setQuery('')
    }
  }, [view])

  const handleToggleMinimize = useCallback(() => {
    if (!settings.panelMinimized) void flushAll()
    setConfirmDeleteId(null)
    setMinimized(!settings.panelMinimized)
  }, [flushAll, setMinimized, settings.panelMinimized])

  const handleClose = useCallback(() => {
    setMinimized(false)
    void flushAll()
    onClose()
  }, [flushAll, onClose, setMinimized])

  const handleRefresh = useCallback(() => {
    void refresh().then((ok) => {
      showToast(ok ? 'Notes refreshed' : 'Could not refresh notes')
    })
  }, [refresh, showToast])

  const handleConfirmDelete = useCallback(
    (id: string) => {
      setConfirmDeleteId(null)
      void deleteNote(id)
    },
    [deleteNote]
  )

  useEffect(() => {
    if (panelState.focusToken <= 0) return
    if (settings.panelMinimized) setMinimized(false)
    if (hasSelectedText(getPageSelection() as { text?: string } | string)) return
    if (selectedNote) setEditorFocusSignal((value) => value + 1)
  }, [panelState.focusToken])

  const handleCancelDelete = useCallback(() => {
    setConfirmDeleteId(null)
  }, [])

  usePanelKeydown({
    panelRef,
    confirmDeleteId,
    handleClose,
    handleCreate,
    handleCancelDelete,
  })

  const noteCountLabel = getNoteCountLabel({
    view,
    query,
    listFilter,
    total: notes.length,
    shown: filteredNotes.length,
  })

  // Floating "New Note" pill on the list/empty screens; the editor keeps a compact footer button
  // so it never covers the text being written.
  const showFab = !minimized && (view === 'list' || !selectedNote)
  // Small panels get a smaller pill so it doesn't crowd the content.
  const compactFab = panelSize.width < FAB_COMPACT_WIDTH || panelSize.height < FAB_COMPACT_HEIGHT

  let panelContent: ReactNode
  if (view === 'list') {
    panelContent = (
      <NoteList
        notes={filteredNotes}
        totalCount={notes.length}
        query={query}
        filter={listFilter}
        selectedId={selectedId}
        confirmDeleteId={confirmDeleteId}
        onQueryChange={setQuery}
        onFilterChange={setListFilter}
        onSelect={handleSelect}
        onTogglePin={setPinned}
        onRequestDelete={setConfirmDeleteId}
        onCancelDelete={handleCancelDelete}
        onConfirmDelete={handleConfirmDelete}
      />
    )
  } else if (selectedNote) {
    panelContent = (
      <NoteEditor
        key={selectedNote.id}
        note={selectedNote}
        focusSignal={editorFocusSignal}
        getPageSelection={getPageSelection}
        onChangeContent={(content, marks) => updateContent(selectedNote.id, content, marks)}
        onChangeTitle={(title) => updateTitle(selectedNote.id, title)}
        onNotice={showToast}
      />
    )
  } else {
    panelContent = (
      <EmptyState
        hasNotes={notes.length > 0}
        onCreate={handleCreate}
        onBrowse={() => setView('list')}
      />
    )
  }

  const resizeProps = getResizeProps(minimized, resizeLimits)

  return (
    <Resizable
      {...PANEL_ACCESSIBILITY_PROPS}
      ref={resizableRef}
      as="section"
      size={{
        width: minimized ? BUBBLE_SIZE : panelSize.width,
        height: minimized ? BUBBLE_SIZE : panelSize.height,
      }}
      {...resizeProps}
      handleClasses={RESIZE_HANDLE_CLASSES}
      handleStyles={RESIZE_HANDLE_STYLES}
      onResizeStart={handleResizeStart}
      onResize={handleResize}
      onResizeStop={handleResizeStop}
      style={{
        position: 'fixed',
        left: position.x,
        top: position.y,
      }}
      className={getPanelClassName(minimized, isDragging || isResizing)}
    >
      {minimized ? (
        <MinimizedBubble
          isDragging={isDragging}
          dragProps={headerDragProps}
          onExpand={handleToggleMinimize}
        />
      ) : (
        <>
          <PanelHeader
            view={view}
            isDragging={isDragging}
            refreshing={refreshing}
            dragProps={headerDragProps}
            onToggleView={handleToggleView}
            onRefresh={handleRefresh}
            onToggleMinimize={handleToggleMinimize}
            onClose={handleClose}
          />

          <div className="flex min-h-0 flex-1 flex-col">
            {loadError && <LoadErrorBanner message={loadError} onRetry={() => void reload()} />}

            {panelContent}
          </div>

          {showFab && <NewNoteFab compact={compactFab} onCreate={handleCreate} />}

          <PanelFooter
            showSaveStatus={view === 'editor' && !!selectedNote}
            saveState={saveState}
            saveError={saveError}
            noteCountLabel={noteCountLabel}
            theme={settings.theme}
            showNewNoteButton={!showFab}
            onRetrySave={() => void retrySave()}
            onThemeChange={setTheme}
            onCreate={handleCreate}
          />
        </>
      )}

      {toast && !minimized && (
        <div
          key={toast.key}
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute bottom-12 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink-900/95 px-3 py-1.5 text-[11px] font-medium text-white shadow-lg animate-keep-notes-in dark:bg-ink-100 dark:text-ink-900"
        >
          {toast.text}
        </div>
      )}
    </Resizable>
  )
}
