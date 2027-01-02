import { Popover } from 'radix-ui'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useProject } from '@/core'
import { Button, Icon } from './controls'
import { Section, usePanels } from './panels'

/** The name of the open project. Opens the list of all projects. */
export function ProjectMenu() {
  const { t } = useTranslation()
  const name = useProject((project) => project.name) || t('ui:unnamed')
  const panels = usePanels('project')
  const content = useRef<HTMLDivElement>(null)
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button className="fs-project" aria-label={t('ui:projects', { name })}>
          <span className="truncate">{name}</span>
          <Icon name="open" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={content}
          align="start"
          sideOffset={10}
          collisionPadding={10}
          aria-label={t('ui:projects', { name })}
          // Not the search field, which would open the keyboard of a phone.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            content.current?.focus()
          }}
          // In a field it only ends the typing.
          onEscapeKeyDown={(event) =>
            event.target instanceof HTMLInputElement && event.preventDefault()
          }
          className="z-20 max-h-(--radix-popover-content-available-height) w-[min(20rem,calc(100vw-20px))] overflow-y-auto rounded-2xl border border-line bg-panel text-ink text-sm shadow-black/10 shadow-lg outline-none"
        >
          {panels.map((panel) => (
            <Section key={panel.id} panel={panel} />
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
