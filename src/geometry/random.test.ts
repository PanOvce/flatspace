/** Random flats with fixed seeds: things that must hold for any walls anyone could draw. */
import { beforeAll, describe, expect, it } from 'vitest'
import type { Level, Point } from '@/contracts'
import { activeLevel, brokenReferences, defaultWallFinish, moduleContext, service } from '@/core'
import { floorPlan, MIN_FLOOR } from './floor-plan'
import { findFaces, sideKey } from './graph'
import { outlineOf } from './joints'
import module from './module'
import { subtract } from './region'
import { box, drawn, type Pair, placeOnWall, random } from './test-kit'
import { tidyWalls } from './tidy-walls'
import { contains, distance, isSimple, project, segmentsTouch, signedArea } from './vector'

beforeAll(() => module.setup(moduleContext))

type Dice = ReturnType<typeof random>
/** Loose grids make walls meet often, `1` makes them cross anywhere. */
const pointIn = (dice: Dice, grid: number): Pair => [
  Math.round(dice.between(-4000, 4000) / grid) * grid,
  Math.round(dice.between(-4000, 4000) / grid) * grid,
]

function randomFlat(seed: number) {
  const dice = random(seed)
  const grid = dice.pick([1000, 500, 1])
  const lines: Parameters<typeof drawn>[0] =
    dice.next() < 0.5 ? box('o', [-4500, -4500], [4500, 4500]) : {}
  const count = 3 + Math.floor(dice.next() * 14)
  for (let i = 0; i < count; i++) {
    const thickness = dice.pick([60, 100, 120, 250, 400])
    const height = dice.next() < 0.15 ? { height: 1100 } : {}
    lines[`w${i}`] = [pointIn(dice, grid), pointIn(dice, grid), { thickness, ...height }]
  }
  return { dice, grid, ...drawn(lines) }
}

const seeds = Array.from({ length: 100 }, (_, i) => i + 1)
const wallPoints = (level: Level, id: string) => {
  const wall = level.walls[id]!
  return [level.nodes[wall.from]!, level.nodes[wall.to]!] as [Point, Point]
}

