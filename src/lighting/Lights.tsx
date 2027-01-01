/** STAND-IN (package C2): even light from everywhere, plus the sun shining through walls. */
import { sunVector } from '@/contracts'
import { useProject } from '@/core'

export function Lights() {
  const sun = useProject((project) => project.sun)
  const northAngle = useProject((project) => project.northAngle)
  const [x, y, z] = sunVector(sun, northAngle)
  return (
    <>
      <hemisphereLight args={['#ffffff', '#d9cdbd', 2.2]} />
      <directionalLight
        position={[x * 30, y * 30, z * 30]}
        intensity={sun.strength * 1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
      >
        <orthographicCamera attach="shadow-camera" args={[-15, 15, 15, -15, 1, 60]} />
      </directionalLight>
    </>
  )
}
