import { useTranslation } from 'react-i18next'
import type { Opening } from '@/contracts'
import { projectStore, service, useLevel, useProject } from '@/core'
import { Button } from '@/ui/controls'
import { unit } from '../math'
import {
  fitOffset,
  freeStretches,
  MIN_OPENING,
  resizeOpening,
  takenStretches,
  usableStretch,
} from '../openings'
import { DeleteButton, Fields, LengthField } from './fields'
import { useSelectedIds } from './selected'
import { endName } from './WallPanel'

const MIN_HEIGHT = 50

export function OpeningPanel() {
  const { t } = useTranslation()
  const ids = useSelectedIds('opening')
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const id = ids.length === 1 ? ids[0] : undefined
  const opening = id ? level.openings[id] : undefined
  const shape = opening && service('geometry').wallShapes(level, defaults)[opening.wallId]
  if (!id || !opening || !shape) {
    return (
      <Fields>
        <p>{t('editor2d:several', { count: ids.length })}</p>
        <DeleteButton />
      </Fields>
    )
  }
  const { offset, width, height, sill, swing, kind } = opening
  const usable = usableStretch(shape)
  const free = freeStretches(usable, takenStretches(level, opening.wallId, id))
  const edit = (change: Partial<Opening>) =>
    projectStore.edit('editor2d:edits.openingProperties', (draft) => {
      Object.assign(draft.openings[id] ?? {}, change)
    })
  const moveTo = (wanted: number) => edit({ offset: fitOffset(free, width, wanted) ?? offset })
  const direction = unit(...shape.ends)
  const turn = (part: 0 | 1) => {
    const [hinge, way] = (swing ?? 'left-in').split('-')
    const next =
      part === 0
        ? `${hinge === 'left' ? 'right' : 'left'}-${way}`
        : `${hinge}-${way === 'in' ? 'out' : 'in'}`
    edit({ swing: next as Opening['swing'] })
  }
  const distances = [
    {
      end: 'from' as const,
      value: offset - usable.start,
      save: (value: number) => moveTo(usable.start + value),
    },
    {
      end: 'to' as const,
      value: usable.end - offset - width,
      save: (value: number) => moveTo(usable.end - value - width),
    },
  ]
  return (
    <Fields key={id}>
      <LengthField
        label={t('editor2d:fields.width')}
        value={width}
        min={MIN_OPENING}
        onSave={(wanted) => edit(resizeOpening(free, opening, wanted))}
      />
      <LengthField
        label={t('editor2d:fields.height')}
        value={height}
        min={MIN_HEIGHT}
        onSave={(wanted) =>
          edit({ height: Math.min(wanted, Math.max(MIN_HEIGHT, shape.height - sill)) })
        }
      />
      {kind !== 'door' && (
        <LengthField
          label={t('editor2d:fields.sill')}
          value={sill}
          min={0}
          onSave={(wanted) => edit({ sill: Math.min(wanted, Math.max(0, shape.height - height)) })}
        />
      )}
      {distances.map(({ end, value, save }) => (
        <LengthField
          key={end}
          label={t(`editor2d:distance.${endName(direction, end)}`)}
          value={Math.max(0, value)}
          min={0}
          onSave={save}
        />
      ))}
      {kind === 'door' && (
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => turn(0)}>
            {t('editor2d:swapHinges')}
          </Button>
          <Button className="flex-1" onClick={() => turn(1)}>
            {t('editor2d:swapDirection')}
          </Button>
        </div>
      )}
      <DeleteButton />
    </Fields>
  )
}
