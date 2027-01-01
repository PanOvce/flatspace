/** Random series of edits with fixed seeds. */
import { beforeAll, describe, expect, it } from 'vitest'
import { activeLevel, brokenReferences, defaultWallFinish, moduleContext, service } from '@/core'
import { floorPlan } from './floor-plan'
import { sideKey } from './graph'
import module from './module'
import { placeOnWall, pointIn, randomFlat, wallPoints } from './test-kit'
import { tidyWalls } from './tidy-walls'
import { distance } from './vector'

beforeAll(() => module.setup(moduleContext))

const seeds = Array.from({ length: 100 }, (_, i) => i + 1)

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
