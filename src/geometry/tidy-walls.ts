/**
 * Keeps the walls a proper network after every edit: corners at the same place become one, walls
 * are split wherever another wall ends on them or crosses them, and no two walls lie on each other.
 *
 * Works on copies and returns the same level when there is nothing to do. What hangs on a wall
 * moves along: openings, finish zones and attached items.
 */
import type { Id, Item, Level, Opening, Point, Side, SurfaceFinish, Wall } from '@/contracts'
import {
  add,
  type Box,
  boxesTouch,
  boxOf,
  cross,
  distance,
  project,
  sub,
  tidy,
  tidyPoint,
  unit,
} from './vector'

/** Corners and walls closer than this belong together. */
export const SAME_PLACE = 1
/** An opening pushed out of a split is removed when less than this is left of it. */
export const MIN_OPENING = 100
/** Every round can only uncover smaller and smaller leftovers; in practice two are enough. */
const MAX_ROUNDS = 10

/** Old wall sides that a wall side stands for, by `sideKey`. Missing: only itself. */
export type Lineage = Map<string, Set<string>>

type Work = {
  nodes: Record<Id, Point>
  walls: Record<Id, Wall>
  openings: Record<Id, Opening>
  items: Record<Id, Item>
  lineage: Lineage
  before: Level
  createId: () => Id
}

const SIDES: Side[] = ['left', 'right']
const otherSide = (side: Side): Side => (side === 'left' ? 'right' : 'left')

export function tidyWalls(
  level: Level,
  before: Level,
  createId: () => Id,
): { level: Level; lineage: Lineage } {
  const work: Work = {
    nodes: { ...level.nodes },
    walls: { ...level.walls },
    openings: { ...level.openings },
    items: { ...level.items },
    lineage: new Map(),
    before,
    createId,
  }
  let changed = false
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const merged = mergeNodes(work)
    const cut = cutWalls(work)
    const dropped = dropDuplicates(work)
    if (!merged && !cut && !dropped) break
    changed = true
  }
  if (!changed) return { level, lineage: work.lineage }
  const used = new Set(Object.values(work.walls).flatMap(({ from, to }) => [from, to]))
  for (const id of Object.keys(work.nodes)) if (!used.has(id)) delete work.nodes[id]
  const { nodes, walls, openings, items, lineage } = work
  return { level: { ...level, nodes, walls, openings, items }, lineage }
}

const lineageOf = (work: Work, key: string) => work.lineage.get(key) ?? new Set([key])

function dropWall(work: Work, wallId: Id) {
  delete work.walls[wallId]
  for (const [id, opening] of Object.entries(work.openings)) {
    if (opening.wallId === wallId) delete work.openings[id]
  }
  for (const [id, item] of Object.entries(work.items)) {
    if (item.attachedTo?.kind !== 'wall' || item.attachedTo.wallId !== wallId) continue
    const { attachedTo: _, ...free } = item
    work.items[id] = free
  }
}

/** A corner that was there and didn't move wins, so dragging a corner onto another keeps that. */
function mergeNodes(work: Work): boolean {
  const byX = Object.entries(work.nodes).sort(([, a], [, b]) => a.x - b.x)
  const close = new Set<Id>()
  byX.forEach(([id, p], i) => {
    for (let j = i + 1; j < byX.length; j++) {
      const [other, q] = byX[j] as [Id, Point]
      if (q.x - p.x > SAME_PLACE) break
      if (distance(p, q) <= SAME_PLACE) close.add(id).add(other)
    }
  })
  const rank = (id: Id) => {
    const old = work.before.nodes[id]
    const now = work.nodes[id] as Point
    return !old ? 2 : old.x === now.x && old.y === now.y ? 0 : 1
  }
  const kept: Id[] = []
  const replaced = new Map<Id, Id>()
  // Sorting is stable, so the order in the document decides between equals.
  for (const id of Object.keys(work.nodes)
    .filter((id) => close.has(id))
    .sort((a, b) => rank(a) - rank(b))) {
    const here = work.nodes[id] as Point
    const twin = kept.find((k) => distance(work.nodes[k] as Point, here) <= SAME_PLACE)
    if (twin === undefined) kept.push(id)
    else replaced.set(id, twin)
  }
  let changed = false
  for (const [id, wall] of Object.entries(work.walls)) {
    const from = replaced.get(wall.from) ?? wall.from
    const to = replaced.get(wall.to) ?? wall.to
    if (from === to) dropWall(work, id)
    else if (from !== wall.from || to !== wall.to) work.walls[id] = { ...wall, from, to }
    else continue
    changed = true
  }
  for (const id of replaced.keys()) delete work.nodes[id]
  return changed
}

