import { useTranslation } from 'react-i18next'
import { registries, select, useEditor, useLevel } from '@/core'
import { Button, Icon } from './controls'
import { Section, useNarrow, usePanels } from './panels'

/** What people call the thing that is selected. */
function useTitle() {
  const { t } = useTranslation()
  const level = useLevel()
  const selection = useEditor((state) => state.selection)
  const [first] = selection
  if (!first) return ''
  if (selection.length > 1) return t('ui:selected.several', { count: selection.length })
  if (first.kind === 'item') {
    const item = level.items[first.id]
    const type =
      item?.source.kind === 'catalogue' ? registries.itemTypes.get(item.source.typeId) : undefined
    return item?.name || t(type?.label ?? 'ui:selected.item')
  }
  if (first.kind === 'room') return level.rooms[first.id]?.name || t('ui:selected.room')
  if (first.kind === 'opening')
    return t(`ui:selected.${level.openings[first.id]?.kind ?? 'opening'}`)
  return t(`ui:selected.${first.kind}`)
}

type Props = { open: boolean; onOpenChange: (open: boolean) => void }

/** Settings of what is selected, and nothing else. Not there while nothing is selected. */
export function Details({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const narrow = useNarrow()
  const selection = useEditor((state) => state.selection)
  const panels = usePanels('selection')
  const title = useTitle()
  if (!selection.length || !panels.length) return null
  // On a narrow screen only its name, so that the thing itself can still be seen and dragged.
  const folded = narrow && !open
  return (
    <aside aria-label={t('ui:details')} className="fs-details" data-open={!folded}>
      <div className="fs-details-head">
        <h2 className="first-letter:uppercase">{title}</h2>
        {narrow && (
          <Button aria-expanded={open} onClick={() => onOpenChange(!open)}>
            <Icon name={open ? 'open' : 'edit'} />
            {t(open ? 'ui:fold' : 'ui:edit')}
          </Button>
        )}
        <Button
          className="px-2!"
          aria-label={t('ui:deselect')}
          title={t('ui:deselect')}
          onClick={() => select()}
        >
          <Icon name="close" />
        </Button>
      </div>
      {/* Another thing starts at the top again. */}
      <div key={selection.map(({ id }) => id).join()} className="fs-scroll" hidden={folded}>
        {panels.map((panel, index) => (
          <Section key={panel.id} panel={panel} untitled={index === 0} />
        ))}
      </div>
    </aside>
  )
}
