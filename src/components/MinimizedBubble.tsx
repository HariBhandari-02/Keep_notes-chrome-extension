import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import type { HeaderDragProps } from '../hooks/useDraggable'
import { cx } from '../utils/cx'
import { BrandMark } from './BrandMark'

export const BUBBLE_SIZE = 56

// Pointer travel (px) beyond which a press counts as a drag, so releasing it must not expand.
const DRAG_THRESHOLD = 4

interface MinimizedBubbleProps {
  isDragging: boolean
  dragProps: HeaderDragProps
  onExpand: () => void
}

/** Chat-head style launcher shown while the panel is minimized: click to open, drag to move. */
export function MinimizedBubble({
  isDragging,
  dragProps,
  onExpand,
}: Readonly<MinimizedBubbleProps>) {
  const pressRef = useRef<{ x: number; y: number } | null>(null)
  const draggedRef = useRef(false)

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    pressRef.current = { x: event.clientX, y: event.clientY }
    draggedRef.current = false
    dragProps.onPointerDown(event)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const press = pressRef.current
    if (
      press &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG_THRESHOLD
    ) {
      draggedRef.current = true
    }
    dragProps.onPointerMove(event)
  }

  const handleClick = () => {
    const wasDragged = draggedRef.current
    draggedRef.current = false
    pressRef.current = null
    if (!wasDragged) onExpand()
  }

  return (
    <button
      type="button"
      {...dragProps}
      data-drag-handle=""
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onClick={handleClick}
      aria-label="Expand Keep Notes"
      title="Open Keep Notes"
      style={{ touchAction: 'none' }}
      className={cx(
        'block h-full w-full select-none overflow-hidden rounded-full p-0 outline-none transition-transform focus-visible:ring-2 focus-visible:ring-brand-500/70 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-ink-900',
        isDragging ? 'cursor-grabbing' : 'cursor-pointer hover:scale-105 active:scale-95'
      )}
    >
      <BrandMark size={BUBBLE_SIZE} />
    </button>
  )
}
