import type { Level, Point } from '@/contracts'

const WIDTH = 160
const HEIGHT = 120
const MARGIN = 10

/** A small drawing of the walls, openings and items. Data that can't be drawn gives none. */
export function drawThumbnail(data: unknown): string | undefined {
  try {
    const level = (data as { levels: Level[] }).levels[0]
    if (!level) return undefined
    const number = (value: unknown) => {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Not a number')
      return value
    }
    const walls = Object.entries(level.walls).map(([id, wall]) => {
      const [from, to] = [level.nodes[wall.from], level.nodes[wall.to]]
      if (!from || !to) throw new Error('A wall without an end')
      return { id, from, to, thickness: number(wall.thickness) }
    })
    const items = Object.values(level.items)
    const points: Point[] = [
      ...walls.flatMap(({ from, to }) => [from, to]),
      ...items.map(({ position }) => ({ x: position.x, y: position.z })),
    ]
    if (!points.length) return undefined
    const xs = points.map(({ x }) => number(x))
    const ys = points.map(({ y }) => number(y))
    const [left, right] = [xs.reduce((a, b) => Math.min(a, b)), xs.reduce((a, b) => Math.max(a, b))]
    const [top, bottom] = [ys.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.max(a, b))]
    const scale = Math.min(
      (WIDTH - 2 * MARGIN) / Math.max(right - left, 1000),
      (HEIGHT - 2 * MARGIN) / Math.max(bottom - top, 1000),
    )
    const x = (value: number) => (WIDTH / 2 + (value - (left + right) / 2) * scale).toFixed(1)
    const y = (value: number) => (HEIGHT / 2 + (value - (top + bottom) / 2) * scale).toFixed(1)
    const line = (a: Point, b: Point, color: string, width: number) =>
      `<path d="M${x(a.x)} ${y(a.y)}L${x(b.x)} ${y(b.y)}" stroke="${color}" stroke-width="${width.toFixed(1)}"/>`

    const shapes = items.map(({ position, size, rotationY }) => {
      const [w, h] = [number(size.x) * scale, number(size.z) * scale]
      const turn = `translate(${x(position.x)} ${y(position.z)}) rotate(${-number(rotationY)})`
      return `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" transform="${turn}" fill="#d9c7ae"/>`
    })
    for (const { from, to, thickness } of walls) {
      shapes.push(line(from, to, '#3c3c3c', Math.max(thickness * scale, 2.5)))
    }
    for (const opening of Object.values(level.openings)) {
      const wall = walls.find(({ id }) => id === opening.wallId)
      if (!wall) continue
      const { from, to, thickness } = wall
      const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
      const at = (distance: number) => ({
        x: from.x + ((to.x - from.x) * distance) / length,
        y: from.y + ((to.y - from.y) * distance) / length,
      })
      const [start, end] = [number(opening.offset), number(opening.offset + opening.width)]
      const color = opening.kind === 'window' ? '#9cc3d5' : '#f4f4f4'
      shapes.push(line(at(start), at(end), color, Math.max(thickness * scale, 2.5)))
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}"><rect width="100%" height="100%" fill="#f4f4f4"/><g>${shapes.join('')}</g></svg>`
  } catch {
    return undefined
  }
}

export function thumbnail(data: unknown): Blob | undefined {
  const drawing = drawThumbnail(data)
  return drawing ? new Blob([drawing], { type: 'image/svg+xml' }) : undefined
}
