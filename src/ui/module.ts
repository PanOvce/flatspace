import { defineModule } from '@/contracts'
import { projectStore } from '@/core'
import { Shell } from './Shell'

export default defineModule({
  name: 'ui',
  setup({ provide, registries: { actions } }) {
    provide('ui', { Shell })
    actions.add({
      id: 'ui.undo',
      order: 10,
      label: 'ui:undo',
      shortcut: 'mod+z',
      bar: 'top',
      enabled: () => projectStore.getState().past.length > 0,
      run: projectStore.undo,
    })
    actions.add({
      id: 'ui.redo',
      order: 11,
      label: 'ui:redo',
      shortcut: 'mod+shift+z',
      bar: 'top',
      enabled: () => projectStore.getState().future.length > 0,
      run: projectStore.redo,
    })
  },
})
