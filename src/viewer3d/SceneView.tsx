import { Canvas } from '@react-three/fiber'
import { select, useRegistry } from '@/core'
import { Controls } from './Controls'

/** Draws a frame only when something changes. Animations must call `invalidate()`. */
export default function SceneView() {
  const layers = useRegistry('sceneLayers')
  return (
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
  )
}
