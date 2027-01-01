/** What the select tool and the properties panel are doing, so that layers can show it. */
import { createStore } from 'zustand/vanilla'
import type { Id, PlacementResult, Point } from '@/contracts'
import type { End } from './walls'

export type Interaction = {
  /** Corner under the pointer. */
  cornerId?: Id
  /** Selection box: where it began and where the pointer is. */
  box?: [Point, Point]
  guides: [Point, Point][]
  clearances: PlacementResult['clearances']
  overlaps: Id[]
  /** Items being dragged. They ignore the pointer, so that what lies below them can be found. */
  draggedItems: Id[]
  dragging: boolean
  /** Which end of the selected wall moves when its length is typed. */
  movingEnd: End
}

const NOTHING = {
  cornerId: undefined,
  box: undefined,
  guides: [],
  clearances: [],
  overlaps: [],
  draggedItems: [],
  dragging: false,
}

export const interaction = createStore<Interaction>(() => ({ ...NOTHING, movingEnd: 'to' }))

export const endInteraction = () => interaction.setState(NOTHING)
