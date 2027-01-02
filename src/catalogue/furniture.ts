/** The seven adjustable items. Only lengths follow the size; boards, legs and edges keep theirs. */
import { CylinderGeometry } from 'three'
import type { Vec3 } from '@/contracts'
import { type At, assemble, bar, inlay, type Piece, panel, piping, stuffed } from './detail'
import { CARPET, LACQUER, LINEN, METAL, TWEED, WOOD } from './finishes'
import { board, cushion, merge, projectUv } from './shapes'
import type { Finish, GeneratedType, Part } from './starter-type'
import { BedSymbol, RugSymbol, SofaSymbol } from './symbols'

const OAK = '#c09a6b'
const WHITE = '#eeece6'
const STEEL = '#4a4d4f'

const size = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
const part = (id: string, color: string, finish: Finish): Part => ({
  id,
  label: `catalogue:parts.${id}`,
  color,
  finish,
})
const wooden = (id: string) => part(id, OAK, WOOD)
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const
const range = (count: number) => Array.from({ length: count }, (_, i) => i)

/** Legs of `side` metres in the corners, `inset` from the edges. */
const legs = ({ x: w, z: d }: Vec3, height: number, side: number, inset = 0) =>
  CORNERS.map(([sx, sz]) =>
    board(side, height, side, [
      sx * (w / 2 - inset - side / 2),
      0,
      sz * (d / 2 - inset - side / 2),
    ]),
  )

const table: GeneratedType = {
  id: 'catalogue.table',
  label: 'catalogue:types.table',
  category: 'furniture',
  mount: 'floor',
  size: size(1400, 750, 800),
  parts: [{ ...wooden('body'), label: 'catalogue:parts.top' }, wooden('legs')],
  build(s) {
    const top = Math.min(0.03, s.y / 4)
    const side = Math.min(0.06, s.x / 5, s.z / 5)
    const rail = Math.min(0.07, s.y / 6)
    const inset = side / 2
    const y = s.y - top - rail
    return {
      body: board(s.x, top, s.z, [0, s.y - top, 0]),
      legs: merge([
        ...legs(s, s.y - top, side, inset),
        ...[-1, 1].flatMap((sign) => [
          board(s.x - 2 * (inset + side), rail, 0.02, [0, y, sign * (s.z / 2 - side)]),
          board(0.02, rail, s.z - 2 * (inset + side), [sign * (s.x / 2 - side), y, 0]),
        ]),
      ]),
    }
  },
}

const bed: GeneratedType = {
  id: 'catalogue.bed',
  label: 'catalogue:types.bed',
  category: 'furniture',
  mount: 'floor',
  size: size(1600, 900, 2100),
  parts: [wooden('body'), part('bedding', '#8fa3a8', LINEN), part('sheet', '#f3f0ea', LINEN)],
  Symbol: BedSymbol,
  /** The size is the whole bed: a low one has no headboard showing above the pillows. */
  build(s) {
    const pillow = Math.min(0.12, s.y / 4)
    const mattress = Math.min(0.5, s.y - pillow * 0.8)
    const leg = mattress * 0.25
    const headboard = Math.min(0.05, s.z / 10)
    const length = s.z - headboard
    const middle = headboard / 2
    const duvet = length * 0.66
    const pillows = s.x > 1.2 ? 2 : 1
    const width = s.x / pillows
    return {
      body: merge([
        board(s.x, s.y, headboard, [0, 0, -s.z / 2 + headboard / 2]),
        board(s.x, mattress * 0.35, length, [0, leg, middle]),
        ...legs(s, leg, Math.min(0.07, s.x / 5), 0.01),
      ]),
      bedding: cushion(
        s.x - 0.01,
        mattress * 0.4,
        duvet,
        [0, mattress * 0.63, s.z / 2 - duvet / 2 - 0.005],
        0.04,
      ),
      sheet: merge([
        cushion(s.x - 0.04, mattress * 0.45, length - 0.03, [0, mattress * 0.55, middle], 0.05),
        ...range(pillows).map((i) =>
          cushion(
            Math.min(0.75, width - 0.1),
            pillow,
            Math.min(0.42, length * 0.25),
            [
              (i - (pillows - 1) / 2) * width,
              mattress - pillow * 0.2,
              -length / 2 + middle + 0.03 + Math.min(0.42, length * 0.25) / 2,
            ],
            0.06,
          ),
        ),
      ]),
    }
  },
}

