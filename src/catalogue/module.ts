import { type CatalogueService, defineModule } from '@/contracts'
import { registries as allRegistries, paintedPart } from '@/core'
import { ItemsPanel } from './ItemsPanel'
import { PropertiesPanel } from './PropertiesPanel'
import { itemTypes, startColors } from './starter-set'

const catalogue: CatalogueService = {
  createItem(typeId, overrides) {
    const type = allRegistries.itemTypes.get(typeId)
    if (!type) throw new Error(`Unknown item type "${typeId}"`)
    return {
      source: { kind: 'catalogue', typeId },
      position: { x: 0, y: 0, z: 0 },
      rotationY: 0,
      size: { ...type.size },
      parts: Object.fromEntries(
        Object.entries(startColors(typeId)).map(([part, color]) => [part, paintedPart(color)]),
      ),
      ...overrides,
    }
  },
}

export default defineModule({
  name: 'catalogue',
  setup({ provide, registries }) {
    provide('catalogue', catalogue)
    for (const type of itemTypes) registries.itemTypes.add(type)
    registries.panels.add({
      id: 'catalogue.items',
      order: 10,
      label: 'catalogue:title',
      Panel: ItemsPanel,
    })
    registries.panels.add({
      id: 'catalogue.properties',
      order: 15,
      label: 'catalogue:properties',
      visible: ({ selection }) => selection.length === 1 && selection[0]?.kind === 'item',
      Panel: PropertiesPanel,
    })
  },
})
