import { type CatalogueService, defineModule, SHELVES } from '@/contracts'
import { registries as allRegistries, paintedPart } from '@/core'
import { itemsPanelOf } from './ItemsPanel'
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
    registries.panels.add({
      id: 'catalogue.properties',
      order: 10,
      place: 'selection',
      label: 'catalogue:properties',
      visible: ({ selection }) => selection.length === 1 && selection[0]?.kind === 'item',
      Panel: PropertiesPanel,
    })
  },
})
