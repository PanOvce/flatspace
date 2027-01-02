import { Tabs } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { create } from 'zustand'
import { SHELVES, type Shelf } from '@/contracts'
import { activeLevel, editorStore, projectStore, SELECT_TOOL, useEditor, useRegistry } from '@/core'
import { Button, Icon, useTouch } from './controls'
import { isIcon } from './controls/Icon'
import { Section, useNarrow, usePanels } from './panels'

/** The drawing tools: in the Build tab, or on narrow screens as a strip below the top bar. */
export function Tools({ strip }: { strip?: boolean }) {
  const { t } = useTranslation()
  const touch = useTouch()
  const tools = useRegistry('tools')
  const active = useEditor(({ mode, toolId }) => (mode === 'plan' ? toolId : undefined))
  const list = useRef<HTMLElement>(null)
  useEffect(() => {
    if (strip && active)
      list.current
        ?.querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [strip, active])
  return (
    <nav ref={list} className={strip ? 'fs-strip' : 'fs-tools'} aria-label={t('ui:tools')}>
      {tools.map(({ id, label, shortcut, icon }) => (
        <Button
          key={id}
          aria-label={t(label)}
          title={t(label)}
          aria-pressed={id === active}
          // Drawing happens in the plan, also when the tool is chosen in 3D.
          onClick={() => editorStore.setState({ toolId: id, mode: 'plan' })}
        >
          {!strip && isIcon(icon) && <Icon name={icon} />}
          {t(label)}
          {!strip && !touch && shortcut && <kbd>{shortcut.toUpperCase()}</kbd>}
        </Button>
      ))}
    </nav>
  )
}

function Furnish() {
  const { t } = useTranslation()
  const panels = usePanels('furnish')
  const [chosen, choose] = useState<Shelf>('furniture')
  const on = (shelf: Shelf) => panels.filter((panel) => (panel.shelf ?? 'furniture') === shelf)
  return (
    <>
      <nav className="fs-shelves" aria-label={t('ui:shelf')}>
        {SHELVES.filter((shelf) => on(shelf).length).map((shelf) => (
          <Button key={shelf} active={shelf === chosen} onClick={() => choose(shelf)}>
            {t(`ui:shelves.${shelf}`)}
          </Button>
        ))}
      </nav>
      {SHELVES.flatMap((shelf) =>
        on(shelf).map((panel) => (
          <Section
            key={panel.id}
            panel={panel}
            hidden={shelf !== chosen}
            untitled={on(shelf).length === 1}
          />
        )),
      )}
    </>
  )
}

const TABS = [
  ['build', 'wall'],
  ['furnish', 'sofa'],
] as const
type Tab = (typeof TABS)[number][0]

const useTab = create<{ tab?: Tab }>(() => ({}))
export const showTab = (tab: Tab) => useTab.setState({ tab })

type Props = { hidden: boolean; open: boolean; onOpenChange: (open: boolean) => void }

/** What can be added to the flat. */
export function Library({ hidden, open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const narrow = useNarrow()
  const plan = useEditor(({ mode }) => mode === 'plan')
  const drawing = useEditor(({ toolId }) => toolId !== SELECT_TOOL)
  const build = usePanels('build')
  // Someone whose walls stand already has come to furnish.
  const [first] = useState<Tab>(() =>
    Object.keys(activeLevel(projectStore.getState().project).walls).length ? 'furnish' : 'build',
  )
  const tab = useTab((state) => state.tab) ?? first
  // A tool can also be chosen with a key.
  useEffect(() => {
    if (drawing) showTab('build')
  }, [drawing])
  function show(next: Tab) {
    showTab(next)
    if (next === 'furnish') editorStore.setState({ toolId: SELECT_TOOL })
  }
  return (
    <aside hidden={hidden} aria-label={t('ui:library')} className="fs-library" data-open={open}>
      <Tabs.Root
        value={tab}
        onValueChange={(next) => show(next as Tab)}
        className="fs-library-body"
      >
        <div className="fs-library-head">
          <Tabs.List className="fs-tabs" aria-label={t('ui:library')}>
            {TABS.map(([id, icon]) => (
              <Tabs.Trigger
                key={id}
                value={id}
                aria-label={t(`ui:tabs.${id}`)}
                title={t(`ui:tabs.${id}`)}
                onClick={() => onOpenChange(true)}
              >
                <Icon name={icon} />
                <span>{t(`ui:tabs.${id}`)}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          {open && (
            <Button
              className="px-2!"
              aria-label={t('ui:hide')}
              title={t('ui:hide')}
              onClick={() => onOpenChange(false)}
            >
              <Icon name={narrow ? 'close' : 'previous'} />
            </Button>
          )}
        </div>
        <div className="fs-scroll" hidden={!open}>
          <Tabs.Content value="build" forceMount className="data-[state=inactive]:hidden">
            {!(narrow && plan) && <Tools />}
            {build.map((panel) => (
              <Section key={panel.id} panel={panel} />
            ))}
          </Tabs.Content>
          <Tabs.Content value="furnish" forceMount className="data-[state=inactive]:hidden">
            <Furnish />
          </Tabs.Content>
        </div>
      </Tabs.Root>
    </aside>
  )
}