type Line = { id: Id; wall: Wall; a: Point; b: Point; length: number; box: Box; cuts: Cut[] }
type Cut = { nodeId: Id; along: number }

function cutWalls(work: Work): boolean {
  const lines: Line[] = []
  for (const [id, wall] of Object.entries(work.walls)) {
    const a = work.nodes[wall.from]
    const b = work.nodes[wall.to]
    if (!a || !b) continue
    const box = boxOf([a, b], SAME_PLACE)
    lines.push({ id, wall, a, b, length: distance(a, b), box, cuts: [] })
  }
  const cutAt = (line: Line, nodeId: Id) => {
    const { wall, cuts } = line
    if (wall.from === nodeId || wall.to === nodeId) return
    if (cuts.some((cut) => cut.nodeId === nodeId)) return
    const { along } = project(work.nodes[nodeId] as Point, line.a, line.b)
    if (along > 0 && along < line.length) cuts.push({ nodeId, along })
  }
  const touch = (line: Line, nodeId: Id) => {
    const p = work.nodes[nodeId] as Point
    const { left, right, top, bottom } = line.box
    if (p.x < left || p.x > right || p.y < top || p.y > bottom) return
    if (project(p, line.a, line.b).distance <= SAME_PLACE) cutAt(line, nodeId)
  }
  /** Corners that exist only because two walls cross there. */
  const crossings = new Set<Id>()
  for (const line of lines) for (const nodeId of Object.keys(work.nodes)) touch(line, nodeId)
  lines.forEach((p, i) => {
    for (let j = i + 1; j < lines.length; j++) {
      const q = lines[j] as Line
      if (!boxesTouch(p.box, q.box)) continue
      const ends = [q.wall.from, q.wall.to]
      if (ends.includes(p.wall.from) || ends.includes(p.wall.to)) continue
      // Where one ends on the other is already cut.
      if (p.cuts.some((c) => ends.includes(c.nodeId))) continue
      if (q.cuts.some((c) => c.nodeId === p.wall.from || c.nodeId === p.wall.to)) continue
      const d = sub(p.b, p.a)
      const e = sub(q.b, q.a)
      const denominator = cross(d, e)
      if (denominator === 0) continue
      const t = cross(sub(q.a, p.a), e) / denominator
      const u = cross(sub(q.a, p.a), d) / denominator
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue
      const point = tidyPoint(add(p.a, d, t))
      let nodeId = Object.keys(work.nodes).find(
        (id) => distance(work.nodes[id] as Point, point) <= SAME_PLACE,
      )
      if (nodeId === undefined) {
        nodeId = work.createId()
        work.nodes[nodeId] = point
        crossings.add(nodeId)
      }
      cutAt(p, nodeId)
      cutAt(q, nodeId)
    }
  })

  const cutLines = lines.filter((line) => line.cuts.length)
  if (!cutLines.length) return false
  const made = new Set(cutLines.flatMap((line) => split(work, line, lines)))
  trimOvershoots(work, made, crossings)
  return true
}

