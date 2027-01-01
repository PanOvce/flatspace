import { editorStore, projectStore } from '@/core'

const collections = {
  wall: 'walls',
  opening: 'openings',
  column: 'columns',
  item: 'items',
} as const

/** Deletes what is selected. A room disappears with its walls, not by itself. */
export function deleteSelection(): boolean {
  const { selection } = editorStore.getState()
  if (!selection.length) return false
  projectStore.edit('editor2d:edits.delete', (level) => {
    for (const { kind, id } of selection) {
      if (kind === 'room' || (kind === 'item' && level.items[id]?.locked)) continue
      delete level[collections[kind]][id]
    }
  })
  return true
}
