import { type CatalogueService, defineModule, SHELVES } from '@/contracts'
import { registries as allRegistries } from '@/core'
import { placeItem } from './add-item'
import { itemsPanelOf } from './ItemsPanel'
import { ItemPanel, MeasuresPanel } from './PropertiesPanel'
import { itemTypes, startParts } from './starter-set'

const catalogue: CatalogueService = {
  createItem(typeId, overrides) {
    const type = allRegistries.itemTypes.get(typeId)
    if (!type) throw new Error(`Unknown item type "${typeId}"`)
    return {
      source: { kind: 'catalogue', typeId },
      position: { x: 0, y: 0, z: 0 },
      rotationY: 0,
      size: { ...type.size },
      parts: startParts(typeId),
      ...overrides,
    }
  },
  addItem: placeItem,
}

export default defineModule({
  name: 'catalogue',
  setup({ provide, registries }) {
    provide('catalogue', catalogue)
    for (const type of itemTypes) registries.itemTypes.add(type)
    for (const shelf of SHELVES) {
      // People's own models are not in the catalogue.
      if (shelf === 'models') continue
      registries.panels.add({
        id: `catalogue.${shelf}`,
        order: 10,
        place: 'furnish',
        shelf,
        label: 'catalogue:title',
        Panel: itemsPanelOf(shelf),
      })
    }
    // Colours and materials lie between these two, see `features/restyling`.
    for (const [id, order, label, Panel] of [
      ['item', 10, 'catalogue:item', ItemPanel],
      ['properties', 20, 'catalogue:properties', MeasuresPanel],
    ] as const)
      registries.panels.add({
        id: `catalogue.${id}`,
        order,
        place: 'selection',
        label,
        visible: ({ selection }) => selection.length === 1 && selection[0]?.kind === 'item',
        Panel,
      })
  },
})