/** Cuts one wall. Its first piece keeps the id. Returns the ids of all pieces. */
function split(work: Work, { id, wall, length, cuts, a, b }: Line, lines: Line[]): Id[] {
  cuts.sort((p, q) => p.along - q.along)
  const stops = [{ nodeId: wall.from, along: 0 }, ...cuts, { nodeId: wall.to, along: length }]
  const pieces = cuts
    .map((_, i) => i + 1)
    .reduce(
      (list, i) => {
        list.push({ id: work.createId(), start: stops[i] as Cut, end: stops[i + 1] as Cut })
        return list
      },
      [{ id, start: stops[0] as Cut, end: stops[1] as Cut }],
    )
  const parents = SIDES.map((side) => lineageOf(work, `${id}:${side}`))
  for (const piece of pieces) {
    const from = piece.start.along
    const to = piece.end.along
    // Zones count from the wall's left end as seen on that side. Only cut ends clip them.
    const min = from === 0 ? -Infinity : 0
    const max = to === length ? Infinity : to - from
    work.walls[piece.id] = {
      ...wall,
      from: piece.start.nodeId,
      to: piece.end.nodeId,
      right: shiftZones(wall.right, from, min, max),
      left: shiftZones(
        wall.left,
        length - to,
        to === length ? -Infinity : 0,
        from === 0 ? Infinity : to - from,
      ),
    }
    SIDES.forEach((side, i) => {
      work.lineage.set(`${piece.id}:${side}`, parents[i] as Set<string>)
    })
  }

  for (const [itemId, item] of Object.entries(work.items)) {
    const to = item.attachedTo
    if (to?.kind !== 'wall' || to.wallId !== id) continue
    const along = to.side === 'right' ? to.at.x : length - to.at.x
    const piece = pieces.find((p) => along < p.end.along) ?? (pieces.at(-1) as (typeof pieces)[0])
    const x = to.side === 'right' ? along - piece.start.along : piece.end.along - along
    work.items[itemId] = {
      ...item,
      attachedTo: { ...to, wallId: piece.id, at: { x: tidy(x), y: to.at.y } },
    }
  }

  const across: [Id, Opening][] = []
  for (const [openingId, opening] of Object.entries(work.openings)) {
    if (opening.wallId !== id) continue
    const end = opening.offset + opening.width
    if (cuts.some(({ along }) => opening.offset < along - 0.5 && end > along + 0.5)) {
      across.push([openingId, opening])
      continue
    }
    const middle = (opening.offset + end) / 2
    const piece = pieces.find((p) => middle < p.end.along) ?? (pieces.at(-1) as (typeof pieces)[0])
    const offset = Math.max(0, tidy(opening.offset - piece.start.along))
    work.openings[openingId] = { ...opening, wallId: piece.id, offset }
  }
  for (const [openingId, opening] of across) {
    // It can't be in two walls: it goes to the piece that has most of it, and moves just enough to
    // clear the joining wall. Only when that piece is too short does it get narrower.
    const share = (p: (typeof pieces)[0]) =>
      Math.min(p.end.along, opening.offset + opening.width) -
      Math.max(p.start.along, opening.offset)
    const piece = pieces.reduce((best, p) => (share(p) > share(best) ? p : best))
    const size = piece.end.along - piece.start.along
    const margin = ({ nodeId }: Cut) =>
      nodeId === wall.from || nodeId === wall.to ? 0 : halfThicknessAt(nodeId, a, b, lines)
    let low = margin(piece.start)
    let high = size - margin(piece.end)
    const centre =
      (Math.max(opening.offset, piece.start.along) +
        Math.min(opening.offset + opening.width, piece.end.along)) /
        2 -
      piece.start.along
    for (const other of Object.values(work.openings)) {
      if (other.wallId !== piece.id || other === opening) continue
      if (across.some(([, o]) => o === other)) continue
      const end = other.offset + other.width
      if (end <= centre) low = Math.max(low, end)
      else high = Math.min(high, other.offset)
    }
    const width = Math.min(opening.width, high - low)
    if (width < Math.min(MIN_OPENING, opening.width)) {
      delete work.openings[openingId]
      continue
    }
    const wanted = opening.offset - piece.start.along
    const offset = tidy(Math.min(Math.max(wanted, low), high - width))
    work.openings[openingId] = { ...opening, wallId: piece.id, offset, width: tidy(width) }
  }
  return pieces.map((piece) => piece.id)
}

/** How much of the wall a-b is covered by walls that meet it at a node. */
function halfThicknessAt(nodeId: Id, a: Point, b: Point, lines: Line[]): number {
  const direction = unit(a, b)
  let half = 0
  for (const line of lines) {
    const { wall } = line
    const here = wall.from === nodeId || wall.to === nodeId
    if (!here && !line.cuts.some((cut) => cut.nodeId === nodeId)) continue
    if (Math.abs(cross(direction, unit(line.a, line.b))) > 0.1) {
      half = Math.max(half, wall.thickness / 2)
    }
  }
  return half
}

