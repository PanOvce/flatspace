import { useTranslation } from 'react-i18next'
import { editorStore, SELECT_TOOL, useEditor, useLevel } from '@/core'
import { Button } from '@/ui/controls'
import { detect, useReview } from './session'

/** Says how to go on when there is a picture of the flat but no wall yet. */
export function NextStep() {
  const { t } = useTranslation()
  const { underlay, walls } = useLevel()
  const idle = useEditor(({ mode, toolId }) => mode === 'plan' && toolId === SELECT_TOOL)
  const status = useReview((state) => state.status)
  if (!underlay || underlay.hidden || !idle || status !== 'idle' || Object.keys(walls).length)
    return null
  return (
    <div className="-translate-x-1/2 fs-hint pointer-events-none absolute bottom-18 left-1/2 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-panel p-2 pl-4 shadow-black/10 shadow-lg">
      <p>{t('wall-review:next-step.text')}</p>
      <Button className="pointer-events-auto" onClick={() => void detect(underlay)}>
        {t('wall-review:next-step.find')}
      </Button>
      <Button
        look="main"
        className="pointer-events-auto"
        onClick={() => editorStore.setState({ toolId: 'editor2d.wall' })}
      >
        {t('wall-review:next-step.draw')}
      </Button>
    </div>
  )
}
