import { createStore } from 'zustand/vanilla'
import type { EditorState, Level, Selection } from '@/contracts'
import { activeLevel } from './level'
import { projectStore } from './project-store'

export const SELECT_TOOL = 'editor2d.select'

export const editorStore = createStore<EditorState>(() => ({
  mode: 'plan',
  toolId: SELECT_TOOL,
  selection: [],
  quality: 'standard',
  eyeHeight: 1650,
  openDoors: {},
  saveStatus: 'idle',
  notice: null,
}))

export const select = (...selection: Selection[]) => editorStore.setState({ selection })

const collections = {
  wall: 'walls',
  opening: 'openings',
  room: 'rooms',
  column: 'columns',
  item: 'items',
} as const

export const exists = (level: Level, { kind, id }: Selection) => id in level[collections[kind]]

// Undo, deleting or opening another project can remove what is selected.
projectStore.subscribe(({ project }) => {
  const { selection } = editorStore.getState()
  const level = activeLevel(project)
  if (!selection.every((entry) => exists(level, entry))) {
    select(...selection.filter((entry) => exists(level, entry)))
  }
})
