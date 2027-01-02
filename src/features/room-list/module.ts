import { defineModule } from '@/contracts'
import { activeLevel } from '@/core'
import { RoomList } from './RoomList'

/** Small on purpose: also the example to copy for a new feature. */
export default defineModule({
  name: 'features/room-list',
  setup: ({ registries }) =>
    void registries.panels.add({
      id: 'room-list.panel',
      order: 30,
      place: 'build',
      label: 'room-list:title',
      visible: ({ mode }, project) =>
        mode === 'plan' && Object.keys(activeLevel(project).rooms).length > 0,
      Panel: RoomList,
    }),
})
