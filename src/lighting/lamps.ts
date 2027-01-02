/** Items that give light. */
import { Color } from 'three'
import { type Id, type ItemType, type Level, toMetres, toRadians } from '@/contracts'
import { type Space, type Spot, sees } from './space'
import { mix, type Rgb } from './sun'

export type Lamp = {
  id: Id
  position: Spot
  /** Brightness at 1 m, in paint units. */
  power: Rgb
  /** Parts of the lamp itself are closer to the light than this, and must not block it. */
  body: number
}

/** Lamps are much weaker than daylight; eyes adapt and the picture doesn't, so this is not physics. */
const POWER_PER_LUMEN = 1 / 250
/** By day a lamp adds only this part, because eyes are used to the daylight by then. */
const BY_DAY = 0.16
/** How far eyes get used to the colour of lamps, from 0 to 1. Otherwise evenings are orange. */
const USED_TO = 0.42
const LARGEST_BODY = 0.4

export function collectLamps(
  items: Level['items'],
  typeOf: (id: string) => Pick<ItemType, 'light' | 'size'> | undefined,
  /** Brightness of the sky, 0 to 1. */
  sky = 0,
): Lamp[] {
  const strength = POWER_PER_LUMEN * mix(1, BY_DAY, sky)
  const lamps: Lamp[] = []
  for (const [id, item] of Object.entries(items)) {
    if (item.lightOn === false || item.source.kind !== 'catalogue') continue
    const type = typeOf(item.source.typeId)
    if (!type?.light || type.light.lumens <= 0) continue
    const { position, color, lumens } = type.light
    // A resized lamp keeps its light in the same place of its body.
    const x = (position.x * item.size.x) / type.size.x
    const y = (position.y * item.size.y) / type.size.y
    const z = (position.z * item.size.z) / type.size.z
    const turn = toRadians(item.rotationY)
    const { r, g, b } = new Color(color)
    const brightest = Math.max(r, g, b) || 1
    lamps.push({
      id,
      position: {
        x: toMetres(item.position.x + x * Math.cos(turn) + z * Math.sin(turn)),
        y: toMetres(item.position.y + y),
        z: toMetres(item.position.z - x * Math.sin(turn) + z * Math.cos(turn)),
      },
      power: [r, g, b].map((c) => mix(c / brightest, 1, USED_TO) * lumens * strength) as Rgb,
      body: Math.min(LARGEST_BODY, toMetres(Math.hypot(item.size.x, item.size.z)) / 2 + 0.03),
    })
  }
  return lamps
}

/** A lamp behind a wall counts as this much further away, in metres. */
const HIDDEN = 6
/** How much nearer another lamp must be to take over, so that shadows don't jump about. */
const LOYALTY = 1

/** The lamps that matter most from where the camera is. */
export function nearestLamps(
  lamps: Lamp[],
  camera: Spot,
  space: Space,
  count: number,
  current: ReadonlySet<Id> = new Set(),
): Lamp[] {
  if (lamps.length <= count) return lamps
  const score = ({ id, position }: Lamp) =>
    Math.hypot(position.x - camera.x, position.y - camera.y, position.z - camera.z) +
    (sees(space, camera, position) ? 0 : HIDDEN) -
    (current.has(id) ? LOYALTY : 0)
  return lamps
    .map((lamp) => ({ lamp, score: score(lamp) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, count)
    .map(({ lamp }) => lamp)
}
