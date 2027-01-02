/**
 * Our own textures, calculated instead of downloaded, so there are no files and no licences.
 *
 * A pattern only says how a spot differs from the material's colour. Any colour therefore works
 * with any pattern, and the average on the wall is the colour the user picked.
 */
import { cloud, hash, mod, nearest, noise } from './noise'

/** `tone` multiplies the colour (1 is unchanged), `height` is in millimetres. */
export type Spot = { tone: number | [red: number, green: number, blue: number]; height: number }
/** `u` and `v` run from 0 to 1 over one repeat, `v` upwards. Must repeat without a seam. */
export type Pattern = (u: number, v: number) => Spot

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const step = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

export const plaster: Pattern = (u, v) => {
  const rough = cloud(u, v, 24, 24, 4, 1)
  return { tone: 0.97 + rough * 0.06, height: rough * 2.5 }
}

/** The fine unevenness a paint roller leaves. */
export const rolled: Pattern = (u, v) => {
  const fine = cloud(u, v, 110, 110, 2, 3)
  const wide = cloud(u, v, 3, 3, 3, 4)
  return { tone: 0.985 + wide * 0.02 + fine * 0.01, height: fine * 0.35 }
}

/** One veneer sheet: soft lines of uneven width and strength, fine fibres and short dark pores. */
export const wood: Pattern = (u, v) => {
  const wave = noise(u, v * 4, 1, 4, 21)
  const broad = noise(u * 2, v * 9, 2, 9, 22)
  const lines = 0.5 + 0.5 * Math.sin((v * 11 + wave * 4) * Math.PI * 2)
  const fibre = noise(u * 8, v * 150, 8, 150, 23)
  const pore = step(0.74, 0.95, noise(u * 46, v * 230, 46, 230, 24))
  const g = 0.3 * lines * broad + 0.26 * broad + 0.44 * fibre - pore * 0.24
  return { tone: [0.8 + g * 0.42, 0.75 + g * 0.52, 0.67 + g * 0.64], height: g * 0.12 }
}

/** How far inside an edge, as 0 in the gap to 1 on the piece. Sizes in millimetres. */
const inside = (distance: number, gap: number, bevel: number) =>
  step(gap / 2, gap / 2 + bevel, distance)
const toEdge = (x: number, y: number, width: number, height: number) =>
  Math.min(x, width - x, y, height - y)

let sheet: Float32Array | undefined
const SHEET = 512
/** Wood grain from a prepared sheet, because a floor needs more than a million values. */
function floorGrain(u: number, v: number) {
  if (!sheet) {
    sheet = new Float32Array(SHEET * SHEET)
    for (let i = 0; i < sheet.length; i++) {
      const x = ((i % SHEET) + 0.5) / SHEET
      const y = (Math.floor(i / SHEET) + 0.5) / SHEET
      const bend = cloud(x, y, 2, 4, 2, 41)
      const lines = 0.5 + 0.5 * Math.sin((y * 14 + bend * 4) * Math.PI * 2)
      const fibre = noise(x * 6, y * 128, 6, 128, 42)
      sheet[i] = 0.3 * lines + 0.25 * bend + 0.45 * fibre
    }
  }
  const x = Math.floor(mod(u, 1) * SHEET)
  return sheet[Math.floor(mod(v, 1) * SHEET) * SHEET + x] as number
}

/** One piece of wood in a floor. `along` and `across` are in millimetres on that piece. */
function piece(along: number, across: number, length: number, width: number, seed: number): Spot {
  const solid = inside(toEdge(along, across, length, width), 1.2, 2)
  const g = floorGrain(along / 1700 + hash(seed, 1), across / 420 + hash(seed, 2))
  const tone = (0.9 + hash(seed, 3) * 0.2) * (0.84 + g * 0.32) * (0.5 + 0.5 * solid)
  const warm = 0.97 + hash(seed, 4) * 0.06
  return {
    tone: [tone * warm, tone * (0.96 + g * 0.06), (tone * (0.9 + g * 0.14)) / warm],
    height: solid * 0.5,
  }
}

/**
 * Long boards along `u`, `rows` in one repeat of `width` by `height` millimetres, and `count` after
 * each other in every row.
 */
