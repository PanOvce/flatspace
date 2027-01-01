import { lazy } from 'react'
import { defineModule } from '@/contracts'
import { CameraPanel } from './CameraPanel'
import { capturePng, setCameraPose, view } from './camera'
import { FlatLayer } from './FlatLayer'
import { HighlightLayer } from './HighlightLayer'
import { ItemsLayer } from './ItemsLayer'

export default defineModule({
  name: 'viewer3d',
  setup({ provide, registries }) {
    provide('viewer', { cameraPose: () => view.pose, setCameraPose, capturePng })
    registries.views.add({
      id: 'viewer3d.scene',
      modes: ['walk', 'fly'],
      View: lazy(() => import('./SceneView')),
    })
    registries.sceneLayers.add({ id: 'viewer3d.flat', order: 10, Layer: FlatLayer })
    registries.sceneLayers.add({ id: 'viewer3d.items', order: 20, Layer: ItemsLayer })
    registries.sceneLayers.add({ id: 'viewer3d.highlight', order: 90, Layer: HighlightLayer })
    registries.panels.add({
      id: 'viewer3d.camera',
      order: 80,
      label: 'viewer3d:camera',
      visible: ({ mode }) => mode !== 'plan',
      Panel: CameraPanel,
    })
  },
})
