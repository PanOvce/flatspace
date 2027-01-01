/** STAND-IN (package L): floating toolbars around the view. */
import { type ReactNode, Suspense, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { Mode } from '@/contracts'
import { editorStore, useEditor, useHistory, useRegistry } from '@/core'
import icon from '../../assets/icon.svg'
import { Button } from './controls'
import { handleShortcut, isEnabled } from './shortcuts'

const MODES: Mode[] = ['plan', 'walk', 'fly']
const NOTICE_MS = 6000

const Bar = ({ className, children }: { className: string; children: ReactNode }) => (
  <div
    className={`absolute flex gap-1 rounded-2xl bg-[#fffef9]/95 p-1.5 shadow-lg shadow-black/10 ${className}`}
  >
    {children}
  </div>
)

function Panels() {
  const { t } = useTranslation()
  const panels = useRegistry('panels')
  const editor = useEditor((state) => state)
  const project = useHistory((state) => state.project)
  return (
    <aside className="absolute top-20 right-4 flex max-h-[calc(100dvh-6rem)] w-64 flex-col gap-3 overflow-y-auto">
      {panels
        .filter((panel) => panel.visible?.(editor, project) ?? true)
        .map(({ id, label, Panel }) => (
          <section
            key={id}
            aria-label={t(label)}
            className="rounded-2xl bg-[#fffef9]/95 p-4 shadow-lg shadow-black/10"
          >
            <h2 className="mb-3 font-semibold text-base">{t(label)}</h2>
            <Panel />
          </section>
        ))}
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
    <Bar className="top-4 right-4 items-center">
      <span role="status" className="px-2 text-black/60 text-sm">
        {status !== 'idle' && t(`ui:status.${status}`)}
      </span>
      {actions
        .filter((action) => action.bar === 'top')
        .map((action) => (
          <Button key={action.id} onClick={() => action.run()} disabled={!isEnabled(action)}>
            {t(action.label)}
          </Button>
        ))}
    </Bar>
  )
}

function Tools() {
  const { t } = useTranslation()
  const tools = useRegistry('tools')
  const toolId = useEditor((state) => state.toolId)
  return (
    <Bar className="top-20 left-4 flex-col">
      {tools.map(({ id, label }) => (
        <Button
          key={id}
          active={id === toolId}
          onClick={() => editorStore.setState({ toolId: id })}
        >
          {t(label)}
        </Button>
      ))}
    </Bar>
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
      className="-translate-x-1/2 absolute top-20 left-1/2 rounded-xl bg-[#202520] px-4 py-3 text-white"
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
  return (
    <div className="relative h-dvh overflow-hidden text-[#242b28] text-sm">
      <main className="absolute inset-0">
        <Suspense fallback={<p className="grid h-full place-items-center">{t('ui:loading')}</p>}>
          {view && <view.View key={view.id} />}
        </Suspense>
      </main>
      <Bar className="top-4 left-4 items-center px-3 font-semibold text-lg">
        <img src={icon} alt="" className="size-7" />
        <h1>Flatspace</h1>
      </Bar>
      <Bar className="-translate-x-1/2 top-4 left-1/2">
        {MODES.map((id) => (
          <Button key={id} active={id === mode} onClick={() => editorStore.setState({ mode: id })}>
            {t(`ui:modes.${id}`)}
          </Button>
        ))}
      </Bar>
      <Actions />
      {mode === 'plan' && <Tools />}
      <Panels />
      <Notice />
      <p className="-translate-x-1/2 pointer-events-none absolute bottom-4 left-1/2 whitespace-nowrap rounded-xl bg-[#202520]/85 px-4 py-2 text-white text-xs">
        {t(`ui:hints.${mode}`)}
      </p>
    </div>
  )
}
