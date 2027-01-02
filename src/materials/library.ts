/** The materials that come with the app. */
import type { MaterialDefinition } from '@/contracts'
import { PAINT } from '@/core'
import * as p from './patterns'

/** What the registry has no field for. */
export type Look = {
  pattern?: p.Pattern
  /** Height of one repeat divided by its width. */
  aspect?: number
  metalness?: number
  opacity?: number
  /** Pixels across one repeat. Fine patterns need more. */
  pixels?: number
}
type Entry = Look & Omit<MaterialDefinition, 'id' | 'label' | 'order' | 'maps'>

/** In the order shown to the user. */
export const CATEGORIES = [
  'paint',
  'wood',
  'parquet',
  'tile',
  'stone',
  'concrete',
  'brick',
  'wallpaper',
  'carpet',
  'metal',
  'fabric',
  'glass',
]

const entry = (
  category: string,
  color: string,
  glossiness: number,
  tileSize: number,
  look: Look = {},
): Entry => ({ category, color, glossiness, tileSize, ...look })

const wood = { pattern: p.wood, aspect: 0.5, pixels: 768 }
const boards = { pattern: p.boards(3600, 1800, 12, 2), aspect: 0.5, pixels: 1280 }
const square = { width: 1200, height: 1200, columns: 4, rows: 4, gap: 3 }
const metro = { width: 800, height: 800, columns: 4, rows: 8, gap: 2.5, shift: 0.5 }
const glazed = (grid: Parameters<typeof p.tiles>[0], joint: number, variation: number) => ({
  pattern: p.tiles(grid, { joint, variation }),
  pixels: 768,
})
const brick = {
  pattern: p.bricks({ width: 1000, height: 750, columns: 4, rows: 10, gap: 11, shift: 0.5 }),
  aspect: 0.75,
  pixels: 1024,
}
const concrete = { pattern: p.concrete, pixels: 1024 }

/** The key is both the end of the id and of the text key. */
const LIBRARY: Record<string, Entry> = {
  paint: entry('paint', '#ffffff', 0.1, 1000),
  plaster: entry('paint', '#eeeae0', 0.05, 800, { pattern: p.plaster, pixels: 768 }),
  oak: entry('wood', '#c09a6b', 0.3, 1200, wood),
  walnut: entry('wood', '#6f4b33', 0.35, 1200, wood),
  pine: entry('wood', '#dcb982', 0.25, 1200, wood),
  ash: entry('wood', '#3b3430', 0.3, 1200, wood),
  oakBoards: entry('parquet', '#bd9669', 0.35, 3600, boards),
  greyBoards: entry('parquet', '#a39a8d', 0.25, 3600, boards),
  herringbone: entry('parquet', '#b0875a', 0.4, 700, {
    pattern: p.herringbone(700, 5),
    pixels: 768,
  }),
  mosaic: entry('parquet', '#9a6c44', 0.4, 600, { pattern: p.mosaic(600, 5), pixels: 768 }),
  whiteTile: entry('tile', '#eceae4', 0.75, 1200, glazed(square, 0.62, 0.03)),
  metroTile: entry('tile', '#f1efe9', 0.85, 800, glazed(metro, 0.6, 0.04)),
  terracotta: entry('tile', '#b5694a', 0.2, 1200, {
    pattern: p.tiles(square, { joint: 1.35, variation: 0.3, surface: 'burnt clay' }),
    pixels: 1024,
  }),
  slateTile: entry('tile', '#4c5154', 0.35, 1200, {
    pattern: p.tiles(square, { joint: 1.6, variation: 0.25, surface: 'split stone' }),
    pixels: 1024,
  }),
  marble: entry('stone', '#e9e7e2', 0.8, 1500, { pattern: p.marble, pixels: 768 }),
  granite: entry('stone', '#77736f', 0.7, 500, { pattern: p.granite, pixels: 512 }),
  terrazzo: entry('stone', '#ddd8ce', 0.6, 600, { pattern: p.terrazzo, pixels: 768 }),
  concrete: entry('concrete', '#a3a19c', 0.15, 2000, concrete),
  darkConcrete: entry('concrete', '#63625f', 0.3, 2000, concrete),
  redBrick: entry('brick', '#a3583f', 0.05, 1000, brick),
  whiteBrick: entry('brick', '#e6e1d8', 0.1, 1000, brick),
  stripedPaper: entry('wallpaper', '#cdd5cf', 0.1, 400, { pattern: p.stripes, pixels: 512 }),
  leafPaper: entry('wallpaper', '#d9ddcb', 0.1, 640, { pattern: p.leaves, pixels: 768 }),
  loopCarpet: entry('carpet', '#9b948a', 0, 600, { pattern: p.loops(84, 2.5), pixels: 420 }),
  softCarpet: entry('carpet', '#d8cfc0', 0, 400, { pattern: p.loops(100, 3) }),
  steel: entry('metal', '#b9bcbe', 0.65, 300, { pattern: p.brushed, metalness: 0.75 }),
  brass: entry('metal', '#c19a4b', 0.7, 300, { pattern: p.brushed, metalness: 0.75 }),
  blackMetal: entry('metal', '#28292a', 0.45, 300, { metalness: 0.4 }),
  linen: entry('fabric', '#cdc3b1', 0, 320, { pattern: p.weave(128, 0.5), pixels: 640 }),
  canvas: entry('fabric', '#6d7f86', 0, 400, { pattern: p.weave(128, 0.9), pixels: 640 }),
  tweed: entry('fabric', '#8f8a80', 0, 360, { pattern: p.tweed, pixels: 768 }),
  boucle: entry('fabric', '#e8e2d6', 0, 250, { pattern: p.loops(44, 3) }),
  clearGlass: entry('glass', '#dcebe8', 0.95, 1000, { opacity: 0.25 }),
  frostedGlass: entry('glass', '#eef4f3', 0.3, 1000, { opacity: 0.75 }),
}

/**
 * Paint as it dries on a wall. Not in the list: the 3D view asks for it where a wall or ceiling is
 * simply painted, and `forSurface` takes everything but the pattern from paint.
 */
const ON_WALLS: Look = { pattern: p.rolled, pixels: 512 }

export const looks: ReadonlyMap<string, Look> = new Map([
  ...Object.entries(LIBRARY).map(([name, look]): [string, Look] => [`materials.${name}`, look]),
  ['materials.wallPaint', ON_WALLS],
])

export const definitions: MaterialDefinition[] = Object.entries(LIBRARY).map(
  ([name, { category, color, glossiness, tileSize }], order) => ({
    id: name === 'paint' ? PAINT : `materials.${name}`,
    label: `materials:library.${name}`,
    order,
    category,
    color,
    glossiness,
    tileSize,
  }),
)
