import { type MouseEvent, type PointerEvent, type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditor } from '@/core'
import { Icon } from '@/ui/controls'
import { keysFor } from './directions'
import { hold, releaseAll } from './held-keys'
import './touch-walk.css'

/** How long one activation by a screen reader moves, in milliseconds. */
const STEP_MS = 300

/** True on touch screens, until somebody uses a mouse, and after any touch. */
function useTouch() {
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const down = ({ pointerType }: globalThis.PointerEvent) => {
      if (pointerType === 'touch') setTouch(true)
      if (pointerType === 'mouse') setTouch(false)
    }
    window.addEventListener('pointerdown', down, { capture: true })
    return () => window.removeEventListener('pointerdown', down, { capture: true })
  }, [])
  return touch
}

/** Holding a finger still would open a menu on Windows. */
const noMenu = (event: MouseEvent) => event.preventDefault()

function step(code: string) {
  hold(code, [code])
  setTimeout(() => hold(code, []), STEP_MS)
}

const ARROWS = [
  ['forward', 'KeyW', 0],
  ['right', 'KeyD', 90],
  ['back', 'KeyS', 180],
  ['left', 'KeyA', 270],
] as const

/** Slide a finger in the direction to go. The arrows are buttons for screen readers only. */
function Pad() {
  const { t } = useTranslation('touch-walk')
  const [keys, setKeys] = useState<string[]>([])
  const press = (codes: string[]) => {
    setKeys(codes)
    hold('pad', codes)
  }
  const aim = ({ currentTarget, clientX, clientY }: PointerEvent) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect()
    const x = (2 * (clientX - left)) / width - 1
    const y = (2 * (clientY - top)) / height - 1
    press(keysFor({ x, y }))
  }
  return (
    <fieldset
      aria-label={t('move')}
      className="fs-touch-pad"
      onContextMenu={noMenu}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        aim(event)
      }}
      onPointerMove={(event) =>
        event.currentTarget.hasPointerCapture(event.pointerId) && aim(event)
      }
      onLostPointerCapture={() => press([])}
    >
      {ARROWS.map(([name, code, turn]) => (
        <button
          key={name}
          type="button"
          aria-label={t(name)}
          data-held={keys.includes(code)}
          style={{ rotate: `${turn}deg` }}
          onClick={({ detail }) => detail === 0 && step(code)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 5L16 13H4Z" fill="currentColor" />
          </svg>
        </button>
      ))}
    </fieldset>
  )
}

function HoldButton({
  code,
  label,
  children,
}: {
  code: string
  label: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="fs-touch-button"
      onContextMenu={noMenu}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        hold(code, [code])
      }}
      onLostPointerCapture={() => hold(code, [])}
      onClick={({ detail }) => detail === 0 && step(code)}
    >
      {children}
    </button>
  )
}

export function TouchControls() {
  const { t } = useTranslation('touch-walk')
  const touch = useTouch()
  const flying = useEditor((state) => state.mode === 'fly')
  // Nothing may keep moving after the controls have gone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: also when they change
  useEffect(() => {
    // The 3D view lets go of its keys too when the page loses the focus.
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [touch, flying])
  if (!touch) return null
  return (
    <div className="fs-touch">
      {flying && (
        <div className="fs-touch-height">
          <HoldButton code="KeyQ" label={t('lower')}>
            <Icon name="down" />
          </HoldButton>
          <HoldButton code="KeyE" label={t('higher')}>
            <Icon name="up" />
          </HoldButton>
        </div>
      )}
      <Pad />
    </div>
  )
}