function shiftZones(finish: SurfaceFinish, by: number, min: number, max: number): SurfaceFinish {
  if (!finish.zones.length) return finish
  const zones = finish.zones.flatMap((zone) => {
    const left = Math.max(min, Math.min(zone.from.x, zone.to.x) - by)
    const right = Math.min(max, Math.max(zone.from.x, zone.to.x) - by)
    if (right - left <= 1e-3) return []
    return [
      { ...zone, from: { x: tidy(left), y: zone.from.y }, to: { x: tidy(right), y: zone.to.y } },
    ]
  })
  return { ...finish, zones }
}

/** Removes the tip of a wall that was drawn slightly too far and ends inside the wall it crosses. */
function trimOvershoots(work: Work, made: Set<Id>, crossings: Set<Id>) {
  if (!crossings.size) return
  const atNode = new Map<Id, Id[]>()
  for (const [id, { from, to }] of Object.entries(work.walls)) {
    for (const node of [from, to]) atNode.set(node, [...(atNode.get(node) ?? []), id])
  }
  for (const id of made) {
    const wall = work.walls[id]
    if (!wall) continue
    for (const [tip, root] of [
      [wall.from, wall.to],
      [wall.to, wall.from],
    ] as const) {
      if (!crossings.has(root) || atNode.get(tip)?.length !== 1) continue
      const a = work.nodes[root] as Point
      const b = work.nodes[tip] as Point
      const direction = unit(a, b)
      const hidden = atNode.get(root)?.some((otherId) => {
        const other = work.walls[otherId]
        if (!other || otherId === id || (other.height ?? Infinity) < (wall.height ?? Infinity)) {
          return false
        }
        const [p, q] = [work.nodes[other.from] as Point, work.nodes[other.to] as Point]
        const sin = Math.abs(cross(direction, unit(p, q)))
        return sin > 0.1 && distance(a, b) * sin <= other.thickness / 2 + 1e-6
      })
      if (hidden) {
        dropWall(work, id)
        break
      }
    }
  }
}

/** Of two walls between the same corners, the one that was there first stays. */
function dropDuplicates(work: Work): boolean {
  const byEnds = new Map<string, Id[]>()
  for (const [id, { from, to }] of Object.entries(work.walls)) {
    const key = from < to ? `${from} ${to}` : `${to} ${from}`
    const list = byEnds.get(key)
    if (list) list.push(id)
    else byEnds.set(key, [id])
  }
  let changed = false
  for (const ids of byEnds.values()) {
    if (ids.length < 2) continue
    changed = true
    const keep = ids.find((id) => work.before.walls[id]) ?? (ids[0] as Id)
    for (const id of ids) if (id !== keep) mergeWall(work, id, keep)
  }
  return changed
}

const MIRRORED = {
  'left-in': 'right-out',
  'left-out': 'right-in',
  'right-in': 'left-out',
  'right-out': 'left-in',
} as const

function mergeWall(work: Work, id: Id, keep: Id) {
  const wall = work.walls[id] as Wall
  const kept = work.walls[keep] as Wall
  const turned = wall.from !== kept.from
  const length = distance(work.nodes[wall.from] as Point, work.nodes[wall.to] as Point)
  for (const side of SIDES) {
    const key = `${keep}:${turned ? otherSide(side) : side}`
    work.lineage.set(key, new Set([...lineageOf(work, key), ...lineageOf(work, `${id}:${side}`)]))
  }
  for (const [openingId, opening] of Object.entries(work.openings)) {
    if (opening.wallId !== id) continue
    const moved = { ...opening, wallId: keep }
    if (turned) {
      moved.offset = Math.max(0, tidy(length - opening.offset - opening.width))
      if (opening.swing) moved.swing = MIRRORED[opening.swing]
    }
    const blocked = Object.values(work.openings).some(
      (other) =>
        other.wallId === keep &&
        other.offset < moved.offset + moved.width &&
        moved.offset < other.offset + other.width,
    )
    if (!blocked) work.openings[openingId] = moved
  }
  for (const [itemId, item] of Object.entries(work.items)) {
    const to = item.attachedTo
    if (to?.kind !== 'wall' || to.wallId !== id) continue
    // The same face seen from the same side: only its name changes, not the distance along it.
    const side = turned ? otherSide(to.side) : to.side
    work.items[itemId] = { ...item, attachedTo: { ...to, wallId: keep, side } }
  }
  dropWall(work, id)
}
