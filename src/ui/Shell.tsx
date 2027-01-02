import { Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { editorStore, useEditor, useHistory, useRegistry } from '@/core'
import icon from '../../assets/icon.svg'
import loading from '../../assets/loading.svg'
import { Button, Icon } from './controls'
import { Details } from './Details'
import { Dock } from './Dock'
import { Help } from './Help'
import { Library, Tools } from './Library'
import { tameNativeDrag } from './native-drag'
import { ProjectMenu } from './ProjectMenu'
import { useNarrow } from './panels'
import { Start } from './Start'
import { handleShortcut, isEnabled } from './shortcuts'
import './shell.css'

const NOTICE_MS = 6000

/** The plan or 3D. Going back to 3D keeps walking or flying, whichever it was. */
function Views() {
  const { t } = useTranslation()
  const mode = useEditor((state) => state.mode)
  const scene = useRef<'walk' | 'fly'>('walk')
  if (mode !== 'plan') scene.current = mode
  return (
    <nav className="fs-segments fs-views" aria-label={t('ui:views')}>
      <Button aria-pressed={mode === 'plan'} onClick={() => editorStore.setState({ mode: 'plan' })}>
        {t('ui:modes.plan')}
      </Button>
      <Button
        aria-pressed={mode !== 'plan'}
        onClick={() => editorStore.setState({ mode: scene.current })}
      >
        {t('ui:modes.scene')}
      </Button>
    </nav>
  )
}

function Actions() {
  const { t } = useTranslation()
  const actions = useRegistry('actions')
  const status = useEditor((state) => state.saveStatus)
  // Redraws the buttons when something they depend on changes.
  useEditor((state) => state)
  useHistory((state) => state)
  return (
    <div className="fs-actions">
      <span role="status" className="fs-status">
        {status !== 'idle' && t(`ui:status.${status}`)}
      </span>
      {actions
        .filter((action) => action.bar === 'top')
        .map((action) => (
          <Button
            className={action.id.startsWith('ui.') ? 'px-2!' : ''}
            title={t(action.label)}
            aria-label={t(action.label)}
            key={action.id}
            onClick={() => action.run()}
            disabled={!isEnabled(action)}
          >
            {action.id === 'ui.undo' || action.id === 'ui.redo' ? (
              <Icon name={action.id === 'ui.undo' ? 'undo' : 'redo'} />
            ) : (
              t(action.label)
            )}
          </Button>
        ))}
      <Help />
    </div>
  )
}

function Notice() {
  const { t } = useTranslation()
  const notice = useEditor((state) => state.notice)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => editorStore.setState({ notice: null }), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])
  if (!notice) return null
  return (
    <p
      role="alert"
      className="-translate-x-1/2 pointer-events-none absolute top-24 left-1/2 z-20 rounded-xl bg-ink px-4 py-3 text-white"
    >
      {t(notice)}
    </p>
  )
}

/** The panels float over the plan, which therefore never changes its size. */
function Panels() {
  const narrow = useNarrow()
  const [library, setLibrary] = useState(!narrow)
  const [details, setDetails] = useState(false)
  useEffect(() => {
    setLibrary(!narrow)
    setDetails(false)
  }, [narrow])
  const selected = useEditor(({ selection }) => selection.length > 0)
  const item = useEditor(({ selection }) =>
    selection.at(-1)?.kind === 'item' ? selection.at(-1)?.id : undefined,
  )
  // On a narrow screen an added item would be behind the list it came from.
  useEffect(() => {
    if (narrow && item) setLibrary(false)
  }, [narrow, item])
  useEffect(() => {
    if (!selected) setDetails(false)
  }, [selected])
  return (
    <>
      <Library hidden={narrow && details} open={library} onOpenChange={setLibrary} />
      {!(narrow && library) && <Details open={details} onOpenChange={setDetails} />}
    </>
  )
}

/** The same moving logo as in index.html. Like there, a short wait shows nothing. */
function Loading() {
  const { t } = useTranslation()
  return (
    <div className="fs-loading grid h-full place-items-center">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={icon} />
        <img src={loading} alt={t('ui:loading')} width="104" height="115" />
      </picture>
    </div>
  )
}

export function Shell() {
  const mode = useEditor((state) => state.mode)
  const narrow = useNarrow()
  const view = useRegistry('views').find(({ modes }) => modes.includes(mode))
  const overlays = useRegistry('overlays')
  useEffect(() => {
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])
  useEffect(tameNativeDrag, [])
  return (
    <div
      className="fs-editor relative h-dvh overflow-hidden text-sm"
      data-view={mode === 'plan' ? 'plan' : 'scene'}
    >
      <main className="absolute inset-0">
        <Suspense fallback={<Loading />}>{view && <view.View key={view.id} />}</Suspense>
      </main>
      <header className="fs-header">
        <div className="fs-brand">
          <h1>
            <img src={icon} alt="" width="31" height="34" />
            <span>Flatspace</span>
          </h1>
          <ProjectMenu />
        </div>
        <Views />
        <Actions />
      </header>
      {narrow && mode === 'plan' && <Tools strip />}
      <Start />
      <Panels />
      {mode !== 'plan' && <Dock />}
      {overlays.map(({ id, Overlay }) => (
        <Overlay key={id} />
      ))}
      <Notice />
    </div>
  )
}
