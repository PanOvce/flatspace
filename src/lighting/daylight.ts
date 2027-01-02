/**
 * How bright every place in the flat is, without the direct sun and the shadowed lamps, which
 * three.js draws. Calculated from windows, open doors and lamps, so it works for any flat.
 *
 * Two parts. Each room has one even brightness: what comes in through its openings, spread over its
 * surfaces. On top of that, every window, open doorway and remaining lamp shines from its own
 * direction on what it can see. This looks like light that bounced, without simulating it.
 */

import type { Lamp } from './lamps'
import { type Barrier, type Gap, inRoom, type Space, type Spot, sees } from './space'
import type { Rgb, SunState } from './sun'

const SKY: Rgb = [0.95, 0.99, 1.04]
/** Brightness of the sky in a window, for the even part and for the direct part. */
const SKY_EVEN = 7
const SKY_DIRECT = 1.8
/** Part of the light that surfaces swallow. */
const ABSORB = 0.4
/** Part of the sunlight and lamplight that goes on into the room after the first surface. */
const SUN_BOUNCE: Rgb = [0.4, 0.38, 0.35]
const LAMP_BOUNCE = 0.3
/** The even part never gets brighter than this. */
const EVEN_LIMIT = 0.54
/** An opening is split into pieces of at most this width and height. */
const PIECE = 0.7
const FAINT = 0.004

const OUTDOORS = 0.75

export const COEFFICIENTS = 27

type Emitter = {
  spot: Spot
  /** The way it shines. */
  nx: number
  nz: number
  area: number
  light: Rgb
  wall: Barrier
}

export type Daylight = {
  /** Even brightness of each room on top of the base. */
  even: Rgb[]
  emitters: Emitter[]
  /** Lamps that are not drawn by three.js. */
  lamps: Lamp[]
}

const gapArea = (gap: Gap) => (gap.end - gap.start) * (gap.top - gap.bottom)

function evenLight(space: Space, sun: SunState, lamps: Lamp[]): Rgb[] {
  const incoming = space.rooms.map((): Rgb => [0, 0, 0])
  const links: [a: number, b: number, area: number][] = []
  for (const wall of space.barriers) {
    const { leftRoom, rightRoom, left } = wall
    if (leftRoom === rightRoom) continue
    for (const gap of wall.gaps) {
      const area = gapArea(gap)
      if (leftRoom >= 0 && rightRoom >= 0) {
        links.push([leftRoom, rightRoom, area])
        continue
      }
      const target = incoming[Math.max(leftRoom, rightRoom)] as Rgb
      const outwards = leftRoom < 0 ? 1 : -1
      const facing = Math.max(0, outwards * (left.x * sun.vector[0] + left.z * sun.vector[2]))
      for (let i = 0; i < 3; i++) {
        const sky = (SKY[i] as number) * SKY_EVEN * sun.sky
        const direct = (sun.direct[i] as number) * facing * (SUN_BOUNCE[i] as number)
        target[i] = (target[i] as number) + area * (sky + direct)
      }
    }
  }
  for (const lamp of lamps) {
    const room = space.rooms.findIndex((candidate) => inRoom(candidate, lamp.position))
    const target = incoming[room]
    // A lamp with brightness p at 1 m shines 4πp in total.
    lamp.power.forEach((p, i) => {
      if (target) target[i] = (target[i] as number) + 4 * Math.PI * p * LAMP_BOUNCE
    })
  }
  // Light wanders through open doorways until every room is in balance.
  let even = incoming.map((): Rgb => [0, 0, 0])
  for (let round = 0; round < 40; round++) {
    const sum = incoming.map((light): Rgb => [...light])
    const loss = space.rooms.map((room) => room.surface * ABSORB)
    for (const [a, b, area] of links) {
      loss[a] = (loss[a] as number) + area
      loss[b] = (loss[b] as number) + area
      for (let i = 0; i < 3; i++) {
        ;(sum[a] as Rgb)[i] = ((sum[a] as Rgb)[i] as number) + area * (even[b]?.[i] ?? 0)
        ;(sum[b] as Rgb)[i] = ((sum[b] as Rgb)[i] as number) + area * (even[a]?.[i] ?? 0)
      }
    }
    even = sum.map((light, r) => light.map((v) => v / (loss[r] as number)) as Rgb)
  }
  // Compress by the brightest channel, which keeps the colour.
  return even.map((light) => {
    const peak = Math.max(...light)
    const scale = peak > 0 ? (EVEN_LIMIT * (1 - Math.exp(-peak / EVEN_LIMIT))) / peak : 0
    return light.map((v) => v * scale) as Rgb
  })
}

