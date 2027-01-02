import { type ItemViewProps, toMetres } from '@/contracts'
import { paint, service } from '@/core'
import { colors, type Kind, type Part } from './units'

export function Model({ item }: ItemViewProps) {
  const kind = item.source.kind === 'catalogue' ? item.source.typeId.slice(8) : ''
  const materials = service('materials')
  const w = toMetres(item.size.x),
    h = toMetres(item.size.y),
    d = toMetres(item.size.z)
  // Fractions of the enclosing item. Keep even the handles within its bounds.
  function box(part: Part, x = 0, y = 0.5, z = 0, width = 1, height = 1, depth = 1) {
    const material = materials.forPart(item.parts[part], materials.forSurface(paint(colors[part])))
    return (
      <mesh
        position={[x * w, y * h, z * d]}
        material={material}
        userData={{ part }}
        castShadow
        receiveShadow
      >
        <boxGeometry
          args={[width * w, height * h, depth * d]}
          onUpdate={(geometry) => {
            const uv = geometry.attributes.uv
            if (!uv || geometry.userData.metric) return
            geometry.userData.metric = true
            for (let i = 0; i < uv.count; i++) {
              const face = Math.floor(i / 8)
              uv.setXY(
                i,
                uv.getX(i) * (face === 0 ? depth * d : width * w),
                uv.getY(i) * (face === 1 ? depth * d : height * h),
              )
            }
          }}
        />
      </mesh>
    )
  }
  if (kind === 'filler') return box('front')
  if (kind === 'plinth') return box('trim')
  if (kind === 'worktop') return box('stone')
  if (kind === 'sink')
    return (
      <>
        {box('stone', -0.45, 0.5, 0, 0.1, 1)}
        {box('stone', 0.45, 0.5, 0, 0.1, 1)}
        {box('stone', 0, 0.5, -0.43, 0.8, 1, 0.14)}
        {box('stone', 0, 0.5, 0.43, 0.8, 1, 0.14)}
        {box('metal', 0, 0.05, 0, 0.8, 0.1, 0.72)}
        {box('metal', -0.38, 0.55, 0, 0.04, 0.9, 0.72)}
        {box('metal', 0.38, 0.55, 0, 0.04, 0.9, 0.72)}
        {box('metal', 0, 0.55, -0.34, 0.72, 0.9, 0.04)}
        {box('metal', 0, 0.55, 0.34, 0.72, 0.9, 0.04)}
        {box('glass', 0, 0.11, 0, 0.08, 0.02, 0.08)}
      </>
    )
  if (kind === 'hob')
    return (
      <>
        {box('stone', 0, 0.4, 0, 1, 0.8)}
        {box('glass', 0, 0.88, 0, 0.94, 0.16, 0.86)}
        {[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => (
            <group key={`${x},${z}`} position={[x * w * 0.22, 0, z * d * 0.2]}>
              {box('metal', 0, 0.98, 0, 0.27, 0.04, 0.27)}
            </group>
          )),
        )}
      </>
    )
  const fridge = kind === 'fridge'
  return (
    <>
      {box('body', 0, 0.5, -0.04, 1, 1, 0.92)}
      {kind === 'oven' ? (
        <>
          {box('front', 0, 0.5, 0.44, 0.99, 0.99, 0.04)}
          {box('glass', 0, 0.46, 0.465, 0.88, 0.63, 0.01)}
          {box('metal', 0, 0.8, 0.48, 0.76, 0.045, 0.04)}
        </>
      ) : (
        <>
          {box(fridge ? 'metal' : 'front', 0, 0.5, 0.44, 0.99, 0.99, 0.04)}
          {fridge && box('glass', 0, 0.32, 0.465, 0.99, 0.005, 0.01)}
          {box('metal', 0, kind === 'wall' ? 0.09 : fridge ? 0.38 : 0.9, 0.48, 0.42, 0.018, 0.04)}
        </>
      )}
    </>
  )
}

export function SymbolView({ item }: ItemViewProps) {
  const { x: w, z: d } = item.size
  const kind = item.source.kind === 'catalogue' ? (item.source.typeId.slice(8) as Kind) : 'base'
  const upper = kind === 'wall'
  return (
    // The colour and width come from the plan, which also shows a selection that way.
    <g fill="none">
      <rect
        // With no fill at all, only the lines would react to a click.
        fill="transparent"
        x={-w / 2}
        y={-d / 2}
        width={w}
        height={d}
        strokeDasharray={upper ? '32 16' : undefined}
      />
      {kind === 'sink' && (
        <rect x={-w * 0.38} y={-d * 0.33} width={w * 0.76} height={d * 0.66} rx={36} />
      )}
      {kind === 'hob' &&
        [-1, 1].flatMap((x) =>
          [-1, 1].map((z) => (
            <circle
              key={`${x},${z}`}
              cx={x * w * 0.22}
              cy={z * d * 0.2}
              r={Math.min(w, d) * 0.13}
            />
          )),
        )}
      {(kind === 'fridge' || kind === 'tall') && (
        <path d={`M${-w / 2} ${-d / 2}l${w} ${d}m0 ${-d}l${-w} ${d}`} />
      )}
    </g>
  )
}