describe('any walls', () => {
  it('become a network that touches only at corners, and stays as it is', () => {
    for (const seed of seeds) {
      const level = randomFlat(seed).level()
      expect(brokenReferences(level), `seed ${seed}`).toEqual([])
      expect(tidyWalls(level, level, () => 'x').level, `seed ${seed}`).toBe(level)
      const ids = Object.keys(level.walls)
      for (const [i, id] of ids.entries()) {
        const [a, b] = wallPoints(level, id)
        expect(distance(a, b)).toBeGreaterThan(1)
        for (const other of ids.slice(i + 1)) {
          const [c, d] = wallPoints(level, other)
          if ([c, d].includes(a) || [c, d].includes(b)) continue
          expect(segmentsTouch(a, b, c, d), `seed ${seed}: ${id} ${other}`).toBe(false)
        }
      }
    }
  })

  it('have every face exactly once, and the faces fill the outside', () => {
    for (const seed of seeds) {
      const level = randomFlat(seed).level()
      const faces = findFaces(level)
      const seen = faces.flatMap((face) => face.halves.map(sideKey))
      expect(new Set(seen).size, `seed ${seed}`).toBe(seen.length)
      // Connected groups of walls.
      const group = new Map(Object.keys(level.nodes).map((id) => [id, id]))
      const root = (id: string): string => (group.get(id) === id ? id : root(group.get(id)!))
      for (const { from, to } of Object.values(level.walls)) group.set(root(from), root(to))
      const groups = new Set([...group.keys()].map(root))
      // Euler's formula for plane graphs.
      const expected =
        Object.keys(level.walls).length - Object.keys(level.nodes).length + groups.size
      expect(faces.length, `seed ${seed}`).toBe(expected)
      const islands = faces.flatMap((face) => face.islands)
      expect(islands.length).toBeLessThan(groups.size + 1)
    }
  })

  it('have wall shapes that are finite, never cross themselves and leave no holes', () => {
    for (const seed of seeds) {
      const { level, store, dice } = randomFlat(seed)
      const { defaults } = store.getState().project
      const shapes = Object.values(service('geometry').wallShapes(level(), defaults))
      expect(shapes).toHaveLength(Object.keys(level().walls).length)
      const floor = [...floorPlan(level()).ends.values()].map(outlineOf)
      for (const outline of [...shapes.map((shape) => shape.outline), ...floor]) {
        expect(outline.every((p) => Number.isFinite(p.x + p.y))).toBe(true)
        expect(isSimple(outline), `seed ${seed}: ${JSON.stringify(outline)}`).toBe(true)
      }
      for (const [id, wall] of Object.entries(level().walls)) {
        const [a, b] = wallPoints(level(), id)
        // A mitre may take the corner off a wall, but never as deep as the thinnest wall there.
        const ends = [wall.from, wall.to]
        const thinnest = Math.min(
          ...Object.values(level().walls)
            .filter(({ from, to }) => ends.includes(from) || ends.includes(to))
            .map(({ thickness }) => thickness),
        )
        for (let i = 0; i < 5; i++) {
          const along = dice.between(0, 1)
          const side = dice.between(-0.49, 0.49) * thinnest
          const length = distance(a, b)
          const point = {
            x: a.x + (b.x - a.x) * along + ((b.y - a.y) / length) * side,
            y: a.y + (b.y - a.y) * along - ((b.x - a.x) / length) * side,
          }
          for (const all of [shapes.map((shape) => shape.outline), floor]) {
            const near = all.some(
              (outline) => contains(outline, point) || edgeGap(outline, point) < 0.1,
            )
            expect(near, `seed ${seed}: ${id} ${along} ${side}`).toBe(true)
          }
        }
      }
    }
  })

  it('have rooms exactly where there is floor', () => {
    const geometry = service('geometry')
    for (const seed of seeds) {
      const { level: get, dice } = randomFlat(seed)
      const level = get()
      const plan = floorPlan(level)
      const shapes = geometry.roomShapes(level)
      const big = plan.faces.filter((face) => plan.floorOf(face).area >= MIN_FLOOR)
      expect(Object.keys(shapes)).toHaveLength(big.length)
      for (const shape of Object.values(shapes)) {
        expect(geometry.roomAt(level, shape.centre), `seed ${seed}`).toBe(shape.roomId)
      }
      for (const face of plan.faces) {
        const walls = [face, ...face.islands]
          .flatMap((loop) => loop.halves)
          .map((half) => outlineOf(plan.ends.get(half.wallId)!))
          .concat(face.islands.map((island) => island.points))
        const floor = plan.floorOf(face)
        // Worked out in a completely different way.
        const slow = subtract(face.points, walls)
        const area = [...slow.outlines, ...slow.holes].reduce((sum, p) => sum + signedArea(p), 0)
        // Where a thick wall pokes through a much shorter neighbour, a little floor lies under it.
        const hidden = floor.area - area
        expect(hidden, `seed ${seed}`).toBeGreaterThan(-200)
        expect(hidden, `seed ${seed}`).toBeLessThan(200 + area * 0.02)
        for (let i = 0; i < 20; i++) {
          const [x, y] = pointIn(dice, 1)
          const point = { x: x + 0.123, y: y + 0.456 }
          const solid = walls.some((w) => contains(w, point) || edgeGap(w, point) < 0.5)
          const onEdge = walls.some((w) => edgeGap(w, point) < 0.5)
          if (solid && hidden > 200) continue
          if (onEdge || edgeGap(face.points, point) < 0.5) continue
          const inside =
            contains(floor.outline, point) && !floor.holes.some((hole) => contains(hole, point))
          expect(inside, `seed ${seed} ${x} ${y}`).toBe(contains(face.points, point) && !solid)
        }
      }
    }
  })
})

const edgeGap = (polygon: Point[], p: Point) =>
  Math.min(...polygon.map((a, i) => project(p, a, polygon[(i + 1) % polygon.length]!).distance))

