import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import { useTranslation } from 'react-i18next'
import type { MaterialsService, MaterialUse } from '@/contracts'
import { PAINT, projectStore, registries, useProject } from '@/core'
import { CATEGORIES } from './library'
import { upload } from './photo'

let recent: string[] = []
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function remember(color: string) {
  recent = [color, ...recent.filter((c) => c !== color)].slice(0, 8)
  for (const listener of listeners) listener()
}
const dropper = (
  globalThis as typeof globalThis & {
    EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> }
  }
).EyeDropper

export const FinishEditor: MaterialsService['FinishEditor'] = ({ value, onChange }) => {
  const { t } = useTranslation()
  const custom = useProject((p) => p.customMaterials)
  const palette = useProject((p) => p.palette)
  const projectId = useProject((p) => p.id)
  const colors = useSyncExternalStore(
    subscribe,
    () => recent,
    () => recent,
  )
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const use = value?.kind === 'replace' ? value.use : { materialId: PAINT }
  const source =
    custom.find((m) => m.id === use.materialId) ?? registries.materials.get(use.materialId)
  const tint = value?.kind === 'tint'
  const color = tint ? value.color : (use.tint ?? source?.color ?? '#ffffff')
  const replace = (next: MaterialUse) => onChange({ kind: 'replace', use: next })
  const change = (next: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(next) || next.toLowerCase() === color.toLowerCase()) return
    if (tint) onChange({ kind: 'tint', color: next })
    else replace({ ...use, tint: next })
  }
  const last = useRef(color)
  useEffect(() => {
    if (last.current === color) return
    const timer = setTimeout(() => {
      last.current = color
      remember(color)
    }, 400)
    return () => clearTimeout(timer)
  }, [color])
  async function add(file: File) {
    setBusy(true)
    setError(false)
    try {
      const material = await upload(file)
      if (!mounted.current || projectStore.getState().project.id !== projectId) return
      projectStore.edit('materials:upload', (_, project) => {
        project.customMaterials.push(material)
      })
      replace({ materialId: material.id })
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  const field = (label: string, n: number, update: (next: number) => void, min?: number) => (
    <label className="flex items-center justify-between gap-1">
      {t(`materials:${label}`)}
      <input
        className="w-20 rounded bg-black/5 p-1"
        type="number"
        step="any"
        min={min}
        value={n}
        onChange={(event) => {
          const next = event.currentTarget.valueAsNumber
          if (Number.isFinite(next) && next >= (min ?? -Infinity)) update(next)
        }}
      />
    </label>
  )
  const swatches = (label: string, list: string[]) =>
    list.length > 0 && (
      <fieldset className="flex flex-wrap gap-1">
        <legend>{t(`materials:${label}`)}</legend>
        {list.map((c) => (
          <button
            type="button"
            className="size-6 rounded-full border border-black/20"
            key={c}
            aria-label={c}
            title={c}
            style={{ backgroundColor: c }}
            onClick={() => change(c)}
          />
        ))}
      </fieldset>
    )
  return (
    <div className="flex min-w-0 flex-col gap-3 text-sm">
      <select
        aria-label={t('materials:finish')}
        className="w-full rounded-lg bg-black/5 p-2"
        value={tint ? '' : use.materialId}
        onChange={(e) =>
          e.target.value
            ? replace({ materialId: e.target.value })
            : onChange({ kind: 'tint', color })
        }
      >
        <option value="">{t('materials:tint')}</option>
        {CATEGORIES.map((category) => (
          <optgroup key={category} label={t(`materials:categories.${category}`)}>
            {registries.materials
              .list()
              .filter((m) => m.category === category)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {t(m.label)}
                </option>
              ))}
          </optgroup>
        ))}
        {custom.length > 0 && (
          <optgroup label={t('materials:custom')}>
            {custom.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <HexColorPicker color={color} onChange={change} style={{ width: '100%', height: 150 }} />
      <div className="flex gap-2">
        <HexColorInput
          color={color}
          onChange={change}
          prefixed
          aria-label={t('materials:hex')}
          className="min-w-0 flex-1 rounded-lg bg-black/5 px-3 py-2 font-mono uppercase"
        />
        {dropper && (
          <button
            type="button"
            onClick={async () => {
              try {
                const result = await new dropper().open()
                if (mounted.current) change(result.sRGBHex)
              } catch {
                /* Cancelled */
              }
            }}
          >
            {t('materials:sample')}
          </button>
        )}
      </div>
      {swatches('recent', colors)}
      {swatches('palette', palette)}
      <button
        type="button"
        className="rounded-lg border p-1"
        onClick={() =>
          projectStore.edit('materials:palette', (_, project) => {
            const index = project.palette.indexOf(color)
            if (index < 0) project.palette.push(color)
            else project.palette.splice(index, 1)
          })
        }
      >
        {t(palette.includes(color) ? 'materials:remove' : 'materials:save')}
      </button>
      {!tint && (
        <details>
          <summary className="cursor-pointer">{t('materials:settings')}</summary>
          <div className="mt-2 grid gap-2">
            <label>
              {t('materials:gloss')}
              <input
                className="w-full"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={use.glossiness ?? source?.glossiness ?? 0.1}
                onChange={(e) => replace({ ...use, glossiness: e.target.valueAsNumber })}
              />
            </label>
            {field(
              'size',
              use.tileSize ?? source?.tileSize ?? 1000,
              (tileSize) => replace({ ...use, tileSize }),
              1,
            )}
            {field('rotation', use.rotation ?? 0, (rotation) => replace({ ...use, rotation }))}
            {field('x', use.offset?.x ?? 0, (x) =>
              replace({ ...use, offset: { x, y: use.offset?.y ?? 0 } }),
            )}
            {field('y', use.offset?.y ?? 0, (y) =>
              replace({ ...use, offset: { x: use.offset?.x ?? 0, y } }),
            )}
            <button type="button" onClick={() => replace({ materialId: use.materialId })}>
              {t('materials:reset')}
            </button>
          </div>
        </details>
      )}
      <label>
        {t('materials:upload')}
        <input
          className="block w-full text-xs"
          disabled={busy}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void add(file)
          }}
        />
      </label>
      {error && <p role="alert">{t('materials:error')}</p>}
    </div>
  )
}
