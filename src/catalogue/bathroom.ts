/** Toilet, washbasin, bath and shower. Pipes, rims and glass keep their thickness at every size. */
import { type At, assemble, bar, cutPanel, type Piece, panel } from './detail'
import { CHROMED, GLASS, GLAZED, LACQUER, METAL } from './finishes'
import { cabinet, part, range, size } from './furniture'
import { block, fitted, mixer, pipe, type Section, skin } from './smooth'
import type { GeneratedType } from './starter-type'
import { BathSymbol, ShowerSymbol, ToiletSymbol, WashbasinSymbol } from './symbols'

const PORCELAIN = '#f6f5f1'
const CHROME = '#bcc3c7'
const ceramic = part('ceramic', PORCELAIN, GLAZED)
const fittings = part('fittings', CHROME, CHROMED)

const common = { category: 'bathroom', mount: 'floor' } as const

const toilet: GeneratedType = {
  ...common,
  id: 'catalogue.toilet',
  label: 'catalogue:types.toilet',
  size: size(370, 800, 650),
  parts: [ceramic, part('lid', '#fbfaf7', GLAZED), fittings],
  Symbol: ToiletSymbol,
  build(s) {
    const seat = Math.min(0.4, s.y * 0.52)
    const back = -s.z / 2
    const tank = Math.min(0.17, s.z * 0.28)
    const button = Math.min(0.006, s.y / 60)
    const ring = (y: number, w: number, front: number, more: Partial<Section> = {}): Section => ({
      y,
      w: s.x * w,
      back,
      front: back + s.z * front,
      power: 2.3,
      behind: 9,
      widest: 0.52,
      ...more,
    })
    /** The seat and the lid, which leave the tank free. */
    const cover = (y: number, h: number, inset: number, dome: number): Piece => {
      const at = (up: number, by: number): Section => ({
        ...ring(y + up, 1, 1),
        w: s.x - 2 * (inset + by),
        back: back + tank + 0.012 + by,
        front: s.z / 2 - inset - by,
        behind: 5,
        widest: 0.42,
      })
      return skin(
        [
          at(0, 0.005),
          at(h * 0.2, 0.001),
          at(h * 0.5, 0),
          at(h * 0.8, 0.001),
          at(h, 0.006),
          at(h + dome * 0.6, s.x * 0.12),
          at(h + dome, s.x * 0.3),
        ],
        { thin: true },
      )
    }
    const lid = Math.min(0.02, s.y / 30)
    const z = back + tank / 2
    return assemble(
      fitted(
        {
          ceramic: [
            skin([
              ring(0, 0.66, 0.79),
              ring(0.006, 0.675, 0.8),
              ring(seat * 0.25, 0.68, 0.81),
              ring(seat * 0.45, 0.72, 0.84),
              ring(seat * 0.65, 0.82, 0.9),
              ring(seat * 0.82, 0.93, 0.965),
              ring(seat * 0.93, 0.975, 0.99),
              ring(seat * 0.985, 0.97, 0.985),
              ring(seat, 0.95, 0.975),
            ]),
            block(s.x * 0.96, s.y - button - lid * 1.2 - seat, tank - 0.006, [0, seat - 0.002, z], {
              round: 0.014,
              power: 18,
            }),
            // The lid of the tank, with a thin gap below it.
            block(s.x * 0.98, lid, tank, [0, s.y - button - lid, z], { round: 0.007, power: 18 }),
          ],
          lid: [cover(seat + 0.003, lid, 0.003, 0), cover(seat + lid + 0.006, lid, 0, 0.008)],
          fittings: [
            bar(button * 2, Math.min(0.021, tank / 4), 1, [0, s.y - button, z]),
            bar(0.0012, Math.min(0.021, tank / 4) * 0.97, 1, [0, s.y - 0.0006, z]),
            ...[-1, 1].map((sign) =>
              bar(s.x * 0.1, lid * 0.5, 0, [sign * s.x * 0.2, seat + lid, back + tank + 0.012]),
            ),
          ],
        },
        s,
      ),
    )
  },
}

