import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Level, Start as Way } from '@/contracts'
import {
  activeLevel,
  editorStore,
  projectStore,
  SELECT_TOOL,
  useEditor,
  useLevel,
  useProject,
  useRegistry,
} from '@/core'
import { Button, Icon } from './controls'
import { isIcon } from './controls/Icon'
import { showTab } from './Library'

const none = (...lists: object[]) => lists.every((list) => !Object.keys(list).length)
const nothingBuilt = ({ walls, columns, items }: Level) => none(walls, columns, items)

/** True while something is dragged from the left panel, which may be dropped where the card is. */
function useDragging() {
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    // Later than the browser's own start of the drag, which a change of the page can end.
    const start = () => setTimeout(() => setDragging(true))
    const end = () => setTimeout(() => setDragging(false))
    window.addEventListener('dragstart', start)
    window.addEventListener('dragend', end)
    return () => {
      window.removeEventListener('dragstart', start)
      window.removeEventListener('dragend', end)
    }
  }, [])
  return dragging
}

/** Ways to begin, in the middle of an empty plan or an empty 3D view. */
export function Start() {
  const { t } = useTranslation()
  const starts = useRegistry('starts')
  const level = useLevel()
  const projectId = useProject((project) => project.id)
  const inPlan = useEditor(({ mode }) => mode === 'plan')
  const drawing = useEditor(({ toolId }) => toolId !== SELECT_TOOL)
  const [closed, close] = useState<string>()
  const dragging = useDragging()
  if (!nothingBuilt(level) || dragging) return null
  // In the plan there is something to see or to do then. The 3D view stays empty.
  if (inPlan && (drawing || level.underlay || closed === projectId)) return null

  function begin({ label, run }: Way) {
    editorStore.setState({ mode: 'plan' })
    run(t(label))
    showTab(none(activeLevel(projectStore.getState().project).walls) ? 'build' : 'furnish')
  }
  const lines = starts.filter(({ Picture }) => !Picture)
  const pictures = starts.filter(({ Picture }) => Picture)
  const title = t(inPlan ? 'ui:start.title' : 'ui:start.scene')
  return (
    <section aria-label={title} className="fs-start">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-lg">{title}</h2>
        {inPlan && (
          <Button
            className="-mt-1 -mr-1 px-2!"
            aria-label={t('ui:close')}
            title={t('ui:close')}
            onClick={() => close(projectId)}
          >
            <Icon name="close" />
          </Button>
        )}
      </div>
      {level.underlay ? (
        <>
          <p className="text-dim">{t('ui:start.onlyPicture')}</p>
          <Button look="main" onClick={() => editorStore.setState({ mode: 'plan' })}>
            {t('ui:start.toPlan')}
          </Button>
        </>
      ) : (
        <>
          {!inPlan && <p className="text-dim">{t('ui:start.sceneText')}</p>}
          <div className="grid gap-2">
            {lines.map((way) => (
              <button
                type="button"
                key={way.id}
                aria-label={t(way.label)}
                className="fs-start-line"
                onClick={() => begin(way)}
              >
                {isIcon(way.icon) && <Icon name={way.icon} />}
                <span>
                  <span className="block font-medium">{t(way.label)}</span>
                  {way.text && <span className="block text-dim text-xs">{t(way.text)}</span>}
                </span>
              </button>
            ))}
          </div>
          <h3 className="font-medium">{t('ui:start.templates')}</h3>
          <div className="grid grid-cols-3 gap-2">
            {pictures.map((way) => (
              <button
                type="button"
                key={way.id}
                className="fs-start-picture"
                onClick={() => begin(way)}
              >
                {way.Picture && <way.Picture />}
                {t(way.label)}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
