import { type CatalogueService, defineModule } from '@/contracts'
import { registries as allRegistries, paintedPart } from '@/core'
import { ItemsPanel } from './ItemsPanel'
import { Placeholder } from './Placeholder'

const catalogue: CatalogueService = {
  createItem(typeId, overrides) {
    const type = allRegistries.itemTypes.get(typeId)
    if (!type) throw new Error(`Unknown item type "${typeId}"`)
    return {
      source: { kind: 'catalogue', typeId },
      position: { x: 0, y: 0, z: 0 },
      rotationY: 0,
      size: { ...type.size },
      parts: Object.fromEntries(type.parts.map((part) => [part.id, paintedPart('#b9c4c9')])),
      ...overrides,
    }
  },
}

export default defineModule({
  name: 'catalogue',
  setup({ provide, registries }) {
    provide('catalogue', catalogue)
    registries.itemTypes.add({
      id: 'catalogue.placeholder',
      label: 'catalogue:box',
      category: 'placeholder',
      mount: 'floor',
      size: { x: 1000, y: 750, z: 600 },
      parts: [{ id: 'body', label: 'catalogue:body' }],
      solid: true,
      Model: Placeholder,
    })
    registries.panels.add({
      id: 'catalogue.items',
      order: 10,
      label: 'catalogue:title',
      Panel: ItemsPanel,
    })
  },
})
