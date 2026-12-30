'use client'
import { useEffect, useRef, type ReactNode } from 'react'
export function MarketDialog({
  children,
  title,
  onClose,
  pending = false,
  drawer = false,
}: {
  children: ReactNode
  title: string
  onClose: () => void
  pending?: boolean
  drawer?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLElement>('input,textarea')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!pending) onClose()
      }}
      onClick={(e) => {
        if (e.currentTarget === e.target && !pending) onClose()
      }}
      className={
        drawer
          ? 'ml-auto mr-0 h-dvh max-h-none w-full max-w-xl bg-transparent p-0 backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm'
          : 'm-auto max-h-[94dvh] w-[min(94vw,36rem)] overflow-y-auto rounded-[2rem] bg-transparent p-0 backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm'
      }
    >
      {children}
    </dialog>
  )
}
