/** Random flats with fixed seeds: things that must hold for any walls anyone could draw. */
import { beforeAll, describe, expect, it } from 'vitest'
import type { Point } from '@/contracts'
import { brokenReferences, moduleContext, service } from '@/core'
import { floorPlan, MIN_FLOOR } from './floor-plan'
import { findFaces, sideKey } from './graph'
import { outlineOf } from './joints'
import module from './module'
import { subtract } from './region'
import { pointIn, randomFlat, wallPoints } from './test-kit'
import { tidyWalls } from './tidy-walls'
import { contains, distance, isSimple, project, segmentsTouch, signedArea } from './vector'

beforeAll(() => module.setup(moduleContext))

const seeds = Array.from({ length: 100 }, (_, i) => i + 1)

const edgeGap = (polygon: Point[], p: Point) =>
  Math.min(...polygon.map((a, i) => project(p, a, polygon[(i + 1) % polygon.length]!).distance))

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
