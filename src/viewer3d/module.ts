import { lazy } from 'react'
import { defineModule } from '@/contracts'
import { capturePng, view } from './camera'
import { FlatLayer, ItemsLayer } from './layers'

export default defineModule({
  name: 'viewer3d',
  setup({ provide, registries }) {
    provide('viewer', {
      cameraPose: () => view.pose,
      setCameraPose(pose) {
        view.pose = pose
        view.invalidate?.()
      },
      capturePng,
    })
    registries.views.add({
      id: 'viewer3d.scene',
      modes: ['walk', 'fly'],
      View: lazy(() => import('./SceneView')),
    })
    registries.sceneLayers.add({ id: 'viewer3d.flat', order: 10, Layer: FlatLayer })
    registries.sceneLayers.add({ id: 'viewer3d.items', order: 20, Layer: ItemsLayer })
  },
})
