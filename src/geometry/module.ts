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
import { fitOpenings } from './fit-openings'
import { followCeilings, matchRooms } from './match-rooms'
import { isInRoom, roomShapes } from './rooms'
import { snap } from './snap'
import { tidyWalls } from './tidy-walls'
import { walk } from './walk'
import { wallShapes } from './walls'

/**
 * Shapes that come out the same stay the same object, so that views redraw only the walls and rooms
 * that changed. Dragging furniture changes none of them.
 */
function keepEqual<T>(previous: Record<Id, T>, next: Record<Id, T>): Record<Id, T> {
  let same = Object.keys(previous).length === Object.keys(next).length
  for (const [id, shape] of Object.entries(next)) {
    const old = previous[id]
    if (old && equal(old, shape)) next[id] = old
    else same = false
  }
  return same ? previous : next
}

function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => equal(a[key as keyof typeof a], b[key as keyof typeof b]))
  )
}

const wallCache = new WeakMap<Level, { defaults: Defaults; shapes: Record<Id, WallShape> }>()
const roomCache = new WeakMap<Level, Record<Id, RoomShape>>()
let lastWalls: Record<Id, WallShape> = {}
let lastRooms: Record<Id, RoomShape> = {}

const cachedRooms = (level: Level) => {
  const found = roomCache.get(level)
  if (found) return found
  lastRooms = keepEqual(lastRooms, roomShapes(level))
  roomCache.set(level, lastRooms)
  return lastRooms
}

const geometry: GeometryService = {
  wallShapes(level, defaults) {
    const found = wallCache.get(level)
    if (found?.defaults === defaults) return found.shapes
    lastWalls = keepEqual(lastWalls, wallShapes(level, defaults))
    wallCache.set(level, { defaults, shapes: lastWalls })
    return lastWalls
  },
  roomShapes: cachedRooms,
  roomAt: (level, point) =>
    Object.values(cachedRooms(level)).find((room) => isInRoom(room, point))?.roomId,
  snap,
  walk,
}

export default defineModule({
  name: 'geometry',
  setup({ provide, registries }) {
    provide('geometry', geometry)
    registries.normalizers.add({
      id: 'geometry.walls-and-rooms',
      order: 10,
      run(draft, { before, after, project }) {
        if (before.walls === after.walls && before.nodes === after.nodes) return
        const { level, lineage } = tidyWalls(after, before, newId)
        const rooms = matchRooms(level, before, lineage, (like, wallSides) => [
          newId(),
          {
            wallSides,
            name: '',
            ceilingHeight: like?.ceilingHeight ?? project.defaults.wallHeight,
            floor: like?.floor ?? defaultFloorFinish(),
            ceiling: like?.ceiling ?? defaultCeilingFinish(),
          },
        ])
        const items = followCeilings({ ...level, rooms }, before)
        const next = { ...level, rooms, items }
        for (const key of ['nodes', 'walls', 'openings', 'rooms', 'items'] as const) {
          if (next[key] !== after[key]) Object.assign(draft, { [key]: next[key] })
        }
      },
    })
    registries.normalizers.add({
      id: 'geometry.fit-openings',
      // After the editor has put openings back where they were and made them fit the whole wall.
      order: 35,
      run(draft, { before, after, project }) {
        if (before.walls === after.walls && before.nodes === after.nodes) return
        const openings = fitOpenings(after, before, project.defaults)
        if (openings !== after.openings) Object.assign(draft, { openings })
      },
    })
  },
})