const sofa: GeneratedType = {
  id: 'catalogue.sofa',
  label: 'catalogue:types.sofa',
  category: 'furniture',
  mount: 'floor',
  size: size(2100, 820, 900),
  parts: [{ ...part('body', '#8b9a8c', TWEED), label: 'catalogue:parts.fabric' }, wooden('legs')],
  Symbol: SofaSymbol,
  /** A wider sofa gets more cushions. They keep their shape, as do the arms and the legs. */
  build(s) {
    const leg = Math.min(0.13, s.y / 6)
    const seat = Math.min(0.45, s.y * 0.57)
    const arm = Math.min(0.18, s.x / 6)
    const back = Math.min(0.14, s.z / 5)
    const thickness = Math.min(0.18, (seat - leg) * 0.6)
    const inner = s.x - 2 * arm
    const seats = Math.max(1, Math.round(inner / 0.8))
    const width = inner / seats
    const depth = s.z - back
    const pad = Math.min(0.23, depth / 3.2)
    const armTop = Math.min(s.y * 0.95, seat + 0.16)
    const rail = seat - thickness - leg
    const cord = Math.min(0.0035, thickness / 20)
    const at = (i: number) => (i - (seats - 1) / 2) * width
    return assemble({
      body: [
        stuffed(s.x - 0.03, s.y * 0.92 - leg, back, [0, leg, -s.z / 2 + back / 2], {
          round: 0.05,
          bulge: [0, 0.004, 0.006],
          detail: [8, 4, 2],
        }),
        stuffed(inner + 0.02, rail, depth - 0.05, [0, leg, back / 2 - 0.025], {
          round: 0.012,
          detail: [4 * seats, 1, 4],
        }),
        ...[-1, 1].map((sign) =>
          stuffed(arm, armTop - leg, s.z, [sign * (s.x / 2 - arm / 2), leg, 0], {
            round: 0.055,
            bulge: [0.008, 0.012, 0.006],
            folds: 0.0015,
            seed: 11 + sign,
            detail: [2, 5, 8],
          }),
        ),
        ...range(seats).flatMap((i) => {
          const y = seat - thickness
          const wide = width - 0.008
          return [
            stuffed(wide, thickness + 0.02, depth - 0.004, [at(i), y + 0.002, back / 2], {
              round: 0.05,
              bulge: [0.004, 0.03, 0.014],
              folds: 0.0035,
              seed: 21 + i,
              detail: [12, 1, 10],
            }),
            piping(
              wide - 0.012,
              depth - 0.018,
              [at(i), y + thickness * 0.8, back / 2 + 0.002],
              0.04,
              cord,
            ),
            stuffed(
              width - 0.014,
              s.y - seat + 0.01,
              pad,
              [at(i), seat - 0.01, -s.z / 2 + back + pad / 2 - 0.02],
              {
                round: 0.085,
                bulge: [0.004, 0.02, 0.05],
                folds: 0.006,
                lean: Math.min(0.2, pad),
                seed: 41 + i,
                detail: [12, 8, 1],
              },
            ),
          ]
        }),
      ],
      legs: CORNERS.map(([sx, sz]) =>
        bar(leg, 0.021, 1, [sx * (s.x / 2 - 0.09), leg / 2, sz * (s.z / 2 - 0.09)], 0.013),
      ),
    })
  },
}

type Style = {
  handle: 'upright' | 'level'
  /** Flat fronts, or a frame around a deeper panel. */
  front: 'flat' | 'framed'
  base: 'legs' | 'plinth'
}

