import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Mode } from '@/contracts'
import { editorStore, useEditor } from '@/core'
import { Button, Icon } from './controls'
import { isIcon } from './controls/Icon'
import { Section, usePanels } from './panels'

const MOVES: Mode[] = ['walk', 'fly']

/** Everything about looking at the flat in 3D. Stays open while looking around, to see the effect. */
export function Dock() {
  const { t } = useTranslation()
  const mode = useEditor((state) => state.mode)
  const panels = usePanels('scene')
  const [open, setOpen] = useState<string>()
  const shown = panels.find(({ id }) => id === open)
  return (
    <div className="fs-dock">
      <div className="fs-dock-bar">
        <nav className="fs-segments" aria-label={t('ui:move')}>
          {MOVES.map((id) => (
            <Button
              key={id}
              active={id === mode}
              onClick={() => editorStore.setState({ mode: id })}
            >
              {t(`ui:modes.${id}`)}
            </Button>
          ))}
        </nav>
        {panels.map(({ id, label, icon }) => (
          <Button
            key={id}
            aria-label={t(label)}
            title={t(label)}
            aria-expanded={id === open}
            onClick={() => setOpen(id === open ? undefined : id)}
          >
            {isIcon(icon) && <Icon name={icon} />}
            <span>{t(label)}</span>
          </Button>
        ))}
      </div>
      {shown && (
        <div className="fs-dock-panel">
          <Section key={shown.id} panel={shown} />
        </div>
      )}
    </div>
  )
}
