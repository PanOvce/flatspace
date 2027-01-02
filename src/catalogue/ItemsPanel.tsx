import { useTranslation } from 'react-i18next'
import type { ItemType, Shelf } from '@/contracts'
import { useRegistry } from '@/core'
import { useTouch } from '@/ui/controls'
import { addItem } from './add-item'
import { thumbnailOf } from './starter-set'

function Tile({ type }: { type: ItemType }) {
  const { t } = useTranslation()
  const name = t(type.label)
  const picture = thumbnailOf(type.id)
  return (
    <button
      type="button"
      draggable
      data-placement-type={type.id}
      aria-label={t('catalogue:addItem', { item: name })}
      onClick={() => addItem(type.id)}
      className="flex min-w-0 flex-col items-center gap-1 rounded-lg bg-fill p-1 text-center text-xs outline-offset-1 hover:bg-fill-strong focus-visible:outline-2 focus-visible:outline-accent"
    >
      {picture && (
        <img
          draggable={false}
          src={picture}
          alt=""
          loading="lazy"
          className="aspect-square w-full"
        />
      )}
      <span className="w-full first-letter:uppercase">{name}</span>
    </button>
  )
}

/** Categories that are not listed are furniture. */
const SHELF_OF: Record<string, Shelf> = {
  kitchen: 'kitchen',
  lamps: 'lamps',
  plants: 'decor',
  prints: 'decor',
  storage: 'decor',
  pantry: 'decor',
}

/** The registered item types of one shelf, by category. A click puts one into the flat. */
export const itemsPanelOf = (shelf: Shelf) => () => <ItemsPanel shelf={shelf} />

function ItemsPanel({ shelf }: { shelf: Shelf }) {
  const { t } = useTranslation()
  const touch = useTouch()
  const types = useRegistry('itemTypes').filter(
    ({ category }) => (SHELF_OF[category] ?? 'furniture') === shelf,
  )
  const categories = [...new Set(types.map(({ category }) => category))]
  return (
    <div className="flex flex-col gap-3">
      <p className="text-dim text-xs">{t(touch ? 'catalogue:touchHint' : 'catalogue:hint')}</p>
      {categories.map((category) => (
        <section key={category}>
          {categories.length > 1 && (
            <h4 className="mb-1 text-dim text-xs">
              {t(`catalogue:categories.${category}`, { defaultValue: category })}
            </h4>
          )}
          <div className="grid grid-cols-3 gap-1.5">
            {types
              .filter((type) => type.category === category)
              .map((type) => (
                <Tile key={type.id} type={type} />
              ))}
          </div>
        </section>
      ))}
    </div>
  )
}
