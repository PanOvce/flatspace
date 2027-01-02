/**
 * Kitchen cabinets, worktops and appliances. Package K decides where they stand. Pieces stand side
 * by side, so worktops and plinths have flat ends, and fronts cover the whole width.
 */
import {
  BoxGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Path,
  RingGeometry,
  Shape,
  TubeGeometry,
  Vector3,
} from 'three'
import type { Vec3 } from '@/contracts'
import { type At, assemble, bar, type Piece, panel } from './detail'
import { LACQUER, QUARTZ, STAINLESS } from './finishes'
import { handleBar } from './furniture'
import type { Finish, GeneratedType, Part } from './starter-type'
import { KitchenSymbol } from './symbols'

const part = (id: string, color: string, finish: Finish): Part => ({
  id,
  label: `kitchen:${id}`,
  color,
  finish,
})
// Projects saved before there were materials say "paint" in these colours, see `currentFinish`.
const body = part('body', '#e2ded3', LACQUER)
const front = part('front', '#70877e', LACQUER)
const metal = part('metal', '#afb6b9', STAINLESS)
const glass = part('glass', '#232c32', { ...LACQUER, glossiness: 0.9 })
const stone = part('stone', '#eee8da', QUARTZ)
const trim = part('trim', '#394542', LACQUER)

/** Space between fronts. */
const GAP = 0.003
/** Above this width a cabinet has two doors. */
const ONE_DOOR = 0.62

const grip = (s: Vec3) => Math.min(0.028, s.z / 8)
const thickness = (s: Vec3) => Math.min(0.02, s.z / 8)
/** Where the outside of the fronts is. Handles reach from here to the end of the size. */
const face = (s: Vec3) => s.z / 2 - grip(s)

/** The box behind the fronts. Base cabinets are open at the top, where the worktop lies. */
function carcass(s: Vec3, open = false): Piece[] {
  const side = Math.min(0.018, s.x / 12, s.y / 12)
  const deep = s.z - grip(s) - thickness(s) - 0.002
  const z = -s.z / 2 + deep / 2
  const wide = s.x - 2 * side
  const lip = 0.003
  return [
    ...[-1, 1].flatMap((sign) => {
      const x = sign * (s.x / 2 - side / 2)
      return [
        panel(side, s.y, deep - lip, [x, 0, z - lip / 2], { round: 0.001 }),
        // Seen through the gap to the next cabinet, whose shade isn't known here.
        dimmed(panel(side, s.y, lip, [x, 0, z + deep / 2 - lip / 2], { round: 0.0005 }), () => 0.4),
      ]
    }),
    panel(wide, side, deep, [0, 0, z]),
    panel(wide, s.y - 2 * side, side, [0, side, -s.z / 2 + side / 2]),
    open
      ? panel(wide, side, Math.min(0.04, deep / 6), [
          0,
          s.y - side,
          -s.z / 2 + deep - Math.min(0.02, deep / 12),
        ])
      : panel(wide, side, deep, [0, s.y - side, z]),
  ]
}

/** A front from `from` to `to` above the floor of the cabinet, at column `at` of `columns`. */
function door(s: Vec3, from: number, to: number, at = 0, columns = 1): Piece {
  const wide = s.x / columns
  return panel(
    wide - GAP,
    to - from - GAP,
    thickness(s),
    [(at - (columns - 1) / 2) * wide, from + GAP / 2, face(s) - thickness(s) / 2],
    { round: 0.0015, shift: at + 1, grain: 1 },
  )
}
const level = (s: Vec3, y: number, at = 0, columns = 1) => {
  const wide = s.x / columns
  return handleBar(
    Math.min(0.28, wide * 0.5),
    grip(s),
    [(at - (columns - 1) / 2) * wide, y, s.z / 2],
    0,
  )
}
/** Upright, on the side where the door opens. */
const upright = (s: Vec3, length: number, middle: number) =>
  handleBar(length, grip(s), [s.x / 2 - Math.min(0.05, s.x / 6), middle, s.z / 2], 1)

const columnsOf = (s: Vec3) => (s.x > ONE_DOOR ? 2 : 1)
const each = <T>(count: number, make: (i: number) => T[]) =>
  Array.from({ length: count }, (_, i) => make(i)).flat()
