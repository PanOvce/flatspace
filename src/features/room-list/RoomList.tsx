import { useTranslation } from 'react-i18next'
import { projectStore, select, service, useIsSelected, useLevel } from '@/core'

function RoomRow({ id, number }: { id: string; number: number }) {
  const { t, i18n } = useTranslation()
  const level = useLevel()
  const selected = useIsSelected('room', id)
  const area = (service('geometry').roomShapes(level)[id]?.area ?? 0) / 1e6
  const placeholder = t('room-list:unnamed', { number })
  return (
    <li className="flex items-center gap-2">
      <input
        value={level.rooms[id]?.name ?? ''}
        placeholder={placeholder}
        aria-label={t('room-list:name', { room: placeholder })}
        className={`min-w-0 flex-1 rounded-lg px-2 py-1 ${selected ? 'bg-[#f8dccf]' : 'bg-black/5'}`}
        onFocus={() => select({ kind: 'room', id })}
        onChange={(event) => {
          const name = event.target.value
          projectStore.edit(
            'room-list:rename',
            (draft) => {
              const room = draft.rooms[id]
              if (room) room.name = name
            },
            { mergeKey: `rename:${id}` },
          )
        }}
      />
      <span className="text-black/60 tabular-nums">
        {t('room-list:area', {
          area: area.toLocaleString(i18n.language, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }),
        })}
      </span>
    </li>
  )
}

export function RoomList() {
  const { rooms } = useLevel()
  return (
    <ul className="flex flex-col gap-2">
      {Object.keys(rooms).map((id, i) => (
        <RoomRow key={id} id={id} number={i + 1} />
      ))}
    </ul>
  )
}