describe('any series of edits', () => {
  it('keeps openings and attachments in place, and undo restores everything', () => {
    for (const seed of seeds.slice(0, 40)) {
      const { dice, grid, store, level } = randomFlat(seed)
      const states = [store.getState().project]
      for (let i = 0; i < 12; i++) {
        const ids = Object.keys(level().walls)
        const wallId = dice.pick(ids)
        const nodeId = dice.pick(Object.keys(level().nodes))
        const [from, to] = [pointIn(dice, grid), pointIn(dice, grid)]
        const kind = dice.pick(['wall', 'wall', 'move', 'delete', 'hang', 'hang', 'opening'])
        const before = level()
        store.edit(kind, (draft, project) => {
          const wall = draft.walls[wallId]
          if (!wall) return
          const length = distance(draft.nodes[wall.from]!, draft.nodes[wall.to]!)
          if (kind === 'wall') {
            draft.nodes[`n${i}`] = { x: from[0], y: from[1] }
            draft.nodes[`m${i}`] = { x: to[0], y: to[1] }
            draft.walls[`x${i}`] = {
              from: `n${i}`,
              to: dice.next() < 0.5 ? nodeId : `m${i}`,
              thickness: project.defaults.wallThickness,
              left: defaultWallFinish(),
              right: defaultWallFinish(),
            }
          } else if (kind === 'move') draft.nodes[nodeId] = { x: to[0], y: to[1] }
          else if (kind === 'delete') delete draft.walls[wallId]
          else if (kind === 'hang') {
            const side = dice.pick(['left', 'right'] as const)
            const x = dice.between(0, length)
            const at = placeOnWall(draft, wallId, side, x)
            draft.items[`i${i}`] = {
              source: { kind: 'catalogue', typeId: 'x' },
              position: { x: at.x, y: 0, z: at.y },
              rotationY: 0,
              size: { x: 1, y: 1, z: 1 },
              parts: {},
              attachedTo: { kind: 'wall', wallId, side, at: { x, y: 1000 } },
            }
          } else if (length > 500) {
            draft.openings[`o${i}`] = {
              wallId,
              kind: 'window',
              offset: dice.between(0, length - 400),
              width: 400,
              height: 1000,
              sill: 900,
              parts: {},
            }
          }
        })
        expect(brokenReferences(level()), `seed ${seed}`).toEqual([])
        expect(tidyWalls(level(), level(), () => 'x').level, `seed ${seed}`).toBe(level())
        if (kind === 'wall') {
          for (const [id, item] of Object.entries(level().items)) {
            const was = before.items[id]?.attachedTo
            const now = item.attachedTo
            if (was?.kind !== 'wall' || now?.kind !== 'wall') continue
            const a = placeOnWall(before, was.wallId, was.side, was.at.x)
            const b = placeOnWall(level(), now.wallId, now.side, now.at.x)
            expect(distance(a, b), `seed ${seed}`).toBeLessThan(2.5)
          }
          for (const opening of Object.values(level().openings)) {
            const old = before.openings
            const [a, b] = wallPoints(level(), opening.wallId)
            const moved = Object.values(old).every((o) => o !== opening)
            if (moved) expect(opening.offset).toBeGreaterThanOrEqual(0)
            if (moved) {
              expect(opening.offset + opening.width, `seed ${seed}`).toBeLessThan(
                distance(a, b) + 400,
              )
            }
          }
        }
        if (store.getState().project !== states.at(-1)) states.push(store.getState().project)
      }
      const copies = states.map((state) => JSON.stringify(state))
      for (let i = states.length - 2; i >= 0; i--) {
        store.undo()
        expect(JSON.stringify(store.getState().project)).toBe(copies[i])
      }
      for (let i = 1; i < states.length; i++) store.redo()
      expect(JSON.stringify(store.getState().project)).toBe(copies.at(-1))
      expect(activeLevel(store.getState().project)).toBe(level())
    }
  })

  it('never swaps or loses names when a corner is dragged a little', () => {
    for (const seed of seeds) {
      const { store, level, dice } = randomFlat(seed)
      const nodeId = dice.pick(Object.keys(level().nodes))
      const areas = service('geometry').roomShapes(level())
      const plan = floorPlan(level())
      const before = new Set(plan.faces.flatMap((f) => f.halves.map(sideKey)))
      const gesture = store.beginGesture('drag')
      gesture.update((draft) => {
        draft.nodes[nodeId]!.x += 1.5
      })
      gesture.commit()
      // Only when the drag didn't change how the walls are connected.
      const after = floorPlan(level()).faces.flatMap((f) => f.halves.map(sideKey))
      if (after.length !== before.size || after.some((key) => !before.has(key))) continue
      const now = service('geometry').roomShapes(level())
      for (const [id, { area }] of Object.entries(areas)) {
        if (area > 1e5)
          expect(Math.abs((now[id]?.area ?? 0) / area - 1), `seed ${seed}`).toBeLessThan(0.2)
      }
    }
  })
})
