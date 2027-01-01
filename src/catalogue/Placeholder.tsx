import { CanvasTexture, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { type ItemViewProps, toMetres } from '@/contracts'
import { service } from '@/core'
import { board } from './shapes'
import { useShared } from './use-shared'

const PIXELS = 512

/** The name in one or two lines, as large as fits on a face with this width to height. */
function nameMaterial(name: string, ratio: number) {
  const canvas = document.createElement('canvas')
  canvas.width = ratio > 1 ? PIXELS : Math.max(1, Math.round(PIXELS * ratio))
  canvas.height = ratio > 1 ? Math.max(1, Math.round(PIXELS / ratio)) : PIXELS
  const c = canvas.getContext('2d')
  if (!c) throw new Error('This browser cannot draw on a canvas')
  const font = (px: number) => `600 ${px}px system-ui, sans-serif`
  c.font = font(100)
  const px = Math.min(
    canvas.height * 0.5,
    (canvas.width * 0.9 * 100) / Math.max(1, c.measureText(name).width),
  )
  c.font = font(px)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  // A light edge keeps it readable on dark boxes.
  c.lineJoin = 'round'
  c.lineWidth = px * 0.12
  c.strokeStyle = '#ffffffb0'
  c.strokeText(name, canvas.width / 2, canvas.height / 2)
  c.fillStyle = '#202520'
  c.fillText(name, canvas.width / 2, canvas.height / 2)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return new MeshBasicMaterial({ map, transparent: true })
}

type NameProps = { name: string; width: number; height: number }

function Name({ name, width, height }: NameProps) {
  const ratio = Math.round((width / height) * 20) / 20 || 0.05
  const material = useShared(
    `name:${ratio}:${name}`,
    () => nameMaterial(name, ratio),
    (value) => {
      value.map?.dispose()
      value.dispose()
    },
  )
  const geometry = useShared(
    `name:${width}:${height}`,
    () => new PlaneGeometry(width, height),
    (value) => value.dispose(),
  )
  return <mesh geometry={geometry} material={material} raycast={() => null} />
}

/** A box of the item's size, with its name on the front and the top. */
export function Placeholder({ item }: ItemViewProps) {
  const [x, y, z] = [toMetres(item.size.x), toMetres(item.size.y), toMetres(item.size.z)]
  const geometry = useShared(
    `placeholder:${x}:${y}:${z}`,
    () => board(x, y, z),
    (value) => value.dispose(),
  )
  const name = item.name?.trim()
  return (
    <>
      <mesh
        geometry={geometry}
        material={service('materials').forPart(item.parts.body)}
        userData={{ part: 'body' }}
        castShadow
        receiveShadow
      />
      {name && (
        <>
          <group position={[0, y / 2, z / 2 + 0.002]}>
            <Name name={name} width={x} height={y} />
          </group>
          <group position={[0, y + 0.002, 0]} rotation-x={-Math.PI / 2}>
            <Name name={name} width={x} height={z} />
          </group>
        </>
      )}
    </>
  )
}
