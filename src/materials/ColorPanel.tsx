/** STAND-IN: recolours the parts of the selected item. Feature O does this for everything. */
import { useTranslation } from 'react-i18next'
import { projectStore, registries, useEditor, useLevel } from '@/core'
import { FinishEditor } from './FinishEditor'

export function ColorPanel() {
  const { t } = useTranslation()
  const level = useLevel()
  const id = useEditor(({ selection }) => (selection[0]?.kind === 'item' ? selection[0].id : ''))
  const item = level.items[id]
  if (item?.source.kind !== 'catalogue') return null
  return registries.itemTypes.get(item.source.typeId)?.parts.map((part) => (
    <section key={`${id}:${part.id}`} aria-label={t(part.label)}>
      <h3 className="mb-2 font-medium">{t(part.label)}</h3>
      <FinishEditor
        value={item.parts[part.id]}
        onChange={(finish) =>
          projectStore.edit(
            'materials:recolour',
            (draft) => {
              const target = draft.items[id]
              if (target) target.parts[part.id] = finish
            },
            { mergeKey: `recolour:${id}:${part.id}` },
          )
        }
      />
    </section>
  ))
}
