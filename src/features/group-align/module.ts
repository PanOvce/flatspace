import { defineModule } from '@/contracts'
import { activeLevel } from '@/core'
import { regroup } from './actions'
import { Panel } from './Panel'

export default defineModule({
  name: 'features/group-align',
  setup({ registries }) {
    registries.panels.add({
      id: 'group-align.panel',
      order: 5,
      place: 'selection',
      label: 'group-align:title',
      Panel,
      // One item has nothing to align to. In a group it can still be taken out.
      visible: ({ selection }, project) => {
        const { items } = activeLevel(project)
        const picked = selection.flatMap((s) => (s.kind === 'item' && items[s.id]) || [])
        return picked.length > 1 || !!picked[0]?.groupId
      },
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