/** A bar on two posts that ends at `z`. */
function handleBar(length: number, grip: number, [x, y, z]: At, axis: 0 | 1): Piece[] {
  const thick = Math.min(0.0055, grip / 4)
  const reach = length / 2 - Math.min(0.02, length / 6)
  const post = grip - thick
  return [
    bar(length, thick, axis, [x, y, z - thick]),
    ...[-reach, reach].map((by) =>
      bar(post, thick * 0.8, 2, [
        x + (axis === 0 ? by : 0),
        y + (axis === 1 ? by : 0),
        z - thick - post / 2,
      ]),
    ),
  ]
}

/** One door or drawer front. */
function frontPanel(w: number, h: number, d: number, at: At, framed: boolean, shift: number) {
  if (!framed) return [panel(w, h, d, at, { shift })]
  const [x, y, z] = at
  const rim = Math.min(0.075, w / 4, h / 4)
  return [
    ...[-1, 1].map((sign) => panel(rim, h, d, [x + sign * (w / 2 - rim / 2), y, z], { shift })),
    ...[0, h - rim].map((up) => panel(w - 2 * rim, rim, d, [x, y + up, z], { shift })),
    inlay(w - 2 * rim, h - 2 * rim, d * 0.4, [x, y + rim, z - d * 0.3]),
  ]
}

/** A closed box with doors or drawers of equal size between its sides, below a wider top. */
function cabinet(s: Vec3, columns: number, rows: number, style: Style) {
  const gap = 0.004
  const grip = Math.min(0.03, s.z / 8)
  const front = Math.min(0.02, s.z / 8)
  const top = Math.min(0.025, s.y / 10)
  const over = Math.min(0.006, s.x / 60)
  const base = Math.min(style.base === 'legs' ? 0.13 : 0.07, s.y / 7)
  const side = Math.min(0.019, s.x / 20)
  const depth = s.z - grip - front
  const face = s.z / 2 - grip
  const wide = s.x - 2 * over
  const width = (wide - 2 * side - gap) / columns
  const height = (s.y - base - top - gap) / rows
  const fronts: Piece[] = []
  const handles: Piece[] = []
  for (const column of range(columns)) {
    for (const row of range(rows)) {
      const x = (column - (columns - 1) / 2) * width
      const y = base + gap / 2 + row * height
      const at: At = [x, y + gap / 2, face - front / 2 - 0.002]
      fronts.push(
        ...frontPanel(
          width - gap,
          height - gap,
          front,
          at,
          style.front === 'framed',
          1 + row + column * rows,
        ),
      )
      if (style.handle === 'level') {
        const length = Math.min(0.2, width / 2)
        handles.push(...handleBar(length, grip, [x, y + height * 0.6, s.z / 2], 0))
      } else {
        // Doors open in pairs, so neighbouring handles meet. The last one of an odd number is alone.
        const sign = column % 2 === 0 && columns > 1 ? 1 : -1
        const length = Math.min(0.24, height / 3)
        const from = Math.min(1, height * 0.5) + length / 2
        const edge = Math.min(0.0375, width / 8)
        const across = x + sign * (width / 2 - edge)
        handles.push(...handleBar(length, grip, [across, y + from, s.z / 2], 1))
      }
    }
  }
  const box = s.y - base - top
  const thick = Math.min(0.04, s.x / 8, s.z / 8)
  const foot = (across: number, size: number) =>
    across / 2 - size / 2 - Math.min(0.012, across / 20)
  return assemble({
    body: [
      // The sides reach as far as the fronts, which lie between them.
      ...[-1, 1].map((sign) =>
        panel(
          side,
          box,
          depth + front,
          [sign * (wide / 2 - side / 2), base, -s.z / 2 + (depth + front) / 2],
          { grain: 1, shift: 20 + sign },
        ),
      ),
      panel(wide - 2 * side, box, depth - 0.006, [0, base, -s.z / 2 + (depth - 0.006) / 2]),
      panel(s.x, top, s.z - grip + over, [0, s.y - top, (over - grip) / 2], { round: 0.003 }),
      ...(style.base === 'legs'
        ? [
            ...CORNERS.map(([sx, sz]) =>
              panel(thick, base, thick, [
                sx * foot(wide, thick),
                0,
                -grip / 2 + sz * foot(s.z - grip, thick),
              ]),
            ),
            panel(wide - 2 * thick, base * 0.3, 0.018, [0, base * 0.7, face - 0.021]),
          ]
        : [panel(wide, base, depth - 0.03, [0, 0, -s.z / 2 + (depth - 0.03) / 2])]),
    ],
    fronts,
    handles,
  })
}

