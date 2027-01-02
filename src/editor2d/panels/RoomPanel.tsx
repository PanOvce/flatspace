import { useTranslation } from 'react-i18next'
import { projectStore, useLevel } from '@/core'
import { Input } from '@/ui/controls'
import { Fields, LengthField, shared } from './fields'
import { useSelectedIds } from './selected'

export function RoomPanel() {
  const { t } = useTranslation()
  const ids = useSelectedIds('room')
  const { rooms } = useLevel()
  const id = ids.length === 1 ? ids[0] : undefined
  const room = id ? rooms[id] : undefined
  return (
    <Fields key={ids.join()}>
      {id && room && (
        <label className="flex items-center gap-2">
          {t('editor2d:fields.name')}
          <Input
            className="min-w-0 flex-1"
            value={room.name}
            placeholder={t('editor2d:roomName', { number: Object.keys(rooms).indexOf(id) + 1 })}
            onChange={(event) => {
              const name = event.target.value
              projectStore.edit(
                'editor2d:edits.roomName',
                (draft) => {
                  const target = draft.rooms[id]
                  if (target) target.name = name
                },
                { mergeKey: `room-name:${id}` },
              )
            }}
          />
        </label>
      )}
      <LengthField
        label={t('editor2d:fields.ceiling')}
        value={shared(ids.flatMap((entry) => rooms[entry]?.ceilingHeight ?? []))}
        min={500}
        onSave={(height) =>
          projectStore.edit('editor2d:edits.ceiling', (draft) => {
            for (const entry of ids) {
              const target = draft.rooms[entry]
              if (target) target.ceilingHeight = height
            }
          })
        }
      />
    </Fields>
  )
}
