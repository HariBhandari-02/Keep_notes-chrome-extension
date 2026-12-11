import { createRoot } from 'react-dom/client'
import App from '../App'
import styles from '../styles/globals.css?inline'
import { MAX_PAGE_SELECTION_LENGTH } from '../utils/noteLimits'
import type { SelectionDetails } from '../utils/textFragment'
import { isExtensionContextValid, watchExtensionContext } from './extensionContext'
import { isolatePanelEvents } from './isolateEvents'
import { panelBus } from './panelBus'
import { isTrustedPanelSender, parsePanelMessage } from './panelMessages'
import { installTextFragmentArrival } from './scrollToTextFragment'

const ROOT_ID = 'keep-notes-extension-root'
const CONTENT_FLAG = '__keepNotesContentLoaded'
const MAX_Z_INDEX = '2147483647'
const HOST_STYLE = [
  'all: initial !important',
  'position: fixed !important',
  'inset: 0 !important',
  'display: block !important',
  `z-index: ${MAX_Z_INDEX} !important`,
  'pointer-events: none !important',
  'visibility: visible !important',
  'opacity: 1 !important',
  'color-scheme: normal !important',
].join('; ')

declare global {
  interface Window {
    __keepNotesContentLoaded?: boolean
  }
}

const CONTEXT_CHARS = 48

function readRangeText(range: Range): string {
  return range.toString().replaceAll(/\s+/g, ' ').trim()
}

function rangeContext(range: Range, direction: 'prefix' | 'suffix'): string {
  const container = range.commonAncestorContainer
  const element =
    container.nodeType === Node.ELEMENT_NODE
      ? (container as Element)
      : container.parentElement
  const block = element?.closest('p,li,dd,dt,td,th,h1,h2,h3,h4,h5,h6,blockquote,article,section,main,body') ?? element ?? document.body

  try {
    const ctx = range.cloneRange()
    if (direction === 'prefix') {
      ctx.setStart(block, 0)
      ctx.setEnd(range.startContainer, range.startOffset)
    } else {
      ctx.setStart(range.endContainer, range.endOffset)
      ctx.setEnd(block, block.childNodes.length)
    }
    const text = readRangeText(ctx)
    if (!text) return ''
    return direction === 'prefix' ? text.slice(-CONTEXT_CHARS) : text.slice(0, CONTEXT_CHARS)
  } catch {
    return ''
  }
}

export function getPageSelectionDetails(): SelectionDetails {
  const selection = globalThis.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return { text: '' }

  const range = selection.getRangeAt(0)
  const root = range.commonAncestorContainer.getRootNode()
  if (typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot) return { text: '' }

  const host = document.getElementById(ROOT_ID)
  if (host?.contains(range.commonAncestorContainer)) return { text: '' }

  const raw = selection.toString()
  const text = raw.length > MAX_PAGE_SELECTION_LENGTH ? raw.slice(0, MAX_PAGE_SELECTION_LENGTH) : raw
  if (!text.trim()) return { text: '' }

  return {
    text,
    prefix: rangeContext(range, 'prefix'),
    suffix: rangeContext(range, 'suffix'),
  }
}

export function getPageSelectionText(): string {
  return getPageSelectionDetails().text
}

function registerMessageHandler(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return

  const runtimeId = chrome.runtime.id
  chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    const parsed = parsePanelMessage(message)
    if (!parsed) {
      sendResponse({ ok: false, error: 'invalid_message' })
      return false
    }
    if (!isTrustedPanelSender(sender, runtimeId)) {
      sendResponse({ ok: false, error: 'unauthorized' })
      return false
    }

    if (parsed.type === 'PING') {
      sendResponse({ ok: true, visible: panelBus.getSnapshot().visible })
      return false
    }
    if (parsed.type === 'OPEN_PANEL') {
      panelBus.open()
      sendResponse({ ok: true })
      return false
    }
    if (parsed.type === 'TOGGLE_PANEL') {
      panelBus.toggle()
      sendResponse({ ok: true })
      return false
    }
    return false
  })
}

/** Mounts the panel into the page (once per page). Called from the WXT content entrypoint. */
export function mountPanel(): void {
  if (window[CONTENT_FLAG]) return
  window[CONTENT_FLAG] = true

  document.getElementById(ROOT_ID)?.remove()

  const host = document.createElement('div')
  host.id = ROOT_ID
  host.style.cssText = HOST_STYLE

  const shadow = host.attachShadow({ mode: 'closed' })
  try {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(styles)
    shadow.adoptedStyleSheets = [sheet]
  } catch {
    const style = document.createElement('style')
    style.textContent = styles
    shadow.appendChild(style)
  }

  const mountPoint = document.createElement('div')
  mountPoint.className = 'keep-notes-root'
  shadow.appendChild(mountPoint)

  const releaseEvents = isolatePanelEvents(host, shadow)
  document.documentElement.appendChild(host)

  const stopTextFragmentArrival = installTextFragmentArrival()
  const root = createRoot(mountPoint)
  root.render(<App getPageSelection={getPageSelectionDetails} />)
  registerMessageHandler()

  const cleanup = () => {
    stopTextFragmentArrival()
    root.unmount()
    releaseEvents()
    host.remove()
    window[CONTENT_FLAG] = false
  }

  // Without a live extension (removed, disabled, or reloaded) the panel can no
  // longer save, so take it off the page instead of leaving an orphan behind.
  if (isExtensionContextValid()) {
    watchExtensionContext(cleanup)
  }
}

export function mountWhenReady(): void {
  if (document.documentElement) {
    mountPanel()
  } else {
    document.addEventListener('DOMContentLoaded', mountPanel, { once: true })
  }
}
