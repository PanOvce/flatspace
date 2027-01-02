import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Mode } from '@/contracts'
import { editorStore, useEditor, useHistory, useRegistry } from '@/core'
import icon from '../../assets/icon.svg'
import { Button } from './controls'
import { Help } from './Help'
import { tameNativeDrag } from './native-drag'
import { handleShortcut, isEnabled } from './shortcuts'
import './shell.css'

const MODES: Mode[] = ['plan', 'walk', 'fly']
const NOTICE_MS = 6000

function Panels() {
  const { t } = useTranslation()
  const editor = useEditor((state) => state)
  const project = useHistory((state) => state.project)
  const panels = useRegistry('panels').filter((panel) => panel.visible?.(editor, project) ?? true)
  const [open, setOpen] = useState(() => matchMedia('(min-width:880px)').matches)
  const list = useRef<HTMLDivElement>(null)
  const first = panels[0]?.id
  useEffect(() => {
    const wide = matchMedia('(min-width:880px)')
    function resize() {
      setOpen(wide.matches)
    }
    wide.addEventListener('change', resize)
    return () => wide.removeEventListener('change', resize)
  }, [])
  // A newly registered leading panel (e.g. Projects) must be reachable even after scrolling.
  useLayoutEffect(() => {
    if (first && list.current) {
      list.current.scrollTop = 0
      if (first === 'storage.projects') setOpen(true)
    }
  }, [first])
  return (
    <aside aria-label={t('ui:panels')} className="fs-panels" data-open={open}>
      <div className="fs-panel-head">
        {open && (
          <select
            aria-label={t('ui:jump')}
            value=""
            onChange={(event) => {
              const section = list.current
                ?.querySelectorAll(':scope > fieldset > section')
                .item(Number(event.target.value))
              if (section instanceof HTMLElement) {
                section.focus({ preventScroll: true })
                section.scrollIntoView({ block: 'start' })
              }
            }}
          >
            <option value="" disabled>
              {t('ui:jump')}
            </option>
            {panels.map(({ id, label }, index) => (
              <option key={id} value={index}>
                {t(label)}
              </option>
            ))}
          </select>
        )}
        <Button
          aria-expanded={open}
          aria-controls="panel-list"
          aria-label={t(open ? 'ui:hide' : 'ui:show')}
          onClick={() => setOpen(!open)}
        >
          {open ? '×' : t('ui:panels')}
        </Button>
      </div>
      <div id="panel-list" ref={list}>
        <fieldset className="min-w-0" onFocus={() => setOpen(true)}>
          {panels.map(({ id, label, Panel }) => (
            <section key={id} tabIndex={-1} aria-label={t(label)}>
              <h2>{t(label)}</h2>
              <Panel />
            </section>
          ))}
        </fieldset>
      </div>
    </aside>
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
            className={action.id.startsWith('ui.') ? 'text-lg' : ''}
            title={t(action.label)}
            aria-label={t(action.label)}
            key={action.id}
            onClick={() => action.run()}
            disabled={!isEnabled(action)}
          >
            {action.id === 'ui.undo'
              ? '\u21b6'
              : action.id === 'ui.redo'
                ? '\u21b7'
                : t(action.label)}
          </Button>
        ))}
      <Help />
    </div>
  )
}

function Tools() {
  const { t } = useTranslation()
  const tools = useRegistry('tools')
  const toolId = useEditor((state) => state.toolId)
  const strip = useRef<HTMLElement>(null)
  useEffect(() => {
    if (toolId)
      strip.current
        ?.querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [toolId])
  return (
    <nav ref={strip} className="fs-tools" aria-label={t('ui:tools')}>
      {tools.map(({ id, label, shortcut }) => (
        <Button
          key={id}
          aria-label={t(label)}
          title={t(label)}
          active={id === toolId}
          onClick={() => editorStore.setState({ toolId: id })}
        >
          {t(label)}
          {shortcut && <kbd>{shortcut.toUpperCase()}</kbd>}
        </Button>
      ))}
    </nav>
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
      className="-translate-x-1/2 pointer-events-none absolute top-24 left-1/2 rounded-xl bg-[#202520] px-4 py-3 text-white"
    >
      {t(notice)}
    </p>
  )
}

export function Shell() {
  const { t } = useTranslation()
  const mode = useEditor((state) => state.mode)
  const view = useRegistry('views').find(({ modes }) => modes.includes(mode))
  useEffect(() => {
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])
  useEffect(tameNativeDrag, [])
  return (
    <div className="fs-editor relative h-dvh overflow-hidden text-[#242b28] text-sm">
      <main className="absolute inset-0">
        <Suspense fallback={<p className="grid h-full place-items-center">{t('ui:loading')}</p>}>
          {view && <view.View key={view.id} />}
        </Suspense>
      </main>
      <header className="fs-header">
        <h1>
          <img src={icon} alt="" width="28" />
          <span>Flatspace</span>
        </h1>
        <nav aria-label={t('ui:views')}>
          {MODES.map((id) => (
            <Button
              key={id}
              active={id === mode}
              onClick={() => editorStore.setState({ mode: id })}
            >
              {t(`ui:modes.${id}`)}
            </Button>
          ))}
        </nav>
        <Actions />
      </header>
      {mode === 'plan' && <Tools />}
      <Panels />
      <Notice />
    </div>
  )
}