/** From the edge of a front to the middle of its handle. */
const inFrom = (height: number) => Math.min(0.045, height / 4)

/** Doors over the whole height, with handles near the top or the bottom. */
function doors(s: Vec3, handlesOnTop: boolean) {
  const columns = columnsOf(s)
  const y = handlesOnTop ? s.y - inFrom(s.y) : inFrom(s.y)
  return {
    front: each(columns, (i) => [door(s, 0, s.y, i, columns)]),
    metal: each(columns, (i) => level(s, y, i, columns)),
  }
}

/** Drawers above each other. The top one is for cutlery, and lower if there are several. */
function drawers(s: Vec3, count: number) {
  const first = count > 2 ? 0.6 : 1
  const unit = s.y / (count - 1 + first)
  const tops = Array.from({ length: count }, (_, i) => s.y - (i ? first + i - 1 : 0) * unit)
  return {
    front: tops.map((top, i) => door(s, tops[i + 1] ?? 0, top)),
    metal: tops.flatMap((top) => level(s, top - inFrom(unit * first))),
  }
}

/** Two doors above each other, with their handles around the gap. */
function stacked(s: Vec3, split: number) {
  const length = (height: number) => Math.min(0.4, height * 0.4)
  const [low, high] = [length(split), length(s.y - split)]
  const off = (height: number) => Math.min(0.06, height / 10)
  return {
    fronts: [door(s, 0, split), door(s, split, s.y)],
    handles: [
      ...upright(s, low, split - off(split) - low / 2),
      ...upright(s, high, split + off(s.y - split) + high / 2),
    ],
  }
}

/** A stone slab with flat ends and a slightly round front edge. Lies at `back` to `to`. */
function edge(w: number, h: number, back: number, to: number): Piece {
  const r = Math.min(0.003, h / 4)
  // Drawn from the side, and pulled out to the width. The front is at the left.
  const side = new Shape()
  side.moveTo(-back, 0)
  side.lineTo(-to + r, 0)
  side.quadraticCurveTo(-to, 0, -to, r)
  side.lineTo(-to, h - r)
  side.quadraticCurveTo(-to, h, -to + r, h)
  side.lineTo(-back, h)
  const shape = new ExtrudeGeometry(side, { depth: w, bevelEnabled: false, curveSegments: 3 })
  return { shape: shape.rotateY(Math.PI / 2).translate(-w / 2, 0, 0), grain: 0 }
}

/** A rectangle with round corners, seen from above. */
function outline<T extends Path>(path: T, w: number, d: number, z: number, r: number): T {
  const [x, y] = [-w / 2, -z - d / 2]
  path.moveTo(x + r, y)
  path.lineTo(x + w - r, y)
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
  path.lineTo(x + w, y + d - r)
  path.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2)
  path.lineTo(x + r, y + d)
  path.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI)
  path.lineTo(x, y + r)
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5)
  return path
}
/** A lying shape of this height, with its lower side at `y`. */
const lying = (shape: Shape, height: number, y: number) =>
  new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 8 })
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0)

/** Gives a piece its own shade, by the height of each point. */
function dimmed(piece: Piece, light: (y: number) => number): Piece {
  const position = piece.shape.getAttribute('position')
  const own = Float32Array.from({ length: position.count }, (_, i) => light(position.getY(i)))
  return { ...piece, own }
}

/** A tap with a high arch, standing at (0, y, z) and reaching forward. */
function tap(y: number, z: number, forward: number): Piece[] {
  const r = forward / 2
  const rise = 0.2
  const points = [new Vector3(0, y, z), new Vector3(0, y + rise * 0.5, z)]
  for (let i = 0; i <= 10; i++) {
    const angle = Math.PI * (1 - i / 10)
    points.push(new Vector3(0, y + rise + Math.sin(angle) * r * 1.1, z + r + Math.cos(angle) * r))
  }
  const neck = new TubeGeometry(new CatmullRomCurve3(points), 40, 0.011, 14)
  return [
    { shape: neck, thin: true },
    bar(0.012, 0.027, 1, [0, y + 0.006, z]),
    bar(0.09, 0.019, 1, [0, y + 0.045, z]),
    bar(0.035, 0.0135, 1, [0, y + rise - 0.014, z + forward]),
    bar(0.03, 0.011, 0, [0.03, y + 0.06, z]),
    bar(0.085, 0.0045, 1, [0.043, y + 0.095, z]),
  ]
}