export const boards =
  (width: number, height: number, rows: number, count = 1): Pattern =>
  (u, v) => {
    const row = Math.min(rows - 1, Math.floor(v * rows))
    const board = height / rows
    const along = mod(u + hash(row, 7, 5), 1) * count
    const index = Math.min(count - 1, Math.floor(along))
    const length = width / count
    return piece(
      (along - index) * length,
      v * height - row * board,
      length,
      board,
      1 + row * count + index,
    )
  }

/** Blocks `ratio` times as long as wide. One repeat is 2 × `ratio` blocks wide. */
export const herringbone =
  (size: number, ratio: number): Pattern =>
  (u, v) => {
    const period = 2 * ratio
    const unit = size / period
    const x = u * period
    const y = v * period
    const i = Math.floor(x)
    const j = Math.floor(y)
    const k = mod(i - j, period)
    const flat = k < ratio
    const back = flat ? k : period - 1 - k
    const along = (back + (flat ? x - i : y - j)) * unit
    const across = (flat ? y - j : x - i) * unit
    const start = flat ? [mod(i - back, period), j] : [i, mod(j - back, period)]
    const seed = 1 + (start[0] as number) * 100 + (start[1] as number) * 2 + (flat ? 1 : 0)
    return piece(along, across, ratio * unit, unit, seed)
  }

/** Squares of `strips` strips that turn from square to square. */
export const mosaic =
  (size: number, strips: number): Pattern =>
  (u, v) => {
    const i = Math.min(1, Math.floor(u * 2))
    const j = Math.min(1, Math.floor(v * 2))
    const square = size / 2
    const x = u * size - i * square
    const y = v * size - j * square
    const [along, side] = (i + j) % 2 ? [y, x] : [x, y]
    const width = square / strips
    const strip = Math.min(strips - 1, Math.floor(side / width))
    return piece(along, side - strip * width, square, width, 1 + i * 50 + j * 20 + strip)
  }

type Grid = {
  /** One repeat in millimetres. */
  width: number
  height: number
  columns: number
  rows: number
  gap: number
  /** Part of a piece by which every second row is moved. Needs an even number of rows. */
  shift?: number
}
type Laid = { solid: number; seed: number }

function laid({ width, height, columns, rows, gap, shift = 0 }: Grid, u: number, v: number): Laid {
  const row = Math.min(rows - 1, Math.floor(v * rows))
  const x = mod(u * columns + (row % 2) * shift, columns)
  const column = Math.min(columns - 1, Math.floor(x))
  const w = width / columns
  const h = height / rows
  const edge = toEdge((x - column) * w, (v * rows - row) * h, w, h)
  return { solid: inside(edge, gap, 1.5), seed: 1 + column * 64 + row }
}

/** `joint` is how bright the joints are compared with the tiles. */
export const tiles =
  (grid: Grid, joint: number, variation: number): Pattern =>
  (u, v) => {
    const { solid, seed } = laid(grid, u, v)
    const tile =
      1 + (hash(seed, 4) - 0.5) * variation + (cloud(u, v, 8, 8, 4, 9) - 0.5) * variation * 1.5
    return { tone: joint + (tile - joint) * solid, height: solid * 1.2 }
  }

export const bricks =
  (grid: Grid): Pattern =>
  (u, v) => {
    const rough = cloud(u, v, 30, 30, 4, 31)
    const { solid, seed } = laid(grid, u + (rough - 0.5) * 0.004, v)
    const shade = 0.72 + hash(seed, 5) * 0.5 + (rough - 0.5) * 0.5
    const warm = hash(seed, 6) * 0.16
    const mortar = 1.3 + rough * 0.3
    const blend = (brick: number, factor: number) =>
      mortar * factor + (brick - mortar * factor) * solid
    return {
      tone: [blend(shade, 0.85), blend(shade * (1 - warm), 1.5), blend(shade * (1 - warm), 1.9)],
      height: solid * 5 + rough * 2.5,
    }
  }

export const marble: Pattern = (u, v) => {
  const warp = cloud(u, v, 3, 3, 5, 51)
  const wave = (turns: number, by: number) =>
    1 - Math.abs(Math.sin((u * turns + v * 2 + warp * by) * Math.PI))
  const vein = wave(1, 3.4) ** 14 * 0.5 + wave(3, 5) ** 30 * 0.3
  const tone = 1.02 - vein * (0.4 + cloud(u, v, 5, 5, 3, 52)) + (warp - 0.5) * 0.12
  return { tone: [tone, tone, tone + vein * 0.03], height: 0 }
}

