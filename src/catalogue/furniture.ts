/** The seven adjustable items. Only lengths follow the size; boards, legs and edges keep theirs. */
import { CylinderGeometry } from 'three'
import type { Vec3 } from '@/contracts'
import {
  type At,
  assemble,
  bar,
  cutPanel,
  inlay,
  type Piece,
  panel,
  piping,
  stuffed,
  tapered,
} from './detail'
import { CARPET, LACQUER, LINEN, METAL, TWEED, WOOD } from './finishes'
import { board, projectUv } from './shapes'
import type { Finish, GeneratedType, Part } from './starter-type'
import { BedSymbol, RugSymbol, SofaSymbol } from './symbols'

export const OAK = '#c09a6b'
export const WHITE = '#eeece6'
export const STEEL = '#4a4d4f'

export const size = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
export const part = (id: string, color: string, finish: Finish): Part => ({
  id,
  label: `catalogue:parts.${id}`,
  color,
  finish,
})
export const wooden = (id: string) => part(id, OAK, WOOD)
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const
export const range = (count: number) => Array.from({ length: count }, (_, i) => i)

/** Legs of `side` metres in the corners, `inset` from the edges, thinner at the floor. */
const legs = ({ x: w, z: d }: Vec3, height: number, side: number, inset = 0) =>
  CORNERS.map(([sx, sz], i) =>
    tapered(
      panel(
        side,
        height,
        side,
        [sx * (w / 2 - inset - side / 2), 0, sz * (d / 2 - inset - side / 2)],
        { round: 0.004, shift: 30 + i, grain: 1 },
      ),
      0.68,
    ),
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
    const long = s.x >= s.z
    // The top is glued together from planks, along its longer side.
    const across = long ? s.z : s.x
    const planks = Math.max(1, Math.round(across / 0.16))
    const plank = across / planks
    return assemble({
      body: range(planks).map((i) => {
        const at = (i - (planks - 1) / 2) * plank
        return long
          ? panel(s.x, top, plank, [0, s.y - top, at], { round: 0.001, shift: i, grain: 0 })
          : panel(plank, top, s.z, [at, s.y - top, 0], { round: 0.001, shift: i, grain: 2 })
      }),
      legs: [
        ...legs(s, s.y - top, side, inset),
        ...[-1, 1].flatMap((sign) => [
          cutPanel(
            s.x - 2 * (inset + side),
            rail,
            0.02,
            [0, y, sign * (s.z / 2 - side)],
            [6, 2, 1],
          ),
          cutPanel(
            0.02,
            rail,
            s.z - 2 * (inset + side),
            [sign * (s.x / 2 - side), y, 0],
            [1, 2, 4],
          ),
        ]),
      ],
    })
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
    const pillow = Math.min(0.14, s.y / 4)
    const mattress = Math.min(0.5, s.y - pillow * 0.8)
    const leg = mattress * 0.25
    const headboard = Math.min(0.05, s.z / 10)
    const length = s.z - headboard
    const middle = headboard / 2
    const over = Math.min(0.025, s.x / 30)
    const pillows = s.x > 1.2 ? 2 : 1
    const width = s.x / pillows
    const deep = Math.min(0.46, length * 0.25)
    // The duvet leaves the pillows free and is turned back at the top.
    const duvet = length - deep - Math.min(0.06, length * 0.03)
    const turned = Math.min(0.28, duvet * 0.25)
    const lift = Math.min(0.055, pillow * 0.4)
    const hem = mattress * 0.62
    const post = Math.min(0.06, s.x / 10)
    const wide = s.x - 2 * over
    const rail = Math.min(0.03, s.x / 20)
    const low = leg * 0.9
    const boards = Math.max(1, Math.round((s.y - low) / 0.17))
    const board = (s.y - low) / boards
    return assemble({
      body: [
        ...[-1, 1].map((sign) =>
          panel(post, s.y, headboard, [sign * (s.x / 2 - post / 2), 0, -s.z / 2 + headboard / 2], {
            round: 0.005,
            shift: 5 + sign,
          }),
        ),
        ...range(boards).map((i) =>
          cutPanel(
            s.x - 2 * post,
            board - 0.004,
            headboard * 0.5,
            [0, low + i * board, -s.z / 2 + headboard / 2],
            [8, 2, 1],
            { shift: 9 + i },
          ),
        ),
        ...[-1, 1].map((sign) =>
          cutPanel(
            rail,
            mattress * 0.35,
            length - over,
            [sign * (wide / 2 - rail / 2), leg, middle - over / 2],
            [1, 2, 8],
            { shift: 15 + sign },
          ),
        ),
        cutPanel(
          wide - 2 * rail,
          mattress * 0.35,
          rail,
          [0, leg, s.z / 2 - over - rail / 2],
          [6, 2, 1],
        ),
        // Keeps the floor from being seen through the bed.
        panel(wide - 2 * rail, 0.02, length - rail - over, [0, leg, middle]),
        ...legs({ ...s, x: wide, z: s.z - 2 * over }, leg, Math.min(0.06, s.x / 6), 0.01),
      ],
      bedding: [
        stuffed(s.x - 0.014, mattress + lift - hem, duvet, [0, hem, s.z / 2 - duvet / 2], {
          round: 0.055,
          bulge: [0.006, lift * 0.3, 0.008],
          folds: 0.004,
          creases: lift * 0.5,
          seed: 3,
          detail: [27, 1, 23],
        }),
      ],
      sheet: [
        stuffed(
          wide - 0.02,
          mattress * 0.45 - 0.015,
          length - over - 0.01,
          [0, mattress * 0.55, middle - over / 2],
          { round: 0.045, bulge: [0, 0.006, 0], detail: [5, 1, 12] },
        ),
        // The back of the duvet, where it is turned over.
        stuffed(
          s.x,
          mattress + lift * 1.2 - hem,
          turned,
          [0, hem - 0.004, s.z / 2 - duvet + turned / 2 - 0.012],
          {
            round: 0.022,
            bulge: [0, 0.008, 0.006],
            folds: 0.002,
            creases: 0.01,
            seed: 8,
            detail: [18, 1, 4],
          },
        ),
        ...range(pillows).map((i) =>
          stuffed(
            Math.min(0.75, width - Math.min(0.08, width / 5)),
            pillow,
            deep,
            [
              (i - (pillows - 1) / 2) * width,
              mattress - pillow * 0.2,
              -s.z / 2 + headboard + 0.01 + deep / 2,
            ],
            {
              round: pillow / 2.6,
              bulge: [0.004, 0.07, 0.004],
              folds: 0.006,
              lean: -0.07,
              seed: 31 + i,
              detail: [10, 1, 7],
            },
          ),
        ),
      ],
    })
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
export function handleBar(length: number, grip: number, [x, y, z]: At, axis: 0 | 1): Piece[] {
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
export function cabinet(s: Vec3, columns: number, rows: number, style: Style) {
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
  return {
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
  }
}

export const cabinetParts = (color: string, finish: Finish) => [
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
    assemble(cabinet(s, Number(doors), 1, { handle: 'upright', front: 'framed', base: 'plinth' })),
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
    assemble(cabinet(s, 1, Number(drawers), { handle: 'level', front: 'flat', base: 'legs' })),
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
    const set = Math.min(0.004, s.z / 40)
    return assemble({
      body: [
        ...[-1, 1].map((sign) =>
          cutPanel(
            thick,
            s.y,
            s.z,
            [sign * (s.x / 2 - thick / 2), 0, 0],
            [1, Math.max(6, levels * 4), 3],
            { grain: 1, shift: 3 + sign },
          ),
        ),
        // A little behind the sides, as in a real one.
        ...range(levels + 1).map((i) =>
          cutPanel(
            inner,
            thick,
            s.z - panel - set,
            [0, ((s.y - thick) * i) / levels, (panel - set) / 2],
            [8, 1, 3],
            { grain: 0, shift: 7 + i },
          ),
        ),
      ],
      ...(back && {
        back: [
          cutPanel(
            inner,
            s.y,
            panel,
            [0, 0, -s.z / 2 + panel / 2],
            [6, Math.max(6, levels * 4), 1],
          ),
        ],
      }),
    })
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
