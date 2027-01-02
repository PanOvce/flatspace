/** Desk, TV, floor lamp and curtains. */
import {
  BufferGeometry,
  Float32BufferAttribute,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three'
import { assemble, bar, cutPanel, type Piece, panel } from './detail'
import { LACQUER, LINEN, METAL } from './finishes'
import { cabinet, part, range, STEEL, size, WHITE, wooden } from './furniture'
import { fitted, pipe, type Section, skin } from './smooth'
import type { GeneratedType } from './starter-type'
import { CurtainSymbol, DeskSymbol, LampSymbol, TvSymbol } from './symbols'

const WARM = '#ffdcae'

const desk: GeneratedType = {
  id: 'catalogue.desk',
  label: 'catalogue:types.desk',
  category: 'furniture',
  mount: 'floor',
  size: size(1400, 740, 700),
  parts: [
    { ...wooden('body'), label: 'catalogue:parts.top' },
    { ...part('fronts', WHITE, LACQUER), label: 'catalogue:parts.drawers' },
    part('handles', STEEL, METAL),
    part('legs', STEEL, METAL),
  ],
  Symbol: DeskSymbol,
  /** Drawers at the right, where there is room for them, and steel frames as legs. */
  build(s) {
    const top = Math.min(0.028, s.y / 8)
    const thick = Math.min(0.028, s.x / 20, s.z / 20)
    const inset = Math.min(0.05, s.x / 14)
    const under = s.y - top
    const unit = Math.min(0.4, s.x * 0.34)
    const deep = s.z - 0.06
    const drawers = cabinet({ x: unit, y: under - 0.004, z: deep }, 1, 3, {
      handle: 'level',
      front: 'flat',
      base: 'legs',
    })
    const move = (pieces: Piece[]) => {
      for (const { shape } of pieces) shape.translate(s.x / 2 - inset - unit / 2, 0, 0)
      return pieces
    }
    const planks = Math.max(1, Math.round(s.z / 0.16))
    const plank = s.z / planks
    const x = -s.x / 2 + inset + thick / 2
    const frame = s.z - 0.08
    return assemble({
      body: range(planks).map((i) =>
        panel(s.x, top, plank, [0, under, (i - (planks - 1) / 2) * plank], {
          round: 0.001,
          shift: i + 3,
          grain: 0,
        }),
      ),
      fronts: move([...drawers.body, ...drawers.fronts]),
      handles: move(drawers.handles),
      legs: [
        ...[-1, 1].map((sign) =>
          panel(thick, under, thick, [x, 0, sign * (frame / 2 - thick / 2)], { grain: 1 }),
        ),
        panel(thick, thick, frame - 2 * thick, [x, under - thick, 0]),
        panel(thick, thick, frame - 2 * thick, [x, 0.06, 0]),
        // Holds the legs upright, at the back.
        cutPanel(
          s.x - 2 * inset - unit - thick,
          Math.min(0.09, under / 5),
          thick * 0.6,
          [
            (-thick / 2 - unit) / 2 + thick / 2,
            under - Math.min(0.1, under / 4),
            -frame / 2 + 0.02,
          ],
          [5, 1, 1],
        ),
      ],
    })
  },
}

const tv: GeneratedType = {
  id: 'catalogue.tv',
  label: 'catalogue:types.tv',
  category: 'furniture',
  mount: 'wall',
  size: size(1230, 710, 70),
  parts: [part('frame', '#3a3d40', METAL)],
  materials: {
    screen: () =>
      new MeshStandardMaterial({ color: '#39414a', roughness: 0.2, vertexColors: true }),
  },
  Symbol: TvSymbol,
  /** A thin picture on a wall bracket, with the electronics in the lower half of its back. */
  build(s) {
    const slim = Math.min(0.022, s.z * 0.4)
    const rim = Math.min(0.007, s.x / 60, s.y / 60)
    const chin = rim * 2
    const front = s.z / 2
    const back = s.z - slim
    const picture = new PlaneGeometry(s.x - 2 * rim, s.y - rim - chin, 24, 14)
      .toNonIndexed()
      .translate(0, (chin + s.y - rim) / 2, front)
    // A dark screen shows the room, brighter towards one corner.
    const at = picture.getAttribute('position')
    const own = Float32Array.from({ length: at.count }, (_, i) => {
      const t = at.getX(i) / s.x + at.getY(i) / s.y - 0.5
      return 0.16 + 0.5 * Math.max(0, Math.min(1, 0.5 + t * 0.8)) ** 2
    })
    const edge = Math.min(0.0012, slim / 8)
    return assemble({
      frame: [
        panel(s.x, s.y, slim - edge, [0, 0, front - edge - (slim - edge) / 2], { round: 0.003 }),
        ...[-1, 1].map((sign) =>
          panel(rim, s.y, slim / 2, [sign * (s.x / 2 - rim / 2), 0, front - slim / 4], {
            round: 0.0008,
          }),
        ),
        panel(s.x - 2 * rim, rim, slim / 2, [0, s.y - rim, front - slim / 4], { round: 0.0008 }),
        panel(s.x - 2 * rim, chin, slim / 2, [0, 0, front - slim / 4], { round: 0.0008 }),
        panel(s.x * 0.72, s.y * 0.5, back * 0.6, [0, s.y * 0.06, front - slim - back * 0.3], {
          round: 0.01,
        }),
        panel(s.x * 0.3, s.y * 0.4, back, [0, s.y * 0.3, -s.z / 2 + back / 2]),
      ],
      screen: [{ shape: picture, own, thin: true }],
    })
  },
}

const floorLamp: GeneratedType = {
  id: 'catalogue.floor-lamp',
  label: 'catalogue:types.floor-lamp',
  category: 'lamps',
  mount: 'floor',
  size: size(420, 1600, 420),
  parts: [part('shade', '#ece2cf', LINEN), { ...part('stand', STEEL, METAL) }],
  // The bulb, in the middle of the shade.
  light: { position: size(0, 1450, 0), color: WARM, lumens: 800 },
  glow: { shade: { color: WARM, intensity: 0.5 } },
  Symbol: LampSymbol,
  build(s) {
    const shade = Math.min(0.3, s.y * 0.3)
    const wide = Math.min(s.x, s.z)
    const from = s.y - shade
    const thick = 0.003
    const pole = Math.min(0.011, wide / 20)
    const base = Math.min(0.022, s.y / 30)
    const round = (y: number, part: number, inset = 0, light = 1): Section => ({
      y,
      w: s.x * part - 2 * inset,
      back: (-s.z * part) / 2 + inset,
      front: (s.z * part) / 2 - inset,
      light,
    })
    const narrow = 0.8
    const disc = 0.64
    const arm = (s.x * narrow) / 2 - thick
    const ring = s.y - Math.min(0.03, shade / 6)
    return assemble(
      fitted(
        {
          shade: [
            skin(
              [
                round(from, 1, thick),
                round(from, 1),
                round(from + 0.008, 1 - 0.0015),
                round(from + 0.009, 1, 0.0012),
                round((from + s.y) / 2, (1 + narrow) / 2, 0.001),
                round(s.y - 0.009, narrow, 0.0012),
                round(s.y - 0.008, narrow),
                round(s.y, narrow),
                round(s.y, narrow, thick),
                round(from, 1, thick),
              ],
              { caps: [false, false], thin: true },
            ),
          ],
          stand: [
            skin([
              round(0, disc, 0.002),
              round(0.003, disc),
              round(base - 0.006, disc),
              round(base - 0.002, disc, 0.002),
              round(base, disc, 0.008),
              round(base + 0.002, 0.14),
              round(base + 0.012, 0.09),
            ]),
            bar(ring - base, pole, 1, [0, (ring + base) / 2, 0]),
            ...range(3).map((i) => {
              const angle = (i / 3) * 2 * Math.PI
              return pipe(
                [
                  [0, ring, 0],
                  [Math.cos(angle) * arm, ring, Math.sin(angle) * arm * (s.z / s.x)],
                ],
                pole * 0.28,
                2,
              )
            }),
            bar(0.06, pole * 1.6, 1, [0, s.y - shade * 0.62, 0]),
          ],
        },
        s,
      ),
    )
  },
}

/** Metres of cloth for each fold. */
const FOLD = 0.105
/** Space behind the cloth. */
const SILL = 0.045
const ACROSS = 12
const DOWN = 9

/** Hanging cloth from `x` to `x + w`. Both sides are closed, and the folds deepen downwards. */
function cloth(x: number, w: number, top: number, depth: number, seed: number): Piece {
  const folds = Math.max(2, Math.round(w / FOLD))
  const columns = folds * ACROSS
  const thick = Math.min(0.003, depth / 10)
  const positions: number[] = []
  const own: number[] = []
  const index: number[] = []
  const reach = depth / 2 - thick / 2
  // Free of the window sill and the skirting board behind it.
  const off = SILL / 2
  for (const side of [1, -1]) {
    for (let row = 0; row <= DOWN; row++) {
      const down = row / DOWN
      for (let i = 0; i <= columns; i++) {
        const t = i / columns
        // Real folds are not all alike. The uneven part fades out at the seams.
        const uneven = Math.sin(t * 9 + seed) * 0.5 + Math.sin(t * 23 + seed * 2.3) * 0.3
        const wave = t * folds * 2 * Math.PI + uneven * (0.5 + 0.6 * down) * Math.sin(Math.PI * t)
        const swing = Math.sin(wave)
        const deep = reach * (0.72 + 0.28 * down) * (1 - 0.16 * Math.abs(uneven) * down)
        positions.push(
          x + w * t + Math.cos(wave) * 0.006 * down * Math.sin(Math.PI * t),
          top * (1 - down),
          off + deep * swing + (side * thick) / 2,
        )
        own.push(0.86 + 0.14 * side * swing)
      }
    }
  }
  const row = columns + 1
  const back = row * (DOWN + 1)
  for (let j = 0; j < DOWN; j++) {
    for (let i = 0; i < columns; i++) {
      const a = j * row + i
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
      const b = back + a
      index.push(b, b + 1, b + row, b + 1, b + row + 1, b + row)
    }
  }
  const shape = new BufferGeometry()
    .setIndex(index)
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.computeVertexNormals()
  return { shape, own: Float32Array.from(own), thin: true, grain: 1 }
}

const curtains: GeneratedType = {
  id: 'catalogue.curtains',
  label: 'catalogue:types.curtains',
  category: 'furniture',
  mount: 'floor',
  size: size(2200, 2450, 140),
  parts: [
    { ...part('fabric', '#ddd6c8', LINEN), label: 'catalogue:parts.fabric' },
    part('rod', STEEL, METAL),
  ],
  options: [{ id: 'closed', label: 'catalogue:options.closed', kind: 'boolean', default: false }],
  Symbol: CurtainSymbol,
  /** Two lengths of cloth on a rod. Open, they hang at the sides and leave the window free. */
  build(s, { closed }) {
    const rod = Math.min(0.012, s.y / 40, s.z / 8)
    const knob = Math.min(rod * 1.9, s.z / 3)
    const y = s.y - knob
    const end = knob * 1.7
    const inner = s.x - 2 * end - 0.02
    const wide = closed ? inner / 2 - 0.002 : Math.min(inner * 0.24, 0.75)
    const top = y - rod - 0.014
    const deep = Math.max(s.z * 0.4, s.z - SILL)
    const rings = Math.max(2, Math.round(wide / FOLD) + 1)
    return assemble(
      fitted(
        {
          fabric: [
            cloth(-inner / 2, wide, top, deep, 1),
            cloth(inner / 2 - wide, wide, top, deep, 4),
          ],
          rod: [
            bar(s.x - 2 * knob, rod, 0, [0, y, 0]),
            ...[-1, 1].flatMap((sign): Piece[] => [
              {
                shape: new SphereGeometry(knob, 20, 14).translate(sign * (s.x / 2 - knob), y, 0),
                thin: true,
              },
              bar(s.z / 2, rod * 0.6, 2, [sign * (inner / 2 + 0.006), y, -s.z / 4]),
              bar(0.006, rod * 1.9, 2, [sign * (inner / 2 + 0.006), y, -s.z / 2 + 0.003]),
              ...range(rings).flatMap((i) => {
                const x = sign * (inner / 2 - 0.008 - (i / (rings - 1)) * (wide - 0.016))
                return [
                  bar(0.007, rod * 1.45, 0, [x, y, 0]),
                  bar(0.02, 0.0016, 1, [x, y - rod - 0.01, 0]),
                ]
              }),
            ]),
          ],
        },
        s,
      ),
    )
  },
}

export const living = [desk, tv, floorLamp, curtains]
