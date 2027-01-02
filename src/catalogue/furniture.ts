/** The seven adjustable items. Only lengths follow the size; boards, legs and edges keep theirs. */
import { CylinderGeometry } from 'three'
import type { Vec3 } from '@/contracts'
import { CANVAS, CARPET, LACQUER, LINEN, METAL, WOOD } from './finishes'
import { board, cushion, merge, projectUv, rod } from './shapes'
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
  parts: [{ ...part('body', '#8b9a8c', CANVAS), label: 'catalogue:parts.fabric' }, wooden('legs')],
  Symbol: SofaSymbol,
  build(s) {
    const leg = Math.min(0.1, s.y / 6)
    const seat = Math.min(0.42, s.y * 0.55)
    const arm = Math.min(0.16, s.x / 6)
    const back = Math.min(0.18, s.z / 5)
    const thickness = Math.min(0.16, (seat - leg) * 0.5)
    const inner = s.x - 2 * arm
    const seats = Math.max(1, Math.round(inner / 0.75))
    const width = inner / seats
    const depth = s.z - back
    const lean = Math.min(0.16, depth / 4)
    const at = (i: number) => (i - (seats - 1) / 2) * width
    return {
      body: merge([
        cushion(s.x, s.y - leg, back, [0, leg, -s.z / 2 + back / 2], 0.05),
        board(inner, seat - thickness - leg, depth - 0.03, [0, leg, back / 2 - 0.015]),
        ...[-1, 1].map((sign) =>
          cushion(arm, Math.min(s.y, seat + 0.18) - leg, s.z, [sign * (s.x / 2 - arm / 2), leg, 0]),
        ),
        ...range(seats).flatMap((i) => [
          cushion(width - 0.008, thickness, depth, [at(i), seat - thickness, back / 2], 0.045),
          cushion(
            width - 0.02,
            (s.y - seat) * 0.92,
            lean,
            [at(i), seat, -s.z / 2 + back + lean / 2],
            0.06,
          ),
        ]),
      ]),
      legs: merge(
        CORNERS.map(([sx, sz]) =>
          rod(0.022, 0.016, leg, [sx * (s.x / 2 - 0.07), 0, sz * (s.z / 2 - 0.07)], 12),
        ),
      ),
    }
  },
}

/** A closed box on a plinth, with doors or drawers of equal size in front of it. */
function cabinet(s: Vec3, columns: number, rows: number, handle: 'upright' | 'level') {
  const gap = 0.003
  const grip = Math.min(0.025, s.z / 8)
  const front = Math.min(0.019, s.z / 8)
  const top = Math.min(0.02, s.y / 10)
  const plinth = Math.min(0.06, s.y / 8)
  const depth = s.z - grip - front
  const face = s.z / 2 - grip
  const width = s.x / columns
  const height = (s.y - plinth - top) / rows
  const fronts = []
  const handles = []
  for (const column of range(columns)) {
    for (const row of range(rows)) {
      const x = (column - (columns - 1) / 2) * width
      const y = plinth + row * height
      fronts.push(board(width - gap, height - gap, front, [x, y + gap / 2, face - front / 2]))
      if (handle === 'level') {
        const length = Math.min(0.16, width / 2)
        handles.push(board(length, 0.012, grip, [x, y + height * 0.6, face + grip / 2]))
      } else {
        // Doors open in pairs, so neighbouring handles meet. The last one of an odd number is alone.
        const sign = column % 2 === 0 && columns > 1 ? 1 : -1
        const length = Math.min(0.2, height / 3)
        const from = Math.min(1, height * 0.5)
        const edge = Math.min(0.04, width / 4)
        handles.push(
          board(0.012, length, grip, [x + sign * (width / 2 - edge), y + from, face + grip / 2]),
        )
      }
    }
  }
  return {
    body: merge([
      board(s.x, s.y - plinth - top, depth, [0, plinth, -s.z / 2 + depth / 2]),
      board(s.x, top, s.z - grip, [0, s.y - top, -grip / 2]),
      board(s.x, plinth, depth * 0.95, [0, 0, -s.z / 2 + (depth * 0.95) / 2]),
    ]),
    fronts: merge(fronts),
    handles: merge(handles),
  }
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
  build: (s, { doors }) => cabinet(s, Number(doors), 1, 'upright'),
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
  build: (s, { drawers }) => cabinet(s, 1, Number(drawers), 'level'),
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
