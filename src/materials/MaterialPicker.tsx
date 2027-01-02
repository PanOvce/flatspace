import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditor, useLevel, useProject, useRegistry } from '@/core'
import { Button, Icon } from '@/ui/controls'
import { CATEGORIES } from './library'
import { pictureOf, pictureOfPhoto } from './pictures'
import { partOf, suitableFor } from './suitable'

type Look = { id: string; name: string; color: string; glossiness: number; assetId?: string }

function Picture({ id, color, glossiness, assetId }: Look) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    let wanted = true
    const picture = assetId ? pictureOfPhoto(assetId) : pictureOf(id, color)
    picture?.then(
      (found) => wanted && setSrc(found),
      // The plain colour stays.
      () => {},
    )
    return () => {
      wanted = false
    }
  }, [id, color, assetId])
  return (
    <span className="relative block aspect-square w-full overflow-hidden rounded-md border border-line">
      <span className="block size-full" style={{ backgroundColor: color }}>
        {src && <img src={src} alt="" draggable={false} className="size-full" />}
      </span>
      {/* A reflection tells steel from grey paint. */}
      <span
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, transparent 25%, rgb(255 255 255 / ${glossiness * 0.5}) 45%, transparent 60%)`,
        }}
      />
    </span>
  )
}

type Props = {
  /** Empty: the part's own look. */
  value: string
  color: string | undefined
  onChange(id: string): void
}

/** Pictures of the materials. Those that suit what is selected come first. */
export function MaterialPicker({ value, color, onChange }: Props) {
  const { t } = useTranslation()
  // For several things, such as a whole kitchen, no single look is the original one.
  const target = useEditor(({ selection }) => (selection.length === 1 ? selection[0] : undefined))
  const level = useLevel()
  const custom = useProject((project) => project.customMaterials)
  const all = useRegistry('materials')
  const [more, setMore] = useState(false)
  const suitable = suitableFor(target, level)
  const rank = (category: string) => suitable.indexOf(category)
  const first = all
    .filter(({ category }) => rank(category) >= 0)
    .toSorted((a, b) => rank(a.category) - rank(b.category))
  const rest = all
    .filter((material) => !first.includes(material))
    .toSorted((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category))
  // What is chosen can always be seen.
  const shown = [...first, ...rest.filter(({ id }) => more || id === value)]
  const part = partOf(target, level)
  const original = part?.color ?? (value ? undefined : color)
  const looks: Look[] = [
    ...(target?.kind === 'item' || target?.kind === 'opening'
      ? [{ id: '', name: t('materials:tint'), color: original ?? 'transparent', glossiness: 0 }]
      : []),
    ...custom.map(({ id, name, color, glossiness, assetId }) => ({
      id,
      name,
      color,
      glossiness,
      assetId,
    })),
    ...shown.map(({ id, label, color, glossiness }) => ({
      id,
      name: t(label),
      color,
      glossiness,
    })),
  ]
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1">{t('materials:finish')}</legend>
      <div className="grid grid-cols-4 gap-1">
        {looks.map((look) => (
          <button
            key={look.id}
            type="button"
            title={look.name}
            aria-pressed={look.id === value}
            onClick={() => onChange(look.id)}
            className="flex min-w-0 flex-col gap-1 rounded-lg p-1 text-center text-[11px] leading-tight hover:bg-fill focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-soft aria-pressed:text-accent-strong"
          >
            <Picture {...look} />
            <span className="-mx-1.5 line-clamp-2 break-words tracking-tight">{look.name}</span>
          </button>
        ))}
      </div>
      <Button className="mt-2 w-full" aria-expanded={more} onClick={() => setMore(!more)}>
        <Icon name={more ? 'up' : 'more'} />
        {t(more ? 'materials:fewer' : 'materials:more')}
      </Button>
    </fieldset>
  )
}
