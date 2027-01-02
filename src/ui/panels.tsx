import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import type { Panel, PanelPlace } from '@/contracts'
import { useEditor, useHistory, useRegistry } from '@/core'

/** Below this the panels are sheets over the lower half. Matches shell.css and the fitted plan. */
const narrow = () => matchMedia('(width < 960px)')

export const useNarrow = () =>
  useSyncExternalStore(
    (changed) => {
      const query = narrow()
      query.addEventListener('change', changed)
      return () => query.removeEventListener('change', changed)
    },
    () => narrow().matches,
  )

/** The panels of one place that have something to show. */
export function usePanels(place: PanelPlace) {
  const editor = useEditor((state) => state)
  const project = useHistory((state) => state.project)
  return useRegistry('panels').filter(
    (panel) => panel.place === place && (panel.visible?.(editor, project) ?? true),
  )
}

type SectionProps = {
  panel: Panel
  hidden?: boolean
  /** Its name is already shown above it. */
  untitled?: boolean
}

/** Hidden ones stay, so that nothing that was typed or started is lost. */
export function Section({ panel: { label, Panel: Content }, hidden, untitled }: SectionProps) {
  const { t } = useTranslation()
  return (
    <section hidden={hidden} aria-label={t(label)} className="fs-section">
      <h3 className={untitled ? 'sr-only' : ''}>{t(label)}</h3>
      <Content />
    </section>
  )
}