const cabinetParts = (color: string, finish: Finish) => [
  part('body', color, finish),
  part('fronts', color, finish),
  part('handles', STEEL, METAL),
]

const wardrobe: GeneratedType = {
  id: 'catalogue.wardrobe',
  label: 'catalogue:types.wardrobe',
  category: 'furniture',
  mount: 'floor',
  size: size(1200, 2000, 600),
  parts: cabinetParts(WHITE, LACQUER),
  options: [
    { id: 'doors', label: 'catalogue:options.doors', kind: 'number', min: 1, max: 8, default: 2 },
  ],
  build: (s, { doors }) =>
    cabinet(s, Number(doors), 1, { handle: 'upright', front: 'framed', base: 'plinth' }),
}

const chest: GeneratedType = {
  id: 'catalogue.chest',
  label: 'catalogue:types.chest',
  category: 'furniture',
  mount: 'floor',
  size: size(900, 800, 450),
  parts: cabinetParts(OAK, WOOD),
  options: [
    {
      id: 'drawers',
      label: 'catalogue:options.drawers',
      kind: 'number',
      min: 1,
      max: 8,
      default: 4,
    },
  ],
  build: (s, { drawers }) =>
    cabinet(s, 1, Number(drawers), { handle: 'level', front: 'flat', base: 'legs' }),
}

const shelf: GeneratedType = {
  id: 'catalogue.shelf',
  label: 'catalogue:types.shelf',
  category: 'furniture',
  mount: 'floor',
  size: size(800, 1800, 300),
  parts: [wooden('body'), part('back', WHITE, LACQUER)],
  options: [
    {
      id: 'shelves',
      label: 'catalogue:options.shelves',
      kind: 'number',
      min: 0,
      max: 12,
      default: 4,
    },
    { id: 'back', label: 'catalogue:options.back', kind: 'boolean', default: true },
  ],
  /** `shelves` are the boards between the lowest and the highest one. */
  build(s, { shelves, back }) {
    const thick = Math.min(0.02, s.x / 8, s.y / 8)
    const panel = back ? Math.min(0.006, s.z / 8) : 0
    const inner = s.x - 2 * thick
    const levels = Number(shelves) + 1
    return {
      body: merge([
        ...[-1, 1].map((sign) => board(thick, s.y, s.z, [sign * (s.x / 2 - thick / 2), 0, 0])),
        ...range(levels + 1).map((i) =>
          board(inner, thick, s.z - panel, [0, ((s.y - thick) * i) / levels, panel / 2]),
        ),
      ]),
      ...(back && { back: board(inner, s.y, panel, [0, 0, -s.z / 2 + panel / 2]) }),
    }
  },
}

const rug: GeneratedType = {
  id: 'catalogue.rug',
  label: 'catalogue:types.rug',
  category: 'furniture',
  mount: 'floor',
  size: size(2000, 12, 1400),
  parts: [{ ...part('body', '#b9a68c', CARPET), label: 'catalogue:parts.pile' }],
  options: [{ id: 'round', label: 'catalogue:options.round', kind: 'boolean', default: false }],
  solid: false,
  Symbol: RugSymbol,
  build: (s, { round }) => ({
    body: round
      ? projectUv(
          new CylinderGeometry(0.5, 0.5, s.y, 64).scale(s.x, 1, s.z).translate(0, s.y / 2, 0),
        )
      : board(s.x, s.y, s.z),
  }),
}

export const furniture = [table, bed, sofa, wardrobe, chest, shelf, rug]