/** From the rim down into a bowl, and its floor. `light` falls with the depth. */
function bowl(
  top: number,
  depth: number,
  { w, back, front }: Pick<Section, 'w' | 'back' | 'front'>,
  power: number,
  slope: { x: number; z: number },
): Section[] {
  const at = (down: number, inwards: number, light: number): Section => ({
    y: top - depth * down,
    w: w - 2 * slope.x * inwards,
    back: back + slope.z * inwards,
    front: front - slope.z * inwards,
    power: power - (power - 2.6) * Math.max(0, inwards - 1) * 0.5,
    light,
  })
  return [
    at(0, -0.06, 1),
    at(0.015, -0.02, 1),
    at(0.05, 0, 0.97),
    at(0.3, 0.22, 0.9),
    at(0.6, 0.45, 0.82),
    at(0.82, 0.68, 0.76),
    at(0.94, 1, 0.73),
    at(0.985, 1.5, 0.73),
    at(1, 2.2, 0.74),
  ]
}

const washbasin: GeneratedType = {
  ...common,
  id: 'catalogue.washbasin',
  label: 'catalogue:types.washbasin',
  size: size(700, 1000, 480),
  parts: [
    { ...ceramic, label: 'catalogue:parts.basin' },
    part('body', '#8d9c92', LACQUER),
    part('fronts', '#8d9c92', LACQUER),
    part('handles', CHROME, CHROMED),
    fittings,
  ],
  Symbol: WashbasinSymbol,
  /** The height includes the tap. */
  build(s) {
    const tap = Math.min(0.15, s.y * 0.2)
    const rim = s.y - tap
    const thick = Math.min(0.11, rim / 4)
    const ledge = Math.min(0.11, s.z * 0.25)
    const edge = Math.min(0.04, s.x / 12, s.z / 12)
    // A very wide one keeps a basin of normal size, and gets a shelf on both sides.
    const wide = Math.min(s.x - 2 * edge, 0.75)
    const inside = { w: wide, back: -s.z / 2 + ledge, front: s.z / 2 - edge }
    const deep = inside.front - inside.back
    const outside = (y: number, inset: number): Section => ({
      y,
      w: s.x - 2 * inset,
      back: -s.z / 2 + inset,
      front: s.z / 2 - inset,
      power: 22,
    })
    const r = Math.min(0.008, thick / 6)
    const floor = rim - thick * 0.82
    const middle = (inside.front + inside.back) / 2
    return assemble(
      fitted(
        {
          ceramic: [
            {
              ...skin(
                [
                  outside(rim - thick, 0.006),
                  outside(rim - thick + 0.004, 0.001),
                  outside(rim - r, 0),
                  outside(rim - r * 0.4, r * 0.25),
                  outside(rim, r),
                  ...bowl(rim, thick * 0.82, inside, 5, { x: wide * 0.13, z: deep * 0.13 }),
                ],
                { thin: true, sides: 64 },
              ),
            },
          ],
          // A little smaller than the basin, which hangs over on all sides.
          ...cabinet({ x: s.x - 0.012, y: rim - thick, z: s.z - 0.008 }, 1, 2, {
            handle: 'level',
            front: 'flat',
            base: 'plinth',
          }),
          fittings: [
            ...mixer([0, rim, -s.z / 2 + ledge * 0.5], tap, Math.min(0.13, deep * 0.45)),
            bar(0.004, Math.min(0.026, deep / 8), 1, [0, floor + 0.002, middle]),
          ],
        },
        s,
      ),
    )
  },
}