export const granite: Pattern = (u, v) => {
  const { id, distance } = nearest(u * 90, v * 90, 90, 90, 61)
  const tone = 0.65 + id * 0.55 + cloud(u, v, 6, 6, 3, 62) * 0.3 - distance * 0.1
  return { tone, height: 0 }
}

export const terrazzo: Pattern = (u, v) => {
  const chip = nearest(u * 22, v * 22, 22, 22, 71)
  const size = 0.2 + chip.id * 0.22
  const ragged = (noise(u * 110, v * 110, 110, 110, 72) - 0.5) * 0.16
  const amount = 1 - step(size - 0.03, size + 0.03, chip.distance + ragged)
  const kind = (chip.id * 7919) % 1
  const colour: [number, number, number] =
    kind < 0.35 ? [0.5, 0.5, 0.52] : kind < 0.7 ? [0.85, 0.6, 0.45] : [1.12, 1.1, 1.05]
  const ground = 0.97 + noise(u * 200, v * 200, 200, 200, 73) * 0.06
  const tone = colour.map((c) => ground + (c - ground) * amount) as typeof colour
  return { tone, height: 0 }
}

export const concrete: Pattern = (u, v) => {
  const blotch = cloud(u, v, 3, 3, 6, 81)
  const pore = nearest(u * 40, v * 40, 40, 40, 82)
  const hole = pore.id > 0.72 ? 1 - step(0.04, 0.13, pore.distance) : 0
  return { tone: 0.78 + blotch * 0.44 - hole * 0.25, height: blotch * 1.5 - hole * 1.5 }
}

export const stripes: Pattern = (u, v) => {
  const x = mod(u * 4, 1)
  const band = step(0.24, 0.25, x) - step(0.74, 0.75, x)
  return {
    tone: 1.05 - band * 0.16 + (noise(u * 160, v * 160, 160, 160, 91) - 0.5) * 0.04,
    height: 0,
  }
}

/** Small leaves in two directions, every second row moved by half. */
export const leaves: Pattern = (u, v) => {
  const row = Math.floor(v * 4)
  const x = mod(u * 4 + (row % 2) * 0.5, 1) - 0.5
  const y = mod(v * 4, 1) - 0.5
  const leaf = (angle: number, dx: number) => {
    const a = (x - dx) * Math.cos(angle) + y * Math.sin(angle)
    const b = -(x - dx) * Math.sin(angle) + y * Math.cos(angle)
    const width = 0.1 * (1 - (a / 0.27) ** 2)
    const body = 1 - step(-0.012, 0.012, Math.abs(b) - Math.max(0, width))
    return Math.abs(a) < 0.27 ? body * step(0.004, 0.012, Math.abs(b)) : 0
  }
  const shape = Math.max(leaf(1, -0.14), leaf(Math.PI - 1, 0.14))
  return { tone: [1.05 - shape * 0.42, 1.05 - shape * 0.3, 1.05 - shape * 0.4], height: 0 }
}

/** Threads over and under each other. `count` threads each way, an even number. */
export const weave =
  (count: number, depth: number): Pattern =>
  (u, v) => {
    const x = u * count
    const y = v * count
    const over = (Math.floor(x) + Math.floor(y)) % 2 === 0
    const ridge = (t: number) => Math.sin(mod(t, 1) * Math.PI)
    const height = over ? ridge(y) * (0.55 + 0.45 * ridge(x)) : ridge(x) * (0.55 + 0.45 * ridge(y))
    const thread = over
      ? noise(u * 6, Math.floor(y), 6, count, 101)
      : noise(Math.floor(x), v * 6, count, 6, 102)
    // Yarn is never dyed quite evenly, which keeps cloth alive from further away.
    const mottled = cloud(u, v, 14, 14, 3, 103)
    return {
      tone: 0.66 + height * 0.22 + thread * 0.22 + mottled * 0.12,
      height: height * depth,
    }
  }

