/** STAND-IN (package I, feature M): a click puts the item in the middle of a room. */
import { useTranslation } from 'react-i18next'
import type { Point } from '@/contracts'
import {
  activeLevel,
  editorStore,
  newId,
  projectStore,
  registries,
  select,
  service,
  useRegistry,
} from '@/core'
import { Button } from '@/ui/controls'

/** The selected room, otherwise the largest one. */
function spot(): Point {
  const level = activeLevel(projectStore.getState().project)
  const shapes = service('geometry').roomShapes(level)
  const selected = editorStore.getState().selection.find((entry) => entry.kind === 'room')
  const largest = Object.values(shapes).sort((a, b) => b.area - a.area)[0]
  return ((selected && shapes[selected.id]) ?? largest)?.centre ?? { x: 0, y: 0 }
}

function addItem(typeId: string) {
  const type = registries.itemTypes.get(typeId)
  if (!type) return
  const { project } = projectStore.getState()
  const item = service('catalogue').createItem(typeId)
  const { x, y } = spot()
  const { position, rotationY, attachedTo } = service('placement').place({
    level: activeLevel(project),
    defaults: project.defaults,
    size: item.size,
    mount: type.mount,
    rotationY: item.rotationY,
    point: { x, y: 0, z: y },
  })
  const id = newId()
  projectStore.edit('catalogue:add', (level) => {
    level.items[id] = { ...item, position, rotationY, ...(attachedTo && { attachedTo }) }
  })
  select({ kind: 'item', id })
}

export function ItemsPanel() {
  const { t } = useTranslation()
  const types = useRegistry('itemTypes')
  return (
    <div className="flex flex-col gap-2">
      {types.map((type) => (
        <Button key={type.id} onClick={() => addItem(type.id)}>
          {t('catalogue:addItem', { item: t(type.label) })}
        </Button>
      ))}
    </div>
  )
}
