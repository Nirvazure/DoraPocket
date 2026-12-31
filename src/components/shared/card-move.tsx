'use client'

import {
  createContext,
  useContext,
  useId,
  useState,
  useEffect,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDndContext,
  useDroppable,
  useSensor,
  useSensors,
  type KeyboardCoordinateGetter,
  type CollisionDetection,
} from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'
import { cn } from '@/lib/utils'

export type MoveCard = { id: string; from: string; updatedAt: number; name: string }
const Enabled = createContext(false)

const keyboardTarget: KeyboardCoordinateGetter = (event, { context }) => {
  const { collisionRect, droppableContainers, over } = context
  if (!collisionRect || !['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(event.code))
    return
  const targets = droppableContainers.getEnabled().filter((t) => t.rect.current?.width)
  if (!targets.length) return
  const direction = event.code === 'ArrowUp' || event.code === 'ArrowLeft' ? -1 : 1
  const current = targets.findIndex((t) => t.id === over?.id)
  const next =
    current < 0
      ? direction === 1
        ? 0
        : targets.length - 1
      : (current + direction + targets.length) % targets.length
  const node = targets[next].node.current
  if (!node) return
  node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  const rect = node.getBoundingClientRect()
  return {
    x: rect.left + (rect.width - collisionRect.width) / 2,
    y: rect.top + (rect.height - collisionRect.height) / 2,
  }
}
const detect: CollisionDetection = (args) => {
  const r = args.collisionRect
  return pointerWithin({
    ...args,
    pointerCoordinates: args.pointerCoordinates ?? {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
    },
  })
}

export function CardMoves({
  children,
  disabled,
  onMove,
  label,
}: {
  children: ReactNode
  disabled: boolean
  label: string
  onMove: (card: MoveCard, target: string) => Promise<void>
}) {
  const contextId = useId()
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 7 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 7 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardTarget,
      keyboardCodes: { start: ['Space'], cancel: ['Escape', 'Tab'], end: ['Space', 'Enter'] },
    }),
  )
  const [active, setActive] = useState<MoveCard | null>(null)
  const [message, setMessage] = useState('')
  const [moving, setMoving] = useState(false)
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 3000)
    return () => window.clearTimeout(timer)
  }, [message])
  useEffect(() => {
    if (!active) return
    // Suppress the browser's native link navigation on mouseup after a drag.
    const suppress = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[data-move-link]'))
        event.preventDefault()
    }
    window.addEventListener('click', suppress, true)
    return () => {
      window.setTimeout(() => window.removeEventListener('click', suppress, true), 0)
    }
  }, [active])
  return (
    <Enabled.Provider value={!disabled && !moving}>
      <DndContext
        id={contextId}
        sensors={sensors}
        collisionDetection={detect}
        accessibility={{
          screenReaderInstructions: {
            draggable: '按空格开始移动，用方向键选择' + label + '，按回车放下，按 Esc 取消。',
          },
          announcements: {
            onDragStart: () => '请选择目标' + label,
            onDragOver: ({ over }) => over?.data.current?.label ?? '未选择目标',
            onDragCancel: () => '已取消移动',
            onDragEnd: () => undefined,
          },
        }}
        onDragStart={({ active }) => {
          setMessage('')
          setActive(active.data.current?.card)
        }}
        onDragCancel={() => setActive(null)}
        onDragEnd={({ over }) => {
          setActive(null)
          if (
            disabled ||
            !active ||
            !over ||
            active.from === over.id ||
            typeof over.id !== 'string'
          )
            return
          const destination = over.data.current?.label
          setMoving(true)
          void onMove(active, over.id)
            .then(
              () => setMessage('已移至「' + destination + '」'),
              (e) => setMessage(e instanceof Error ? e.message : '移动失败，请重试'),
            )
            .finally(() => setMoving(false))
        }}
      >
        {children}
        <MovePreview active={active} />
      </DndContext>
      {(message || moving) && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-8 left-1/2 z-50 max-w-[80vw] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg"
        >
          {moving ? '正在移动…' : message}
        </div>
      )}
    </Enabled.Provider>
  )
}

function MovePreview({ active }: { active: MoveCard | null }) {
  const { over } = useDndContext()
  return (
    <DragOverlay
      dropAnimation={null}
      style={{ pointerEvents: 'none', visibility: over ? 'hidden' : 'visible' }}
    >
      {active && (
        <div className="flex h-full -translate-y-12 items-center justify-center">
          <div className="flex max-w-full items-center gap-1 rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm font-semibold text-sky-900 shadow-lg">
            <GripVertical className="size-4 shrink-0" />
            <span className="truncate">{active.name}</span>
          </div>
        </div>
      )}
    </DragOverlay>
  )
}

export function useCardMove(card: MoveCard | undefined) {
  const enabled = useContext(Enabled) && !!card
  const fallback = useId()
  const { setNodeRef, setActivatorNodeRef, isDragging, attributes, listeners } = useDraggable({
    id: card?.id ?? fallback,
    disabled: !enabled,
    data: { card },
  })
  return { enabled, setNodeRef, setActivatorNodeRef, isDragging, attributes, listeners }
}

export function MoveTarget({
  destination,
  label,
  className,
  ...props
}: ComponentPropsWithoutRef<'button'> & { destination?: string; label: string }) {
  const fallback = useId()
  const { setNodeRef, active, isOver } = useDroppable({
    id: destination ?? fallback,
    disabled: !destination,
    data: { label },
  })
  const eligible = destination && active && destination !== active.data.current?.card?.from
  return (
    <button
      {...props}
      ref={setNodeRef}
      className={cn(
        className,
        active && !eligible && 'opacity-50',
        eligible &&
          isOver &&
          '!bg-sky-600 !text-white ring-2 ring-inset ring-sky-500 [&_span]:!text-white',
      )}
    />
  )
}