/** Thick wool yarn for sofas. Every thread is spun from lighter and darker fibres. */
export const tweed: Pattern = (u, v) => {
  const count = 150
  const x = u * count + (noise(u * 30, v * 30, 30, 30, 105) - 0.5) * 0.5
  const y = v * count + (noise(u * 30, v * 30, 30, 30, 106) - 0.5) * 0.5
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const over = mod(i + j, 2) === 0
  const ridge = (t: number) => Math.sin(mod(t, 1) * Math.PI)
  const height = over ? ridge(y) * (0.5 + 0.5 * ridge(x)) : ridge(x) * (0.5 + 0.5 * ridge(y))
  // One stitch is lighter or darker than the next, and a few stand out.
  const stitch = hash(mod(i, count), mod(j, count), 107)
  const fleck = stitch > 0.985 ? 0.1 : 0
  const fibre = noise(u * 300, v * 300, 300, 300, 108)
  const worn = cloud(u, v, 4, 4, 3, 109)
  return {
    tone: 0.5 + height * 0.36 + stitch * 0.2 + fibre * 0.1 + worn * 0.08 + fleck,
    height: height * 1.1 + fibre * 0.25,
  }
}

/** Loops of yarn: carpets, wool and bouclé. */
export const loops =
  (count: number, depth: number): Pattern =>
  (u, v) => {
    const { distance, id } = nearest(u * count, v * count, count, count, 111)
    const top = 1 - clamp(distance) ** 2
    const worn = cloud(u, v, 3, 3, 3, 112)
    return { tone: 0.62 + top * 0.34 + id * 0.1 + worn * 0.12, height: top * depth }
  }

export const brushed: Pattern = (u, v) => {
  const line = noise(u * 3, v * 256, 3, 256, 121) * 0.6 + noise(u * 8, v * 128, 8, 128, 122) * 0.4
  return { tone: 0.92 + line * 0.16, height: line * 0.03 }
}

export type Pixels = {
  width: number
  height: number
  /** RGBA, row 0 at `v` = 0. Brightest value is 255 for more precision. */
  color: Uint8Array<ArrayBuffer>
  normal: Uint8Array<ArrayBuffer>
  /** Multiply the material's colour with this, so that the average is right. */
  gain: [number, number, number]
}

const STEPS = 4096
/** Linear 0 to 1 as a screen colour from 0 to 255, prepared because textures have many pixels. */
const SRGB = Uint8Array.from({ length: STEPS + 1 }, (_, i) => {
  const v = i / STEPS
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
})

/** Calculates one repeat. `millimetres` is its real width, for the slopes of the normal map. */
export function render(
  pattern: Pattern,
  width: number,
  height: number,
  millimetres: number,
): Pixels {
  const count = width * height
  const tones = new Float32Array(count * 3)
  const heights = new Float32Array(count)
  const sum = [0, 0, 0]
  let peak = 0
  for (let i = 0; i < count; i++) {
    const spot = pattern(((i % width) + 0.5) / width, (Math.floor(i / width) + 0.5) / height)
    heights[i] = spot.height
    for (let c = 0; c < 3; c++) {
      const tone = Math.max(0, typeof spot.tone === 'number' ? spot.tone : (spot.tone[c] as number))
      tones[i * 3 + c] = tone
      sum[c] = (sum[c] as number) + tone
      peak = Math.max(peak, tone)
    }
  }
  const color = new Uint8Array(count * 4)
  const normal = new Uint8Array(count * 4)
  // Two pixels lie between the heights that are compared.
  const slope = width / millimetres / 2
  for (let i = 0; i < count; i++) {
    const x = i % width
    const y = Math.floor(i / width)
    const left = heights[x ? i - 1 : i + width - 1] as number
    const right = heights[x < width - 1 ? i + 1 : i + 1 - width] as number
    const below = heights[y ? i - width : i + count - width] as number
    const above = heights[y < height - 1 ? i + width : x] as number
    const dx = (left - right) * slope
    const dy = (below - above) * slope
    const length = Math.sqrt(dx * dx + dy * dy + 1)
    for (let c = 0; c < 3; c++) {
      const part = (tones[i * 3 + c] as number) / peak
      color[i * 4 + c] = SRGB[Math.round(part * STEPS)] as number
    }
    normal[i * 4] = Math.round((dx / length / 2 + 0.5) * 255)
    normal[i * 4 + 1] = Math.round((dy / length / 2 + 0.5) * 255)
    normal[i * 4 + 2] = Math.round((1 / length / 2 + 0.5) * 255)
    color[i * 4 + 3] = normal[i * 4 + 3] = 255
  }
  const gain = sum.map((s) => (peak * count) / s) as Pixels['gain']
  return { width, height, color, normal, gain }
}
