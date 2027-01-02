import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Material, Mesh } from 'three'
import type { PartFinish, Selection } from '@/contracts'
import { projectStore, registries, select, service, useEditor, useLevel, useProject } from '@/core'
import { Button } from '@/ui/controls'
import { Surfaces } from './Surfaces'

type PartTarget = Extract<Selection, { kind: 'item' | 'opening' }>

// Transferred models may no longer be in the local library.
function useNames(assetId: string | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; names: string[] }>()
  useEffect(() => {
    if (!assetId) return
    let current = true
    service('models')
      .load(assetId)
      .then((root) => {
        if (!current) return
        const names = new Set<string>()
        root.traverse((node) => {
          if (node instanceof Mesh) {
            const materials: Material[] = Array.isArray(node.material)
              ? node.material
              : [node.material]
            for (const material of materials) if (material.name) names.add(material.name)
          }
        })
        setLoaded({ id: assetId, names: [...names] })
      })
      .catch(() => {
        if (current) setLoaded({ id: assetId, names: [] })
      })
    return () => {
      current = false
    }
  }, [assetId])
  return loaded?.id === assetId ? loaded?.names : undefined
}

function Parts({ target }: { target: PartTarget }) {
  const { t } = useTranslation()
  const level = useLevel()
  const { kind, id } = target
  const item = kind === 'item' ? level.items[id] : undefined
  const opening = kind === 'opening' ? level.openings[id] : undefined
  const source = item?.source
  const asset = source?.kind === 'model' ? source.assetId : undefined
  const names = useNames(asset)
  const type = source?.kind === 'catalogue' ? registries.itemTypes.get(source.typeId) : undefined
  const options = opening
    ? (opening.kind === 'door' ? ['frame', 'leaf'] : ['frame']).map((id) => ({
        id,
        label: t(`restyling:${id}`),
      }))
    : type
      ? type.parts.map((p) => ({ id: p.id, label: t(p.label) }))
      : [
          ...new Set([
            ...(names ?? []),
            ...Object.keys(item?.parts ?? {}),
            ...(target.part ? [target.part] : []),
          ]),
        ].map((id) => ({ id, label: id }))
  const part = options.find((p) => p.id === target.part)?.id ?? options[0]?.id
  if (!part) return <p>{t(asset && !names ? 'restyling:loading' : 'restyling:missing')}</p>
  const key = JSON.stringify([kind, id, part])
  function update(finish?: PartFinish) {
    if (!part) return
    projectStore.edit(
      finish ? 'restyling:change' : 'restyling:reset',
      (draft) => {
        const obj = kind === 'item' ? draft.items[id] : draft.openings[id]
        if (!obj) return
        const next =
          finish ?? (type ? service('catalogue').createItem(type.id).parts[part] : undefined)
        if (next) obj.parts[part] = next
        else delete obj.parts[part]
      },
      finish ? { mergeKey: key } : {},
    )
  }
  const { FinishEditor } = service('materials')
  return (
    <>
      <select
        className="w-full rounded-lg bg-black/5 p-2"
        aria-label={t('restyling:part')}
        value={part}
        onChange={(e) => select({ ...target, part: e.target.value })}
      >
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
      {names?.length === 1 && <p>{t('restyling:single')}</p>}
      <FinishEditor key={key} value={(item ?? opening)?.parts[part]} onChange={update} />
      <Button onClick={() => update()}>{t('restyling:reset')}</Button>
    </>
  )
}

export function Restyling() {
  const target = useEditor((s) => s.selection[0])
  const project = useProject((p) => p.id)
  if (!target) return null
  return (
    <div key={project} className="flex flex-col gap-3 text-sm">
      {target.kind === 'item' || target.kind === 'opening' ? (
        <Parts target={target} />
      ) : (
        <Surfaces target={target} />
      )}
    </div>
  )
}
