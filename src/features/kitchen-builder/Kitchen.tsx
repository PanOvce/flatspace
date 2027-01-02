/** Settings of a kitchen that stands in the flat, as one thing. */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Id, Level, PartFinish, Selection } from '@/contracts'
import {
  editorStore,
  projectStore,
  registries,
  select,
  service,
  useEditor,
  useLevel,
  useProject,
} from '@/core'
import { Button, Icon, Select } from '@/ui/controls'
import { Form } from './Builder'
import { close, reopen, useBuilder } from './draft'
import { kindOf, piecesOf, recognise } from './existing'

/** The kitchen that all selected things belong to. */
export function selectedKitchen(selection: Selection[], { items }: Level): Id | undefined {
  const groups = new Set(
    selection.map(({ kind, id }) => (kind === 'item' ? items[id]?.groupId : undefined)),
  )
  const [groupId] = groups
  return groups.size === 1 &&
    groupId &&
    Object.values(items).some((item) => item.groupId === groupId && kindOf(item) === 'plinth')
    ? groupId
    : undefined
}

export function KitchenPanel() {
  const selection = useEditor((state) => state.selection)
  const groupId = selectedKitchen(selection, useLevel())
  return groupId ? <Kitchen key={groupId} groupId={groupId} /> : null
}

function Kitchen({ groupId }: { groupId: Id }) {
  const { t } = useTranslation('kitchen-builder')
  const project = useProject((p) => p)
  const level = useLevel()
  const changing = useBuilder((state) => state.open && state.groupId === groupId)
  const whole = useEditor((state) => state.selection.length > 1)
  // Selecting something else ends it.
  useEffect(
    () => () => {
      if (useBuilder.getState().groupId === groupId) close()
    },
    [groupId],
  )
  if (changing) return <Form />
  return (
    <div className="grid gap-2">
      <div className="flex gap-1.5">
        <Button
          className="flex-1"
          onClick={() => {
            if (!reopen(project, groupId, recognise(level, project.defaults, groupId)))
              editorStore.setState({ notice: 'kitchen-builder:apart' })
          }}
        >
          {t('change')}
        </Button>
        <Button
          aria-label={t('delete')}
          title={t('delete')}
          onClick={() =>
            projectStore.edit('kitchen-builder:delete', (draft) => {
              for (const [id, item] of Object.entries(draft.items))
                if (item.groupId === groupId && !item.locked) delete draft.items[id]
            })
          }
        >
          <Icon name="trash" />
        </Button>
      </div>
      {whole ? (
        <details>
          <summary className="cursor-pointer">{t('colours')}</summary>
          <div className="mt-2">
            <Colours groupId={groupId} />
          </div>
        </details>
      ) : (
        <Button
          onClick={() =>
            select(...piecesOf(level, groupId).map(([id]) => ({ kind: 'item' as const, id })))
          }
        >
          {t('whole')}
        </Button>
      )}
    </div>
  )
}

/** What people want to change first comes first. */
const PARTS = ['front', 'stone', 'body', 'metal', 'trim', 'glass']

function Colours({ groupId }: { groupId: Id }) {
  const { t } = useTranslation('kitchen-builder')
  const level = useLevel()
  const [part, choose] = useState('front')
  const has = (typeId: string, id: string) =>
    registries.itemTypes.get(typeId)?.parts.some((p) => p.id === id) ?? false
  const shown = piecesOf(level, groupId).find(([, item]) => item.parts[part])?.[1]
  const { FinishEditor } = service('materials')
  function paint(finish: PartFinish) {
    projectStore.edit(
      'kitchen-builder:colours',
      (draft) => {
        for (const item of Object.values(draft.items)) {
          const { source } = item
          if (item.groupId !== groupId || source.kind !== 'catalogue') continue
          if (kindOf(item) && has(source.typeId, part)) item.parts[part] = finish
        }
      },
      { mergeKey: `kitchen:${groupId}:${part}` },
    )
  }
  return (
    <div className="grid gap-3">
      <Select aria-label={t('part')} value={part} onChange={(e) => choose(e.target.value)}>
        {PARTS.map((id) => (
          <option key={id} value={id}>
            {t(`kitchen:${id}`)}
          </option>
        ))}
      </Select>
      <FinishEditor key={part} value={shown?.parts[part]} onChange={paint} />
    </div>
  )
}
