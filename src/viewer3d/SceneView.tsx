import { Canvas } from '@react-three/fiber'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { select, useRegistry } from '@/core'
import { Controls } from './Controls'
import { MiniMap, SelectionStatus } from './MiniMap'
import { viewSettings } from './view-settings'

/** Shows what a click hits while the mouse pointer is hidden. */
function Crosshair() {
  const { t } = useTranslation()
  if (!useStore(viewSettings, (state) => state.mouseLook)) return null
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <span className="size-2 rounded-full border border-black/50 bg-white" />
      <p className="absolute top-20 rounded-xl bg-[#202520]/85 px-4 py-2 text-white text-xs">
        {t('viewer3d:mouseLook')}
      </p>
    </div>
  )
}

/** Draws a frame only when something changes. Animations must call `invalidate()`. */
export default function SceneView() {
  const layers = useRegistry('sceneLayers')
  return (
    <div className="relative h-full">
      <Canvas
        className="touch-none"
        frameloop="demand"
        shadows
        flat
        camera={{ fov: 64, near: 0.05, far: 200 }}
        onPointerMissed={(event) => event.type === 'click' && select()}
      >
        <color attach="background" args={['#dfe7ea']} />
        <Controls />
        {layers.map(({ id, Layer }) => (
          <Layer key={id} />
        ))}
      </Canvas>
      <Crosshair />
      <MiniMap />
      <SelectionStatus />
    </div>
  )
}
