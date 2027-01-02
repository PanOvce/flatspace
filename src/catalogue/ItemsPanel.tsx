import { useTranslation } from 'react-i18next'
import type { ItemType } from '@/contracts'
import { useRegistry } from '@/core'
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
      className="flex min-w-0 flex-col items-center gap-1 rounded-lg bg-black/5 p-1 text-center text-xs outline-offset-1 hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-[#dc5327]"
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

/** Every registered item type by category. A click puts one into the flat. */
export function ItemsPanel() {
  const { t } = useTranslation()
  const types = useRegistry('itemTypes')
  const categories = [...new Set(types.map(({ category }) => category))]
  return (
    <div className="-mr-2 flex max-h-[38dvh] flex-col gap-3 overflow-y-auto pr-2">
      {categories.map((category) => (
        <section key={category}>
          <h3 className="mb-1 text-black/60 text-xs">
            {t(`catalogue:categories.${category}`, { defaultValue: category })}
          </h3>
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
