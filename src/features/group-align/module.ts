import { defineModule } from '@/contracts'
import { activeLevel } from '@/core'
import { regroup } from './actions'
import { Panel } from './Panel'

export default defineModule({
  name: 'features/group-align',
  setup({ registries }) {
    registries.panels.add({
      id: 'group-align.panel',
      order: 13,
      label: 'group-align:title',
      Panel,
      visible: ({ selection }, project) =>
        selection.some((s) => s.kind === 'item' && activeLevel(project).items[s.id]),
    })
    for (const action of ['group', 'ungroup'] as const) {
      registries.actions.add({
        id: `group-align.${action}`,
        label: `group-align:${action}`,
        shortcut: action === 'group' ? 'mod+g' : 'mod+shift+g',
        run: () => regroup(action),
      })
    }
  },
})