const ring = (radius: number, line: number, [x, y, z]: At): Piece => ({
  shape: new RingGeometry(radius - line, radius, 48).rotateX(-Math.PI / 2).translate(x, y, z),
  thin: true,
})

const size = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
const type = (
  kind: string,
  rest: Pick<GeneratedType, 'mount' | 'size' | 'parts' | 'build' | 'options'>,
): GeneratedType => ({
  id: `kitchen.${kind}`,
  label: `kitchen:${kind}`,
  category: 'kitchen',
  Symbol: KitchenSymbol,
  ...rest,
})

export const kitchen: GeneratedType[] = [
  type('filler', {
    mount: 'floor',
    size: size(100, 760, 600),
    parts: [front],
    // Without a handle, so it ends where the fronts beside it do.
    build(s) {
      const deep = s.z - grip(s) - thickness(s) - 0.001
      const box = panel(s.x, s.y, deep, [0, 0, (deep - s.z) / 2], { round: 0.001 })
      return assemble({ front: [box, door(s, 0, s.y)] })
    },
  }),
  type('base', {
    mount: 'floor',
    size: size(600, 760, 600),
    parts: [body, front, metal],
    options: [
      { kind: 'number', id: 'drawers', label: 'kitchen:drawers', min: 0, max: 5, default: 0 },
    ],
    build(s, { drawers: count }) {
      const fronts = Number(count) > 0 ? drawers(s, Number(count)) : doors(s, true)
      return assemble({ body: carcass(s, true), ...fronts })
    },
  }),
  type('oven', {
    mount: 'floor',
    size: size(600, 760, 600),
    parts: [body, front, metal, glass],
    build(s) {
      const thick = thickness(s)
      const strip = Math.min(0.1, s.y / 6)
      const low = Math.max(s.y / 6, s.y - 0.6)
      const window = s.y - strip - low
      const rim = Math.min(0.012, window / 20)
      const z = face(s)
      const middle = s.y - strip / 2
      const knob = Math.min(0.019, strip / 4, s.x / 20)
      return assemble({
        body: carcass(s, true),
        front: [door(s, 0, low)],
        metal: [
          // The controls, and a thin frame below the glass.
          door(s, s.y - strip, s.y),
          panel(s.x - GAP, rim, thick, [0, low + GAP / 2, z - thick / 2]),
          ...handleBar(
            s.x * 0.8,
            grip(s),
            [0, s.y - strip - Math.min(0.045, window / 6), s.z / 2],
            0,
          ),
          ...[-1, 1].flatMap((sign) => [
            bar(grip(s) * 0.7, knob, 2, [sign * s.x * 0.34, middle, z + grip(s) * 0.35]),
          ]),
        ],
        glass: [
          panel(s.x - GAP, window - rim - GAP, thick, [0, low + rim + GAP / 2, z - thick / 2]),
          // The clock.
          panel(s.x * 0.2, strip * 0.4, 0.002, [0, middle - strip * 0.2, z], { round: 0.0005 }),
        ],
      })
    },
  }),
  type('wall', {
    mount: 'wall',
    size: size(600, 720, 340),
    parts: [body, front, metal],
    build: (s) => assemble({ body: carcass(s), ...doors(s, false) }),
  }),
  type('tall', {
    mount: 'floor',
    size: size(600, 2060, 600),
    parts: [body, front, metal],
    build(s) {
      // In line with the lower side of the upper cabinets.
      const { fronts, handles } = stacked(s, s.y * 0.65)
      return assemble({ body: carcass(s), front: fronts, metal: handles })
    },
  }),
  type('fridge', {
    mount: 'floor',
    size: size(600, 2060, 600),
    parts: [body, metal, glass],
    build(s) {
      const { fronts, handles } = stacked(s, s.y * 0.36)
      const deep = Math.min(0.006, s.z / 30)
      return assemble({
        body: carcass(s),
        metal: [...fronts, ...handles],
        // The dark seal behind the doors.
        glass: [
          panel(s.x * 0.97, s.y * 0.99, deep, [
            0,
            s.y * 0.005,
            face(s) - thickness(s) - deep / 2 + 0.001,
          ]),
        ],
      })
    },
  }),
  type('worktop', {
    mount: 'surface',
    size: size(600, 40, 600),
    parts: [stone],
    build: (s) => assemble({ stone: [edge(s.x, s.y, -s.z / 2, s.z / 2)] }),
  }),
  // The basin reaches down into the cabinet, and the tap stands on top. The size is the worktop's.
  type('sink', {
    mount: 'surface',
    size: size(600, 40, 600),
    parts: [stone, metal, glass],
    build(s) {
      const w = Math.min(0.5, s.x * 0.84)
      const d = Math.min(0.38, s.z * 0.64)
      const z = Math.min(0.03, s.z * 0.05)
      const r = Math.min(0.045, w / 5, d / 5)
      const deep = 0.17
      const rim = Math.min(0.012, w / 20, d / 20)
      const strip = s.z / 2 - Math.min(0.03, s.z / 20)
      const slab = new Shape()
      slab.moveTo(-s.x / 2, -strip)
      slab.lineTo(s.x / 2, -strip)
      slab.lineTo(s.x / 2, s.z / 2)
      slab.lineTo(-s.x / 2, s.z / 2)
      slab.holes.push(outline(new Path(), w, d, z, r))
      const around = (by: number, hole: number) => {
        const shape = outline(new Shape(), w + 2 * by, d + 2 * by, z, r + by)
        shape.holes.push(outline(new Path(), w - 2 * hole, d - 2 * hole, z, r - hole))
        return shape
      }
      const floor = s.y - deep
      const inside = (y: number) => 0.55 + 0.45 * Math.max(0, Math.min(1, (y - floor) / deep)) ** 2
      const back = z - d / 2 - Math.min(0.055, (s.z / 2 + z - d / 2) / 2)
      return assemble({
        stone: [
          { shape: lying(slab, s.y, 0), grain: 0, thin: true },
          { ...edge(s.x, s.y, strip, s.z / 2), thin: true },
        ],
        metal: [
          { shape: lying(around(rim, 0.002), 0.002, s.y), thin: true },
          dimmed({ shape: lying(around(0, 0.002), deep, floor), thin: true }, inside),
          dimmed(
            { shape: lying(outline(new Shape(), w, d, z, r), 0.002, floor), thin: true },
            () => 0.72,
          ),
          ring(0.045, 0.012, [0, floor + 0.0035, z]),
          ...tap(s.y, back, z - back),
        ],
        glass: [bar(0.002, 0.034, 1, [0, floor + 0.0025, z])],
      })
    },
  }),
  // The glass lies on the worktop, above its size.
  type('hob', {
    mount: 'surface',
    size: size(600, 40, 600),
    parts: [stone, glass, metal],
    build(s) {
      const w = Math.min(0.58, s.x * 0.96)
      const d = Math.min(0.51, s.z * 0.85)
      const thick = 0.005
      const y = s.y + thick + 0.0004
      const zone = Math.min(w, d)
      return assemble({
        stone: [{ ...edge(s.x, s.y, -s.z / 2, s.z / 2), thin: true }],
        glass: [panel(w, thick, d, [0, s.y, 0], { round: 0.0015 })],
        metal: [
          ...(
            [
              [-1, -1, 0.15],
              [1, -1, 0.19],
              [-1, 1, 0.19],
              [1, 1, 0.15],
            ] as const
          ).flatMap(([x, z, r]) => {
            const at: At = [x * w * 0.25, y, z * d * 0.22 - d * 0.04]
            return [ring(zone * r, 0.0016, at), ring(zone * 0.02, 0.0012, at)]
          }),
          ...[-3, -1, 1, 3].map((i) => ring(zone * 0.014, 0.0012, [i * zone * 0.045, y, d * 0.44])),
        ],
      })
    },
  }),
  type('plinth', {
    mount: 'floor',
    size: size(600, 100, 540),
    parts: [trim],
    // It stands back below the cabinets, in their shade.
    build: (s) =>
      assemble({
        trim: [
          dimmed({ shape: new BoxGeometry(s.x, s.y, s.z).translate(0, s.y / 2, 0) }, (y) =>
            y > s.y / 2 ? 0.5 : 0.85,
          ),
        ],
      }),
  }),
]
