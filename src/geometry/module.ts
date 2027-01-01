import {
  type Defaults,
  defineModule,
  type GeometryService,
  type Id,
  type Level,
  type RoomShape,
  type WallShape,
} from '@/contracts'
import { defaultCeilingFinish, defaultFloorFinish, newId } from '@/core'
import { matchRooms, roomShapes, splitWalls } from './rooms'
import { snap } from './snap'
import { contains } from './vector'
import { walk } from './walk'
import { wallShapes } from './walls'

const wallCache = new WeakMap<Level, { defaults: Defaults; shapes: Record<Id, WallShape> }>()
const roomCache = new WeakMap<Level, Record<Id, RoomShape>>()

const cachedRooms = (level: Level) => {
  const found = roomCache.get(level) ?? roomShapes(level)
  roomCache.set(level, found)
  return found
}

const geometry: GeometryService = {
  wallShapes(level, defaults) {
    const found = wallCache.get(level)
    if (found?.defaults === defaults) return found.shapes
    const shapes = wallShapes(level, defaults)
    wallCache.set(level, { defaults, shapes })
    return shapes
  },
  roomShapes: cachedRooms,
  roomAt: (level, point) =>
    Object.values(cachedRooms(level)).find((room) => contains(room.outline, point))?.roomId,
  snap,
  walk,
}

const wallsChanged = (before: Level, after: Level) =>
  before.walls !== after.walls || before.nodes !== after.nodes

export default defineModule({
  name: 'geometry',
  setup({ provide, registries }) {
    provide('geometry', geometry)
    registries.normalizers.add({
      id: 'geometry.split-walls',
      order: 10,
      run(draft, { before, after }) {
        if (wallsChanged(before, after)) splitWalls(draft, after, newId)
      },
    })
    registries.normalizers.add({
      id: 'geometry.match-rooms',
      order: 20,
      run(draft, { before, after, project }) {
        if (!wallsChanged(before, after)) return
        matchRooms(draft, after, (like, wallSides) => ({
          id: newId(),
          room: {
            wallSides,
            name: '',
            ceilingHeight: like?.ceilingHeight ?? project.defaults.wallHeight,
            floor: like?.floor ?? defaultFloorFinish(),
            ceiling: like?.ceiling ?? defaultCeilingFinish(),
          },
        }))
      },
    })
  },
})