const bath: GeneratedType = {
  ...common,
  id: 'catalogue.bath',
  label: 'catalogue:types.bath',
  size: size(1700, 680, 750),
  parts: [
    { ...ceramic, label: 'catalogue:parts.tub' },
    part('panel', '#f1efe9', LACQUER),
    fittings,
  ],
  Symbol: BathSymbol,
  /** The height includes the tap. */
  build(s) {
    const tap = Math.min(0.11, s.y / 5)
    const rim = s.y - tap
    const lip = Math.min(0.035, rim / 8)
    const ledge = Math.min(0.085, s.z / 7, s.x / 7)
    const depth = Math.min(0.43, rim * 0.78)
    const inside = { w: s.x - 2 * ledge, back: -s.z / 2 + ledge, front: s.z / 2 - ledge }
    const outside = (y: number, inset: number): Section => ({
      y,
      w: s.x - 2 * inset,
      back: -s.z / 2 + inset,
      front: s.z / 2 - inset,
      power: 24,
    })
    const r = Math.min(0.012, lip / 3)
    const wall = Math.min(0.018, s.x / 30, s.z / 30)
    const set = Math.min(0.016, s.z / 30)
    const [w, d] = [s.x - 2 * set, s.z - 2 * set]
    const kick = Math.min(0.05, rim / 8)
    const floor = rim - depth
    const drain = Math.min(0.028, s.z / 16)
    return assemble(
      fitted(
        {
          ceramic: [
            skin(
              [
                outside(rim - lip, set * 1.4),
                outside(rim - lip, 0.002),
                outside(rim - lip + 0.003, 0),
                outside(rim - r, 0),
                outside(rim - r * 0.45, r * 0.2),
                outside(rim - r * 0.12, r * 0.55),
                outside(rim, r),
                ...bowl(rim, depth, inside, 5, {
                  x: Math.min(0.16, s.x * 0.1),
                  z: Math.min(0.085, s.z * 0.12),
                }),
              ],
              { thin: true, sides: 72, caps: [false, true] },
            ),
          ],
          panel: [
            ...[-1, 1].flatMap((sign) => [
              cutPanel(w, rim - lip - kick, wall, [0, kick, sign * (d / 2 - wall / 2)], [10, 4, 1]),
              cutPanel(
                wall,
                rim - lip - kick,
                d - 2 * wall,
                [sign * (w / 2 - wall / 2), kick, 0],
                [1, 4, 6],
              ),
            ]),
            panel(w - 0.04, kick, d - 0.04, [0, 0, 0]),
          ],
          fittings: [
            ...mixer([0, rim, -s.z / 2 + ledge * 0.5], tap, Math.min(0.14, s.z / 5)),
            bar(0.004, drain, 1, [s.x * 0.24, floor + 0.003, 0]),
            // The overflow, on the slope at the end.
            bar(0.012, drain * 1.1, 0, [
              inside.w / 2 - Math.min(0.16, s.x * 0.1) * 0.2,
              rim - depth * 0.27,
              0,
            ]),
          ],
        },
        s,
      ),
    )
  },
}

