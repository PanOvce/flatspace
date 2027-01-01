import { useTranslation } from 'react-i18next'
import type { Column } from '@/contracts'
import { projectStore, useLevel } from '@/core'
import { AngleField, DeleteButton, Fields, LengthField, shared } from './fields'
import { useSelectedIds } from './selected'

const SIZES = [
  ['x', 'width'],
  ['z', 'depth'],
  ['y', 'height'],
] as const

export function ColumnPanel() {
  const { t } = useTranslation()
  const ids = useSelectedIds('column')
  const level = useLevel()
  const columns = ids.flatMap((id) => level.columns[id] ?? [])
  const edit = (recipe: (column: Column) => void) =>
    projectStore.edit('editor2d:edits.columnProperties', (draft) => {
      for (const id of ids) {
        const column = draft.columns[id]
        if (column) recipe(column)
      }
    })
  return (
    <Fields key={ids.join()}>
      {SIZES.map(([axis, name]) => (
        <LengthField
          key={axis}
          label={t(`editor2d:fields.${name}`)}
          value={shared(columns.map(({ size }) => size[axis]))}
          min={10}
          onSave={(value) => edit((column) => void Object.assign(column.size, { [axis]: value }))}
        />
      ))}
      <AngleField
        label={t('editor2d:fields.rotation')}
        value={shared(columns.map(({ rotation }) => rotation))}
        onSave={(value) => edit((column) => void Object.assign(column, { rotation: value % 360 }))}
      />
      <DeleteButton />
    </Fields>
  )
}
