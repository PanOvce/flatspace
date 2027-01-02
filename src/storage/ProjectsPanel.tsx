import { AlertDialog, DropdownMenu } from 'radix-ui'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { editorStore, registries, service, useEditor, useProject } from '@/core'
import { Button } from '@/ui/controls'
import { autosaveState, saveNow } from './autosave'
import { isKept, REMIND_AFTER_CHANGES } from './backup'
import { explain, PictureError } from './errors'
import {
  createProject,
  deleteProject,
  downloadProject,
  duplicateProject,
  keepSample,
  openFile,
  renameProject,
  switchTo,
} from './project-actions'
import { onStored, type StoredSummary } from './records'
import { storage } from './service'
import { templates } from './templates'

/** Below this the button would cover the buttons for the plan and 3D. */
const ROOM_FOR_BUTTON = '(min-width: 720px)'

const addPanel = (order: number) =>
  registries.panels.add({
    id: 'storage.projects',
    order,
    label: 'storage:projects',
    Panel: ProjectsPanel,
  })

/** A button in the top bar that opens the list, or on narrow screens the list as the last panel. */
export function addProjects() {
  const wide = globalThis.matchMedia?.(ROOM_FOR_BUTTON)
  let closePanel: (() => void) | undefined
  let removeButton: (() => void) | undefined
  const toggle = () => {
    if (closePanel) {
      closePanel()
      closePanel = undefined
    } else closePanel = addPanel(-10)
  }
  const arrange = () => {
    closePanel?.()
    removeButton?.()
    closePanel = removeButton = undefined
    if (wide && !wide.matches) closePanel = addPanel(100)
    else {
      removeButton = registries.actions.add({
        id: 'storage.projects',
        order: 5,
        label: 'storage:projects',
        bar: 'top',
        run: toggle,
      })
    }
  }
  arrange()
  wide?.addEventListener('change', arrange)
}

const notifyError = (error: unknown) => {
  console.error(error)
  editorStore.setState({ notice: explain(error) })
}

/** The stored projects, kept up to date. */
function useStoredProjects() {
  const [projects, setProjects] = useState<StoredSummary[]>([])
  useEffect(() => {
    let newest = 0
    const refresh = () => {
      newest += 1
      const mine = newest
      storage.listProjects().then((list) => mine === newest && setProjects(list), notifyError)
    }
    refresh()
    const stop = onStored(refresh)
    return () => {
      newest = -1
      stop()
    }
  }, [])
  return projects
}

function Thumbnail({ file }: { file?: Blob }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!file) return
    const created = URL.createObjectURL(file)
    setUrl(created)
    return () => {
      URL.revokeObjectURL(created)
      setUrl(undefined)
    }
  }, [file])
  const look = 'h-12 w-16 shrink-0 rounded-lg bg-black/5'
  return url ? <img src={url} alt="" className={look} /> : <span className={look} />
}

function BackupStatus({ backup }: { backup: StoredSummary['backup'] }) {
  const { t, i18n } = useTranslation('storage')
  const [kept, setKept] = useState(true)
  useEffect(() => void isKept().then(setKept), [])
  const { exportedAt, changes } = backup
  const date =
    exportedAt && new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(exportedAt)
  const status = !date ? 'none' : changes > 0 ? 'outdated' : 'current'
  return (
    <p className="text-black/60 text-xs">
      {t(`backup.${status}`, { date })}
      {changes >= REMIND_AFTER_CHANGES && ` ${t('backup.advice')}`}
      {!kept && status !== 'current' && ` ${t('backup.notKept')}`}
    </p>
  )
}

