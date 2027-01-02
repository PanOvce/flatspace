import {
  FORMAT_VERSION,
  type Level,
  type MaterialUse,
  type PartFinish,
  type Project,
  type SurfaceFinish,
} from '@/contracts'
import { newId } from './ids'

/** Always registered by the materials module. */
export const PAINT = 'materials.paint'

export const paint = (tint: string): MaterialUse => ({ materialId: PAINT, tint })
export const paintedPart = (color: string): PartFinish => ({ kind: 'replace', use: paint(color) })
export const surface = (base: MaterialUse): SurfaceFinish => ({ base, zones: [] })

export const defaultWallFinish = () => surface(paint('#f4f1ea'))
/** Boards, so that another colour still gives boards. Registered by the materials module. */
export const defaultFloorFinish = () =>
  surface({ materialId: 'materials.oakBoards', tint: '#c9a57b' })
export const defaultCeilingFinish = () => surface(paint('#ffffff'))

export const emptyLevel = (): Level => ({
  nodes: {},
  walls: {},
  openings: {},
  rooms: {},
  columns: {},
  items: {},
})

export const emptyProject = (name = ''): Project => ({
  formatVersion: FORMAT_VERSION,
  id: newId(),
  name,
  northAngle: 0,
  defaults: { wallHeight: 2600, wallThickness: 120 },
  levels: [emptyLevel()],
  sun: { elevation: 40, direction: 200, strength: 1 },
  customMaterials: [],
  palette: [],
})
