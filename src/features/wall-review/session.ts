import { create } from 'zustand'
import { type Level, type Opening, type Point, type SuggestedWall, toRadians } from '@/contracts'
import { activeLevel, defaultWallFinish, newId, projectStore, service } from '@/core'
import { drawnLines, isDrawn, join } from './fit'

export type Picture = NonNullable<Level['underlay']>
export function calibrated({ rotation, offset, mmPerPixel }: Picture, walls: SuggestedWall[]) {
  const c = Math.cos(toRadians(rotation)) * mmPerPixel
  const s = Math.sin(toRadians(rotation)) * mmPerPixel
  const point = ({ x, y }: Point) => ({ x: offset.x + x * c + y * s, y: offset.y - x * s + y * c })
  return walls.map(({ from, to, thickness, confidence, openings }) => ({
    id: newId(),
    from: point(from),
    to: point(to),
    thickness: thickness * mmPerPixel,
    confidence,
    openings: (openings ?? []).map((opening) => ({
      ...opening,
      from: point(opening.from),
      to: point(opening.to),
    })),
  }))
}

/** The usual heights, because a plan doesn't show them. */
const HEIGHTS = {
  door: { height: 2000, sill: 0 },
  window: { height: 1300, sill: 900 },
  opening: { height: 2100, sill: 0 },
}
const MIN_WIDTH = 300

/** Where the gaps of a wall are on it. Its ends may have been moved since they were found. */
function openingsOf(
  { from, to, openings = [] }: SuggestedWall,
  wallId: string,
  wallHeight: number,
) {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const along = (p: Point) =>
    ((p.x - from.x) * (to.x - from.x) + (p.y - from.y) * (to.y - from.y)) / length
  return openings.flatMap(({ kind, swing, ...gap }): Opening[] => {
    const offset = Math.max(0, along(gap.from))
    const width = Math.min(length, along(gap.to)) - offset
    const { height, sill } = HEIGHTS[kind]
    if (width < MIN_WIDTH || wallHeight - sill < MIN_WIDTH) return []
    return [
      {
        wallId,
        kind,
        offset,
        width,
        height: Math.min(height, wallHeight - sill),
        sill,
        ...(swing && { swing }),
        parts: {},
      },
    ]
  })
}

export function addWalls(level: Level, walls: SuggestedWall[], wallHeight: number) {
  for (const wall of join(walls, drawnLines(level))) {
    const from = newId(),
      to = newId()
    level.nodes[from] = { ...wall.from }
    level.nodes[to] = { ...wall.to }
    const id = newId()
    level.walls[id] = {
      from,
      to,
      thickness: wall.thickness,
      left: defaultWallFinish(),
      right: defaultWallFinish(),
    }
    for (const opening of openingsOf(wall, id, wallHeight)) level.openings[newId()] = opening
  }
}

type Review = {
  status: 'idle' | 'busy' | 'ready' | 'empty' | 'drawn' | 'failed'
  walls: ReturnType<typeof calibrated>
  index: number
  controller?: AbortController
}
const idle: Review = { status: 'idle', walls: [], index: 0 }
export const useReview = create<Review>(() => idle)
export function cancel() {
  useReview.getState().controller?.abort()
  useReview.setState(idle, true)
}
export function removeCurrent() {
  const { walls, index } = useReview.getState()
  const rest = walls.filter((_, i) => i !== index)
  if (!rest.length) cancel()
  else useReview.setState({ walls: rest, index: Math.min(index, rest.length - 1) })
}
export function correct(change: Partial<SuggestedWall>) {
  useReview.setState(({ walls, index }) => ({
    walls: walls.map((wall, i) => (i === index ? { ...wall, ...change } : wall)),
  }))
}

async function pixels(picture: Picture, signal: AbortSignal) {
  const blob = await service('storage').getAsset(picture.assetId)
  signal.throwIfAborted()
  if (!blob) throw new Error('Missing picture')
  const bitmap = await createImageBitmap(blob)
  try {
    signal.throwIfAborted()
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(bitmap, 0, 0)
    return ctx.getImageData(0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
}
export async function detect(picture: Picture) {
  cancel()
  const controller = new AbortController()
  const { signal } = controller
  useReview.setState({ status: 'busy', controller })
  try {
    const image = await pixels(picture, signal)
    signal.throwIfAborted()
    const found = calibrated(picture, await service('detect').detectWalls(image, signal))
    if (signal.aborted) return
    const lines = drawnLines(activeLevel(projectStore.getState().project))
    const walls = found.filter((wall) => !isDrawn(wall, lines))
    useReview.setState({ status: walls.length ? 'ready' : found.length ? 'drawn' : 'empty', walls })
  } catch {
    if (!signal.aborted) useReview.setState({ status: 'failed' })
  }
}
