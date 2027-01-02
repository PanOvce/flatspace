import { useSyncExternalStore } from 'react'

let touch: boolean | undefined
const isTouch = () => {
  touch ??= matchMedia('(pointer: coarse)').matches
  return touch
}

function subscribe(changed: () => void) {
  const down = ({ pointerType }: PointerEvent) => {
    if (pointerType !== 'touch' && pointerType !== 'mouse') return
    touch = pointerType === 'touch'
    changed()
  }
  window.addEventListener('pointerdown', down, { capture: true })
  return () => window.removeEventListener('pointerdown', down, { capture: true })
}

/** True on touch screens, until somebody uses a mouse, and after any touch. */
export const useTouch = () => useSyncExternalStore(subscribe, isTouch)
