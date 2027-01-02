import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { activeLevel, editorStore, projectStore, useEditor, useHistory, useLevel } from '@/core'
import { Button, Icon, useTouch } from '@/ui/controls'
import { feedback, turn } from './placement'

function selected() {
  const { selection } = editorStore.getState()
  return selection.length === 1 && selection[0]?.kind === 'item' ? selection[0].id : undefined
}

export function rotate(degrees: number) {
  const id = selected()
  const { busy, project } = projectStore.getState()
  const item = id && activeLevel(project).items[id]
  if (!id || !item || busy || item.locked || item.attachedTo?.kind === 'wall') return
  projectStore.edit('item-placement:rotate', (level) => {
    turn(level, id, item.rotationY + degrees)
  })
}

/** Says during a drag how much room is left. Nothing has to be selected for that. */
export function Feedback() {
  const { t } = useTranslation('item-placement')
  const { warning, gap } = useStore(feedback)
  if (!warning && !Number.isFinite(gap)) return null
  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-xl bg-ink px-4 py-2 text-sm text-white shadow-lg">
      {warning ? t(warning) : t('gap', { mm: Math.round(gap) })}
    </div>
  )
}

export function Rotation() {
  const { t } = useTranslation('item-placement')
  const id = useEditor(({ selection }) =>
    selection.length === 1 && selection[0]?.kind === 'item' ? selection[0].id : undefined,
  )
  const { items } = useLevel()
  const touch = useTouch()
  const busy = useHistory((state) => state.busy)
  const item = id && items[id]
  if (!item) return null
  if (item.locked) return <p className="text-xs text-dim">{t('locked')}</p>
  if (item.attachedTo?.kind === 'wall') return <p>{t('wall')}</p>
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <Button disabled={busy} onClick={() => rotate(15)} aria-label={t('left')}>
          <Icon name="turn-left" /> 15°
        </Button>
        <output>{Math.round(item.rotationY * 10) / 10}°</output>
        <Button disabled={busy} onClick={() => rotate(-15)} aria-label={t('right')}>
          <Icon name="turn-right" /> 15°
        </Button>
      </div>
      <p className="text-xs text-dim">{t(touch ? 'touchHint' : 'hint')}</p>
    </div>
  )
}

// Keep ordinary clicks available to the viewer, including picking a material part.
export function track(
  event: PointerEvent,
  move: (e: PointerEvent) => void,
  end: (commit: boolean) => void,
) {
  const events = new AbortController()
  const options = { capture: true, signal: events.signal }
  let moved = false
  let cancelled = false
  const stop = (commit = false) => {
    if (events.signal.aborted) return
    events.abort()
    if (!cancelled) end(commit && moved)
  }
  const cancel = () => stop()
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== event.pointerId) return
      e.stopPropagation()
      if (cancelled) return
      if (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 4) return
      moved = true
      move(e)
    },
    options,
  )
  window.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId === event.pointerId) stop(true)
    },
    options,
  )
  window.addEventListener('pointercancel', cancel, options)
  window.addEventListener('blur', cancel, { signal: events.signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !cancelled) {
        e.stopPropagation()
        // Keep consuming pointer motion until release or the camera jumps.
        cancelled = true
        end(false)
      }
    },
    options,
  )
  return cancel
}

export function turnDrag(e: PointerEvent, id: string, angle: (e: PointerEvent) => number) {
  const gesture = projectStore.beginGesture('item-placement:rotate')
  return track(
    e,
    (event) =>
      gesture.update((level) => {
        const step = event.altKey ? 1 : 15
        turn(level, id, Math.round(angle(event) / step) * step)
      }),
    (commit) => (commit ? gesture.commit() : gesture.cancel()),
  )
}
