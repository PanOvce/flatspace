import { defineModule } from '@/contracts'
import { GridLayer, ItemsLayer, RoomsLayer, WallsLayer } from './layers'
import { PlanView } from './PlanView'
import { selectTool } from './select-tool'
import { wallTool } from './wall-tool'

export default defineModule({
  name: 'editor2d',
  setup({ registries: { views, planLayers, tools } }) {
    views.add({ id: 'editor2d.plan', modes: ['plan'], View: PlanView })
    planLayers.add({ id: 'editor2d.grid', order: 0, Layer: GridLayer })
    planLayers.add({ id: 'editor2d.rooms', order: 10, Layer: RoomsLayer })
    planLayers.add({ id: 'editor2d.walls', order: 20, Layer: WallsLayer })
    planLayers.add({ id: 'editor2d.items', order: 30, Layer: ItemsLayer })
    tools.add(selectTool)
    tools.add(wallTool)
  },
})
