/** STAND-IN (package B): click to select, drag items, Delete to remove. */
import type { Id, Point, Tool } from '@/contracts'
import {
  activeLevel,
  editorStore,
  type Gesture,
  projectStore,
  registries,
  select,
  service,
} from '@/core'

const DRAG_PIXELS = 3
const collections = {
  wall: 'walls',
  opening: 'openings',
  room: 'rooms',
  column: 'columns',
  item: 'items',
} as const

let drag: { id: Id; from: Point; gesture?: Gesture } | undefined

export const selectTool: Tool = {
  id: 'editor2d.select',
  order: 0,
  label: 'editor2d:tools.select',
  shortcut: 'v',
  onDown({ target, point }) {
    select(...(target ? [target] : []))
    const level = activeLevel(projectStore.getState().project)
    if (target?.kind === 'item' && !level.items[target.id]?.locked) {
      drag = { id: target.id, from: point }
    }
  },
  onMove({ point, mmPerPixel }) {
    if (!drag) return
    const { id, from } = drag
    const dx = point.x - from.x
    const dy = point.y - from.y
    if (!drag.gesture && Math.hypot(dx, dy) < DRAG_PIXELS * mmPerPixel) return
    drag.gesture ??= projectStore.beginGesture('editor2d:edits.move')
    drag.gesture.update((level, project) => {
      const item = level.items[id]
      if (!item) return
      const type =
        item.source.kind === 'catalogue' ? registries.itemTypes.get(item.source.typeId) : undefined
      const result = service('placement').place({
        level,
        defaults: project.defaults,
        itemId: id,
        size: item.size,
        mount: type?.mount ?? 'floor',
        rotationY: item.rotationY,
        point: { x: item.position.x + dx, y: 0, z: item.position.z + dy },
      })
      item.position = result.position
      item.rotationY = result.rotationY
      if (result.attachedTo) item.attachedTo = result.attachedTo
      else delete item.attachedTo
    })
  },
  onUp() {
    drag?.gesture?.commit()
    drag = undefined
  },
  onKey({ key }) {
    const { selection } = editorStore.getState()
    if ((key !== 'Delete' && key !== 'Backspace') || !selection.length) return false
    projectStore.edit('editor2d:edits.delete', (level) => {
      // A room disappears with its walls, not by itself.
      for (const { kind, id } of selection) if (kind !== 'room') delete level[collections[kind]][id]
    })
    return true
  },
  onCancel() {
    drag?.gesture?.cancel()
    drag = undefined
  },
}