function makeEmitters(space: Space, sun: SunState, even: Rgb[]): Emitter[] {
  const emitters: Emitter[] = []
  for (const wall of space.barriers) {
    const { from, along, left, half, leftRoom, rightRoom } = wall
    if (leftRoom === rightRoom) continue
    for (const side of [1, -1] as const) {
      const into = side > 0 ? leftRoom : rightRoom
      const source = side > 0 ? rightRoom : leftRoom
      if (into < 0) continue
      const light = (
        source < 0 ? SKY.map((c) => c * SKY_DIRECT * sun.sky) : (even[source] as Rgb)
      ) as Rgb
      if (Math.max(...light) < FAINT) continue
      for (const gap of wall.gaps) {
        const columns = Math.ceil((gap.end - gap.start) / PIECE)
        const rows = Math.ceil((gap.top - gap.bottom) / PIECE)
        for (let column = 0; column < columns; column++) {
          const s = gap.start + ((column + 0.5) / columns) * (gap.end - gap.start)
          for (let row = 0; row < rows; row++) {
            emitters.push({
              spot: {
                x: from.x + along.x * s + left.x * side * half,
                y: gap.bottom + ((row + 0.5) / rows) * (gap.top - gap.bottom),
                z: from.z + along.z * s + left.z * side * half,
              },
              nx: left.x * side,
              nz: left.z * side,
              area: gapArea(gap) / (columns * rows),
              light,
              wall,
            })
          }
        }
      }
    }
  }
  return emitters
}

/** `lamps` are all lamps that are on; `drawn` are the ones three.js draws with shadows. */
export function daylight(
  space: Space,
  sun: SunState,
  lamps: Lamp[] = [],
  drawn: readonly Lamp[] = [],
): Daylight {
  const even = evenLight(space, sun, lamps)
  return {
    even,
    emitters: makeEmitters(space, sun, even),
    lamps: lamps.filter((lamp) => !drawn.includes(lamp)),
  }
}

/** Adds light from a direction to spherical harmonics, in the order three.js uses. */
function shine(
  out: Float32Array,
  at: number,
  x: number,
  y: number,
  z: number,
  light: Rgb,
  scale: number,
) {
  const basis = [
    0.282095,
    0.488603 * y,
    0.488603 * z,
    0.488603 * x,
    1.092548 * x * y,
    1.092548 * y * z,
    0.315392 * (3 * z * z - 1),
    1.092548 * x * z,
    0.546274 * (x * x - y * y),
  ]
  for (let i = 0; i < 9; i++) {
    const weight = (basis[i] as number) * scale
    for (let c = 0; c < 3; c++) {
      const k = at + i * 3 + c
      out[k] = (out[k] as number) + weight * (light[c] as number)
    }
  }
}

/** π because three.js divides by it when it turns light into colour. */
const EVEN_TO_SH = Math.PI / 0.886227

/**
 * Light arriving at a spot in a room, as spherical harmonics, written to `out` from `at`. Leaves out
 * `sun.base`, which comes from the environment map.
 */
export function lightAt(
  space: Space,
  light: Daylight,
  room: number,
  spot: Spot,
  out: Float32Array,
  at = 0,
) {
  out.fill(0, at, at + COEFFICIENTS)
  light.even[room]?.forEach((v, c) => {
    out[at + c] = v * EVEN_TO_SH
  })
  for (const { spot: q, nx, nz, area, light: colour, wall } of light.emitters) {
    const dx = q.x - spot.x
    const dy = q.y - spot.y
    const dz = q.z - spot.z
    const towards = -(dx * nx + dz * nz)
    if (towards <= 0) continue
    const d2 = dx * dx + dy * dy + dz * dz
    const d = Math.sqrt(d2)
    // The second part keeps it from growing without limit close to the opening.
    const amount = (area * (towards / d)) / (Math.PI * d2 + area)
    if (amount * (colour[1] as number) < FAINT || !sees(space, spot, q, wall)) continue
    shine(out, at, dx / d, dy / d, dz / d, colour, amount * Math.PI)
  }
  for (const { position: q, power } of light.lamps) {
    const dx = q.x - spot.x
    const dy = q.y - spot.y
    const dz = q.z - spot.z
    const d2 = dx * dx + dy * dy + dz * dz
    const amount = 1 / (d2 + 0.1)
    if (amount * Math.max(...power) < FAINT || !sees(space, spot, q)) continue
    const d = Math.sqrt(d2) || 1
    shine(out, at, dx / d, dy / d, dz / d, power, amount * Math.PI)
  }
}

/** Light outside the flat: mostly from above. */
export function lightOutdoors(sun: SunState, out: Float32Array) {
  out.fill(0)
  const light = SKY.map((c) => c * OUTDOORS * sun.sky) as Rgb
  light.forEach((v, c) => {
    out[c] = v * 0.8 * EVEN_TO_SH
  })
  shine(out, 0, 0, 1, 0, light, 0.3 * Math.PI)
}

/** Brightness of a surface with this normal, in paint units. The same sum as in the shader. */
export function brightness(sh: ArrayLike<number>, at: number, normal: Rgb): Rgb {
  const [x, y, z] = normal
  const weights = [
    0.886227,
    1.023328 * y,
    1.023328 * z,
    1.023328 * x,
    0.858086 * x * y,
    0.858086 * y * z,
    0.743125 * z * z - 0.247708,
    0.858086 * x * z,
    0.429043 * (x * x - y * y),
  ]
  return [0, 1, 2].map((c) => {
    let sum = 0
    for (let i = 0; i < 9; i++) sum += (weights[i] as number) * (sh[at + i * 3 + c] as number)
    return Math.max(0, sum) / Math.PI
  }) as Rgb
}
