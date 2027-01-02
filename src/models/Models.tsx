import { liveQuery } from 'dexie'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ModelInfo, Mount } from '@/contracts'
import { activeLevel, newId, projectStore, select, service } from '@/core'
import type { Draft } from './glb'
import { models, preview, warnings } from './service'

const Preview = lazy(() => import('./Preview'))
const button = 'rounded-lg bg-stone-100 px-3 py-2 hover:bg-stone-200 cursor-pointer'
const primary = 'rounded-lg bg-teal-800 text-white px-3 py-2 cursor-pointer disabled:opacity-50'
function place(model: ModelInfo, label: string) {
  const { project } = projectStore.getState()
  const level = activeLevel(project)
  const { mount, size, name, assetId } = model
  const rooms = Object.values(service('geometry').roomShapes(level))
  const points = rooms.map((room) => room.centre)
  if (mount === 'surface')
    points.unshift(
      ...Object.values(level.items).map(({ position }) => ({ x: position.x, y: position.z })),
    )
  if (mount === 'wall')
    for (const wall of Object.values(level.walls)) {
      const a = level.nodes[wall.from],
        b = level.nodes[wall.to]
      if (a && b) points.unshift({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    }
  if (!points.length) points.push({ x: 0, y: 0 })
  for (const { x, y } of points) {
    const { valid, position, rotationY, attachedTo } = service('placement').place({
      level,
      defaults: project.defaults,
      mount,
      size,
      point: { x, y: 0, z: y },
      rotationY: 0,
    })
    if (!valid) continue
    const id = newId()
    projectStore.edit(label, (draft) => {
      draft.items[id] = {
        source: { kind: 'model', assetId, mount },
        name,
        size,
        position,
        rotationY,
        parts: {},
        ...(attachedTo && { attachedTo }),
      }
    })
    select({ kind: 'item', id })
    return true
  }
  return false
}

type Result = Awaited<ReturnType<typeof preview>>
function Review({ file, count, done }: { file: File; count: number; done: () => void }) {
  const { t } = useTranslation('models')
  const dialog = useRef<HTMLDialogElement>(null)
  const [result, setResult] = useState<Result>()
  const [draft, setDraft] = useState<Draft>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    dialog.current?.showModal()
    let live = true
    preview(file)
      .then((value) => {
        if (live) {
          setResult(value)
          setDraft(value.info)
        }
      })
      .catch((reason) => {
        if (live)
          setError(
            reason.message === t('external') || reason.message === t('large')
              ? reason.message
              : t('invalid'),
          )
      })
    return () => {
      live = false
    }
  }, [file, t])
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) done()
      }}
      className="m-auto w-96 max-w-[95vw] rounded-2xl p-5 shadow-xl backdrop:bg-black/40"
    >
      <div className="grid gap-3">
        <strong className="break-all">
          {file.name} · {t('remaining', { count })}
        </strong>
        {!result && !error && t('loading')}
        {result && draft && (
          <>
            <Suspense fallback={t('loading')}>
              <Preview root={result.root} turn={draft.frontRotation} />
            </Suspense>
            <button
              type="button"
              className={button}
              onClick={() =>
                setDraft({
                  ...draft,
                  frontRotation: (draft.frontRotation + 90) % 360,
                  size: { x: draft.size.z, y: draft.size.y, z: draft.size.x },
                })
              }
            >
              {t('rotate')} ({draft.frontRotation}°)
            </button>
            <p>{t('dimension')}</p>
            <div className="flex gap-2">
              {(['x', 'y', 'z'] as const).map((axis) => (
                <label key={axis} className="min-w-0">
                  {t(axis)}
                  <input
                    key={draft.size[axis]}
                    className="w-full rounded border p-1"
                    type="number"
                    min="0.01"
                    step="any"
                    defaultValue={draft.size[axis]}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                    onBlur={(e) => {
                      const ratio = e.target.valueAsNumber / draft.size[axis]
                      if (!Number.isFinite(ratio) || ratio <= 0) {
                        e.target.value = String(draft.size[axis])
                        return
                      }
                      const size = { ...draft.size }
                      for (const a of ['x', 'y', 'z'] as const)
                        size[a] = Math.max(0.01, Math.round(size[a] * ratio * 100) / 100)
                      setDraft({ ...draft, size })
                    }}
                  />
                </label>
              ))}
            </div>
            {result.resized.size > 0 && <p>{t('resized')}</p>}
            {warnings(draft).map((message) => (
              <p key={message} className="text-amber-800">
                {message}
              </p>
            ))}
            {(['name', 'category'] as const).map((key) => (
              <label key={key}>
                {t(key)}
                <input
                  className="w-full rounded border p-1"
                  value={draft[key]}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                />
              </label>
            ))}
            <label>
              {t('mount')}{' '}
              <select
                className="rounded border p-1"
                value={draft.mount}
                onChange={(e) => setDraft({ ...draft, mount: e.target.value as Mount })}
              >
                {['floor', 'wall', 'ceiling', 'surface'].map((m) => (
                  <option key={m} value={m}>
                    {t(m)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className={button} type="button" disabled={busy} onClick={done}>
            {t('skip')}
          </button>
          {draft && (
            <button
              type="button"
              disabled={busy || !draft.name.trim()}
              className={primary}
              onClick={async () => {
                setBusy(true)
                try {
                  await models.add(file, draft)
                  done()
                } catch {
                  setError(t('saveError'))
                  setBusy(false)
                }
              }}
            >
              {t('save')}
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}

export function Models() {
  const { t } = useTranslation('models')
  const [queue, setQueue] = useState<File[]>([])
  const [items, setItems] = useState<ModelInfo[]>([])
  const [message, setMessage] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const [index, setIndex] = useState(0)
  useEffect(() => {
    function drag(e: DragEvent) {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    function drop(e: DragEvent) {
      const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => /\.glb$/i.test(f.name))
      if (files.length) {
        e.preventDefault()
        setQueue((old) => old.concat(files))
      }
    }
    window.addEventListener('dragover', drag)
    window.addEventListener('drop', drop, true)
    return () => {
      window.removeEventListener('dragover', drag)
      window.removeEventListener('drop', drop, true)
    }
  }, [])
  useEffect(() => {
    const sub = liveQuery(models.list).subscribe({
      next: setItems,
      error: () => setMessage(t('saveError')),
    })
    return () => sub.unsubscribe()
  }, [t])
  return (
    <div className="grid gap-2">
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept=".glb"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          setQueue((old) => old.concat(files))
          e.target.value = ''
        }}
      />
      <button className={primary} type="button" onClick={() => input.current?.click()}>
        {t('import')}
      </button>
      {queue[0] && (
        <Review
          key={index}
          file={queue[0]}
          count={queue.length}
          done={() => {
            setQueue((old) => old.slice(1))
            setIndex((n) => n + 1)
          }}
        />
      )}
      {items.map((item) => (
        <div key={item.assetId} className="flex items-center gap-1">
          <button
            type="button"
            className={`${button} min-w-0 flex-1 break-words text-left`}
            draggable
            data-placement-model={JSON.stringify(item)}
            onClick={() => setMessage(place(item, t('place')) ? '' : t('space'))}
          >
            + {item.name}
            <small className="block">
              {item.category} · {t(item.mount)}
            </small>
          </button>
          <button
            type="button"
            className={button}
            aria-label={t('remove', { name: item.name })}
            onClick={() =>
              models
                .remove(item.assetId)

                .catch(() => setMessage(t('saveError')))
            }
          >
            ×
          </button>
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
