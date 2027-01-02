import { defineModule } from '@/contracts'
import { editorStore } from '@/core'
import { currentLevel } from './current'
import { GridLayer, UnderlayLayer } from './layers/background'
import { ColumnsLayer, LabelsLayer, OpeningsLayer, RoomsLayer, WallsLayer } from './layers/building'
import { DimensionsLayer } from './layers/dimensions'
import { ItemsLayer } from './layers/items'
import { fitOpenings, keepOpeningsInPlace } from './openings'
import { PlanView } from './PlanView'
import { ColumnPanel } from './panels/ColumnPanel'
import { DefaultsPanel } from './panels/DefaultsPanel'
import { OpeningPanel } from './panels/OpeningPanel'
import { RoomPanel } from './panels/RoomPanel'
import { WallPanel } from './panels/WallPanel'
import { fitView } from './plan-view'
import './plan-area'
import { columnTool } from './tools/column-tool'
import { createOpeningTool } from './tools/opening-tool'
import { selectTool } from './tools/select-tool'
import { tapeTool } from './tools/tape-tool'
import { createWallTool } from './tools/wall-tool'

const LOW_WALL = 1100

export default defineModule({
  name: 'editor2d',
  setup({ registries: { views, planLayers, tools, panels, actions, normalizers, starts } }) {
    views.add({ id: 'editor2d.plan', modes: ['plan'], View: PlanView })

    starts.add({
      id: 'editor2d.draw',
      order: 10,
      label: 'editor2d:start.label',
      text: 'editor2d:start.text',
      icon: 'wall',
      run: () => editorStore.setState({ toolId: 'editor2d.wall' }),
    })

    planLayers.add({ id: 'editor2d.grid', order: 0, Layer: GridLayer })
    planLayers.add({ id: 'editor2d.rooms', order: 10, Layer: RoomsLayer })
    planLayers.add({ id: 'editor2d.underlay', order: 15, Layer: UnderlayLayer })
    planLayers.add({ id: 'editor2d.walls', order: 20, Layer: WallsLayer })
    planLayers.add({ id: 'editor2d.openings', order: 22, Layer: OpeningsLayer })
    planLayers.add({ id: 'editor2d.columns', order: 24, Layer: ColumnsLayer })
    planLayers.add({ id: 'editor2d.items', order: 30, Layer: ItemsLayer })
    planLayers.add({ id: 'editor2d.dimensions', order: 40, Layer: DimensionsLayer })
    planLayers.add({ id: 'editor2d.labels', order: 50, Layer: LabelsLayer })

    const label = (name: string) => `editor2d:tools.${name}`
    tools.add(selectTool)
    tools.add(
      createWallTool({
        id: 'editor2d.wall',
        order: 10,
        label: label('wall'),
        icon: 'wall',
        shortcut: 'w',
      }),
    )
    tools.add(
      createWallTool({
        id: 'editor2d.low-wall',
        order: 12,
        label: label('lowWall'),
        icon: 'low-wall',
        shortcut: 'h',
        height: LOW_WALL,
      }),
    )
    tools.add(
      createOpeningTool('door', {
        id: 'editor2d.door',
        order: 20,
        label: label('door'),
        icon: 'door',
        shortcut: 'd',
      }),
    )
    tools.add(
      createOpeningTool('window', {
        id: 'editor2d.window',
        order: 21,
        label: label('window'),
        icon: 'window',
        shortcut: 'n',
      }),
    )
    tools.add(
      createOpeningTool('opening', {
        id: 'editor2d.opening',
        order: 22,
        label: label('opening'),
        icon: 'opening',
        shortcut: 'o',
      }),
    )
    tools.add(columnTool)
    tools.add(tapeTool)

    for (const [kind, Panel] of [
      ['wall', WallPanel],
      ['opening', OpeningPanel],
      ['room', RoomPanel],
      ['column', ColumnPanel],
    ] as const) {
      panels.add({
        id: `editor2d.${kind}`,
        order: 10,
        place: 'selection',
        label: `editor2d:panels.${kind}`,
        visible: ({ mode, selection }) =>
          mode === 'plan' &&
          selection.length > 0 &&
          selection.every((entry) => entry.kind === kind),
        Panel,
      })
    }
    panels.add({
      id: 'editor2d.defaults',
      order: 40,
      place: 'build',
      label: 'editor2d:panels.defaults',
      visible: ({ mode }) => mode === 'plan',
      Panel: DefaultsPanel,
    })

    actions.add({
      id: 'editor2d.fit',
      label: 'editor2d:view.fit',
      shortcut: '0',
      enabled: ({ mode }) => mode === 'plan',
      run: () => fitView(currentLevel()),
    })

    normalizers.add(keepOpeningsInPlace)
    normalizers.add(fitOpenings)
  },
})
