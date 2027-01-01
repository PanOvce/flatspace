import { samples } from '@fixtures'
import { PerspectiveCamera, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import type { CameraPose } from '@/contracts'
import { activeLevel, editorStore, moduleContext, projectStore, service } from '@/core'
import geometryModule from '@/geometry/module'
import { applyPose, goToRoom, preparePose, setCameraPose, view } from './camera'
import { advancePose, look, pushOf, turnDoor } from './motion'
import { contains, edges, segmentDistance } from './plane'
import { footprint, standingPlace, viewOfRoom } from './spots'

beforeAll(() => geometryModule.setup(moduleContext))

const pose: CameraPose = { position: { x: 0, y: 1650, z: 0 }, yaw: 0, pitch: 0 }
const step = (yaw: number, keys: string[], flying = false, pitch = 0) =>
  advancePose({ ...pose, yaw, pitch }, pushOf(keys), 1, 1000, { flying }).position

describe('moving', () => {
  it('goes where the camera looks', () => {
    for (const yaw of [0, 30, 135, -90]) {
      const camera = new PerspectiveCamera()
      applyPose(camera, { ...pose, yaw })
      const ahead = camera.getWorldDirection(new Vector3())
      const { x, z } = step(yaw, ['KeyW'])
      expect(x / 1000).toBeCloseTo(ahead.x)
      expect(z / 1000).toBeCloseTo(ahead.z)
    }
  })
  it('goes right at yaw 0 to larger x, and no faster diagonally', () => {
    expect(step(0, ['KeyD']).x).toBeCloseTo(1000)
    const { x, z } = step(0, ['KeyD', 'ArrowUp'])
    expect(Math.hypot(x, z)).toBeCloseTo(1000)
    expect(step(0, ['KeyD', 'KeyA'])).toEqual(pose.position)
  })
  it('goes faster with Shift, and Shift alone does nothing', () => {
    expect(step(0, ['KeyD', 'ShiftLeft']).x).toBeCloseTo(2000)
    expect(step(0, ['ShiftLeft'])).toEqual(pose.position)
  })
  it('changes height only when flying', () => {
    expect(step(0, ['KeyE']).y).toBe(1650)
    expect(step(0, ['KeyE'], true).y).toBeCloseTo(2650)
    expect(step(0, ['KeyW'], true, 90).y).toBeCloseTo(2650)
    expect(step(0, ['KeyQ', 'ShiftLeft'], true).y).toBe(100)
  })
  it('asks the walls in small steps', () => {
    const lengths: number[] = []
    advancePose(pose, pushOf(['KeyW']), 0.25, 5000, {
      flying: false,
      walk(from, to) {
        lengths.push(Math.hypot(to.x - from.x, to.y - from.y))
        return to
      },
    })
    expect(Math.max(...lengths)).toBeLessThanOrEqual(40.001)
  })
  it('never looks past straight up or down', () => {
    expect(look(pose, 0, -9999).pitch).toBe(89)
    expect(look(pose, 100, 0).yaw).toBeLessThan(0)
  })
  it('turns a door to its goal without passing it', () => {
    expect(turnDoor(0, 1.5, 0.1)).toBeCloseTo(0.26)
    expect(turnDoor(1.4, 1.5, 0.25)).toBe(1.5)
    expect(turnDoor(0.1, 0, 0.25)).toBe(0)
  })
})

describe.each(Object.entries(samples))('places to stand in %s', (_, create) => {
  const level = activeLevel(create())
  const free = (x: number, y: number, roomId: string) => {
    const { outline, holes } = service('geometry').roomShapes(level)[roomId]!
    expect(contains(outline, { x, y })).toBe(true)
    for (const edge of [outline, ...holes].flatMap(edges)) {
      expect(segmentDistance({ x, y }, edge)).toBeGreaterThan(200)
    }
    for (const hole of holes) expect(contains(hole, { x, y })).toBe(false)
    for (const item of Object.values(level.items).filter(({ position }) => position.y < 1700)) {
      expect(contains(footprint(item), { x, y })).toBe(false)
    }
  }
  it('are free in every room', () => {
    for (const roomId of Object.keys(level.rooms)) {
      const { position } = viewOfRoom(level, roomId, 1650)!
      free(position.x, position.z, roomId)
    }
  })
  it('are found near a spot inside a wall', () => {
    for (const [roomId, { outline }] of Object.entries(service('geometry').roomShapes(level))) {
      const { x, y } = standingPlace(level, roomId, outline[0]!, 1650)
      free(x, y, roomId)
    }
  })
})

describe('the camera', () => {
  it('finds a place in a room that is too small or full', () => {
    const project = samples.rectangle()
    const level = activeLevel(project)
    for (const node of Object.values(level.nodes)) {
      node.x /= 10
      node.y /= 10
    }
    expect(viewOfRoom(level, 'room', 1650)).toBeDefined()
  })
  it('starts again in another project, and is moved into a room after flying', () => {
    projectStore.load(samples['two-rooms']())
    preparePose('fly')
    const first = view.pose
    preparePose('fly')
    expect(view.pose).toEqual(first)
    setCameraPose({ position: { x: -5000, y: 9000, z: 3000 }, yaw: 0, pitch: -80 })
    preparePose('walk')
    const { position, pitch } = view.pose!
    expect(
      service('geometry').roomAt(activeLevel(projectStore.getState().project), {
        x: position.x,
        y: position.z,
      }),
    ).toBe('living')
    expect(position.y).toBe(editorStore.getState().eyeHeight)
    expect(pitch).toBeGreaterThan(-60)
    goToRoom('bedroom')
    const inBedroom = view.pose
    preparePose('walk')
    expect(view.pose).toEqual(inBedroom)
    projectStore.load(samples.rectangle())
    preparePose('walk')
    expect(view.pose).not.toEqual(inBedroom)
  })
})