function DeleteDialog({
  name,
  onClose,
  onDelete,
}: {
  name: string
  onClose: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation('storage')
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
        <AlertDialog.Content className="-translate-x-1/2 -translate-y-1/2 fixed top-1/2 left-1/2 z-50 w-80 rounded-2xl bg-[#fffef9] p-5 text-[#242b28] text-sm shadow-xl">
          <AlertDialog.Title className="font-semibold text-base">
            {t('deleteTitle', { name })}
          </AlertDialog.Title>
          <AlertDialog.Description className="my-3 text-black/70">
            {t('deleteText')}
          </AlertDialog.Description>
          <div className="flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button>{t('cancel')}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <button
                type="button"
                className="rounded-lg bg-[#b93c14] px-3 py-2 font-medium text-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#dc5327]"
                onClick={onDelete}
              >
                {t('delete')}
              </button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

function NameField({
  name,
  label,
  onDone,
}: {
  name: string
  label: string
  onDone: (name?: string) => void
}) {
  const field = useRef<HTMLInputElement>(null)
  const finished = useRef(false)
  useEffect(() => {
    field.current?.select()
  }, [])
  const finish = (value?: string) => {
    if (finished.current) return
    finished.current = true
    onDone(value?.trim() || undefined)
  }
  return (
    <input
      ref={field}
      aria-label={label}
      defaultValue={name}
      maxLength={100}
      className="w-full rounded-lg border border-black/20 bg-white px-2 py-1"
      onBlur={(event) => finish(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish(event.currentTarget.value)
        if (event.key === 'Escape') finish()
      }}
    />
  )
}

type Run = (action: () => unknown) => void

function ProjectRow({ project, open, run }: { project: StoredSummary; open: boolean; run: Run }) {
  const { t, i18n } = useTranslation('storage')
  const [doing, setDoing] = useState<'rename' | 'delete'>()
  const { id, updatedAt, thumbnail } = project
  const name = project.name || t('unnamed')
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(updatedAt)
  const entry = (label: string, action: () => void) => (
    <DropdownMenu.Item
      className="cursor-default rounded-lg px-3 py-2 outline-none data-[highlighted]:bg-black/10"
      onSelect={action}
    >
      {t(label)}
    </DropdownMenu.Item>
  )
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block truncate font-medium">{name}</span>
      <span className="block text-black/60 text-xs">{date}</span>
    </span>
  )
  return (
    <li
      aria-current={open || undefined}
      className={`flex items-center gap-1 rounded-xl p-1 ${open ? 'bg-[#25342f]/10' : ''}`}
    >
      {doing === 'rename' ? (
        <NameField
          name={project.name}
          label={t('name')}
          onDone={(value) => {
            setDoing(undefined)
            if (value && value !== project.name) run(() => renameProject(id, value))
          }}
        />
      ) : open ? (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Thumbnail file={thumbnail} />
          {text}
        </div>
      ) : (
        <button
          type="button"
          title={t('open')}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left hover:bg-black/5"
          onClick={() => run(() => switchTo(id))}
        >
          <Thumbnail file={thumbnail} />
          {text}
        </button>
      )}
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <Button aria-label={t('more', { name })} className="px-2">
            ⋯
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            // The name field or the dialog takes the focus instead of the menu's button.
            onCloseAutoFocus={(event) => doing && event.preventDefault()}
            className="z-30 min-w-36 rounded-xl bg-[#fffef9] p-1 text-[#242b28] text-sm shadow-black/20 shadow-lg"
          >
            {entry('rename', () => setDoing('rename'))}
            {entry('duplicate', () => run(() => duplicateProject(id)))}
            {entry('export', () => run(() => downloadProject(id)))}
            {entry('delete', () => setDoing('delete'))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {doing === 'delete' && (
        <DeleteDialog
          name={name}
          onClose={() => setDoing(undefined)}
          onDelete={() => run(() => deleteProject(id, t('newName')))}
        />
      )}
    </li>
  )
}

const Message = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-start gap-2 rounded-xl bg-[#dc5327]/10 p-3">{children}</div>
)

function ProjectsPanel() {
  const { t } = useTranslation('storage')
  const projects = useStoredProjects()
  const mode = useEditor((s) => s.mode)
  const [query, filter] = useState('')
  const [alphabetical, sort] = useState(false)
  const shown = projects.filter((p) =>
    p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  )
  if (alphabetical) shown.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  async function screenshot() {
    // The button is there before the 3D view has loaded.
    const blob = await service('viewer')
      .capturePng()
      .catch((error) => {
        throw new PictureError(error)
      })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'flatspace.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  }
  const openId = useProject((project) => project.id)
  const { running, problem } = useStore(autosaveState)
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const open = projects.find(({ id }) => id === openId)

  const run: Run = async (action) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3" aria-busy={busy}>
      {problem && (
        <Message>
          <p>{t(`problem.${problem}`)}</p>
          <div className="flex gap-2">
            <Button onClick={() => run(saveNow)}>{t('retry')}</Button>
            <Button onClick={() => run(() => downloadProject(openId))}>{t('export')}</Button>
          </div>
        </Message>
      )}
      {!running && (
        <Message>
          <p>{t('sample')}</p>
          <Button onClick={() => run(keepSample)}>{t('keepSample')}</Button>
        </Message>
      )}
      {running && !open && !problem && <p className="text-black/60">{t('notStored')}</p>}
      {(projects.length > 1 || query) && (
        <div className="flex gap-2">
          <input
            type="search"
            className="min-w-0 flex-1 rounded-lg bg-black/5 p-2"
            placeholder={t('search')}
            aria-label={t('search')}
            value={query}
            onChange={(e) => filter(e.target.value)}
          />
          <Button active={alphabetical} onClick={() => sort(!alphabetical)}>
            {t('sort')}
          </Button>
        </div>
      )}
      {!shown.length && query && <p>{t('noneFound')}</p>}
      <ul className="-mx-1 flex max-h-72 flex-col gap-1 overflow-y-auto">
        {shown.map((project) => (
          <ProjectRow key={project.id} project={project} open={project.id === openId} run={run} />
        ))}
      </ul>
      {open && <BackupStatus backup={open.backup} />}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => run(() => createProject(t('newName')))}>
          {t('new')}
        </Button>
        <Button disabled={busy} onClick={() => picker.current?.click()}>
          {t('import')}
        </Button>
        {open && (
          <Button disabled={busy} onClick={() => run(() => downloadProject(openId))}>
            {t('export')}
          </Button>
        )}
      </div>
      <details>
        <summary className="cursor-pointer font-medium">{t('template')}</summary>
        <div className="mt-2 grid gap-2">
          {templates.map((key) => (
            <Button key={key} disabled={busy} onClick={() => run(() => createProject(t(key), key))}>
              {t(key)}
            </Button>
          ))}
        </div>
      </details>
      {mode !== 'plan' && (
        <Button disabled={busy} onClick={() => run(screenshot)}>
          {t('png')}
        </Button>
      )}
      <input
        ref={picker}
        type="file"
        accept=".flatspace"
        aria-label={t('file.label')}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // So that the same file can be chosen again.
          event.target.value = ''
          if (file) run(() => openFile(file))
        }}
      />
    </div>
  )
}