const shower: GeneratedType = {
  ...common,
  id: 'catalogue.shower',
  label: 'catalogue:types.shower',
  size: size(900, 2100, 900),
  parts: [
    part('glass', '#dcebe8', GLASS),
    { ...ceramic, label: 'catalogue:parts.tray' },
    { ...part('frame', '#2b2c2d', METAL), label: 'catalogue:parts.frame' },
  ],
  Symbol: ShowerSymbol,
  /** Open at the back, where the wall is. */
  build(s) {
    const tray = Math.min(0.06, s.y / 16)
    const thick = Math.min(0.007, s.x / 60, s.z / 60)
    const post = Math.min(0.022, s.x / 20, s.z / 20)
    const handle = Math.min(0.03, s.z / 16)
    const top = s.y - Math.min(0.12, s.y / 12)
    const back = -s.z / 2
    const front = s.z / 2 - handle - post / 2
    const side = s.x / 2 - post / 2 - Math.min(0.008, s.x / 60)
    const pane = top - tray - post
    const deep = front - back
    const outside = (y: number, inset: number): Section => ({
      y,
      w: s.x - 2 * inset,
      back: back + inset,
      front: s.z / 2 - inset,
      power: 26,
    })
    const rim = Math.min(0.055, s.x / 12, s.z / 12) + handle
    const low = tray * 0.62
    const head = Math.min(0.12, s.x / 6, s.z / 6)
    const rail = back + 0.045
    const arm = Math.min(0.38, s.z * 0.42)
    const mix = Math.min(1.1, s.y * 0.52)
    const r = Math.min(0.011, s.x / 50)
    const upright = (x: number, z: number, w = post, d = post) =>
      panel(w, top - tray, d, [x, tray, z], { round: 0.002 })
    const level = (w: number, d: number, y: number, x: number, z: number) =>
      panel(w, post * 0.8, d, [x, y, z], { round: 0.002 })
    const half = side - post / 2
    return assemble(
      fitted(
        {
          glass: [
            ...[-1, 1].map((sign) => ({
              ...panel(thick, pane, deep - post, [
                sign * side,
                tray + post / 2,
                (front + back) / 2,
              ]),
              thin: true,
            })),
            // A fixed pane and the door.
            ...[-1, 1].map((sign) => ({
              ...panel(half - 0.004, pane, thick, [(sign * half) / 2, tray + post / 2, front]),
              thin: true,
            })),
          ],
          ceramic: [
            skin(
              [
                outside(0, 0.003),
                outside(0.003, 0),
                outside(tray - 0.008, 0),
                outside(tray - 0.002, 0.003),
                outside(tray, 0.008),
                outside(tray, rim),
                outside(tray - 0.004, rim + 0.006),
                { ...outside(low + 0.004, rim + 0.02), light: 0.9 },
                { ...outside(low, rim + 0.04), light: 0.92 },
                { ...outside(low - 0.002, s.x * 0.3), light: 0.97 },
              ],
              { thin: true },
            ),
          ],
          frame: [
            ...[-1, 1].flatMap((sign) => [
              upright(sign * side, front),
              upright(sign * side, back + post / 2),
              level(post * 0.8, deep - post, tray, sign * side, (front + back) / 2),
              level(post * 0.8, deep - post, top - post * 0.8, sign * side, (front + back) / 2),
            ]),
            level(2 * half, post * 0.8, tray, 0, front),
            level(2 * half, post * 0.8, top - post * 0.8, 0, front),
            { ...upright(0, front, post * 0.35, post * 0.5), thin: true },
            // The door handle.
            bar(Math.min(0.4, s.y / 5), handle * 0.3, 1, [
              half * 0.16,
              s.y * 0.48,
              s.z / 2 - handle * 0.3,
            ]),
            ...[-1, 1].map((sign) =>
              bar(handle + post / 2, handle * 0.2, 2, [
                half * 0.16,
                s.y * 0.48 + sign * Math.min(0.16, s.y / 13),
                s.z / 2 - handle * 0.3 - (handle + post / 2) / 2,
              ]),
            ),
            // The pipe with the large shower head.
            pipe(
              [
                [0, mix, rail],
                [0, (mix + s.y) / 2, rail],
                [0, s.y - 0.06, rail],
                [0, s.y - r - 0.002, rail + 0.05],
                [0, s.y - r, rail + arm * 0.6],
                [0, s.y - r - 0.004, rail + arm * 0.94],
                [0, s.y - 0.05, rail + arm],
              ],
              r,
              56,
            ),
            bar(0.012, head, 1, [0, s.y - 0.055, rail + arm]),
            // The mixer, and the small shower head on its hose.
            bar(Math.min(0.26, s.x * 0.3), r * 2, 0, [0, mix, rail]),
            ...[-1, 1].flatMap((sign): Piece[] => [
              bar(0.035, r * 2.4, 0, [sign * Math.min(0.14, s.x * 0.16), mix, rail]),
              bar(0.045, r * 1.3, 2, [sign * Math.min(0.07, s.x * 0.08), mix, back + 0.0225]),
            ]),
            bar(0.045, r * 1.2, 2, [0, s.y * 0.85, back + 0.0225]),
            bar(0.03, r * 1.9, 1, [0, s.y * 0.76, rail]),
            ...hose([r * 3, s.y * 0.77, rail + 0.03], [0.03, mix - 0.01, rail], r * 0.55),
            bar(Math.min(0.17, s.y / 12), r, 1, [r * 3, s.y * 0.77, rail + 0.03], r * 0.8),
            bar(0.018, r * 3.6, 2, [r * 3, s.y * 0.77 + Math.min(0.1, s.y / 20), rail + 0.04]),
            bar(0.003, Math.min(0.045, s.x / 12), 1, [0, low + 0.002, back + s.z * 0.3]),
          ],
        },
        s,
      ),
    )
  },
}

/** Hangs in a loop from one end to the other. */
const hose = (from: At, to: At, radius: number): Piece[] => {
  const low = Math.max(0.25, to[1] - 0.45)
  const at = range(13).map((i): At => {
    const t = i / 12
    const sag = Math.sin(Math.PI * t) ** 0.8
    const straight = from[1] + (to[1] - from[1]) * t
    return [
      from[0] + (to[0] - from[0]) * t + 0.07 * sag,
      straight - Math.max(0, straight - low) * sag * 0.85,
      from[2] + (to[2] - from[2]) * t,
    ]
  })
  return [pipe(at, radius, 48)]
}

export const bathroom = [toilet, washbasin, bath, shower]
