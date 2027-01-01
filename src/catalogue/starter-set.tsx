import type { ItemType } from '@/contracts'
import { accessories } from './accessories'
import { furniture } from './furniture'
import { GeneratedModel } from './Generated'
import { Placeholder } from './Placeholder'
import { ReadyMadeModel } from './ReadyMade'
import { readyMade } from './ready-made'
import type { Option, Part, StarterType } from './starter-type'
import { PlaceholderSymbol } from './symbols'

export const placeholder: ItemType & { parts: Part[] } = {
  id: 'catalogue.placeholder',
  label: 'catalogue:types.placeholder',
  category: 'placeholder',
  mount: 'floor',
  size: { x: 1000, y: 750, z: 600 },
  parts: [{ id: 'body', label: 'catalogue:parts.box', color: '#b9c4c9' }],
  solid: true,
  Model: Placeholder,
  Symbol: PlaceholderSymbol,
}

export const starterTypes: StarterType[] = [...furniture, ...readyMade, ...accessories]

const modelOf =
  (type: StarterType): ItemType['Model'] =>
  ({ item }) =>
    'build' in type ? (
      <GeneratedModel type={type} item={item} />
    ) : (
      <ReadyMadeModel type={type} item={item} />
    )

export const itemTypes: ItemType[] = [
  placeholder,
  ...starterTypes.map((type) => ({
    id: type.id,
    label: type.label,
    category: type.category,
    mount: type.mount,
    size: type.size,
    parts: type.parts.map(({ id, label }) => ({ id, label })),
    solid: type.solid ?? true,
    ...(type.light && { light: type.light }),
    ...(type.Symbol && { Symbol: type.Symbol }),
    Model: modelOf(type),
  })),
].map((type, order) => ({ ...type, order }))

const byId = new Map(starterTypes.map((type) => [type.id, type]))

/** What a new item is painted with. Parts that aren't in it start with their own material. */
export const startColors = (typeId: string): Record<string, string> =>
  Object.fromEntries(
    (typeId === placeholder.id ? placeholder.parts : (byId.get(typeId)?.parts ?? [])).flatMap(
      ({ id, color }: Part) => (color ? [[id, color]] : []),
    ),
  )

export const optionsOf = (typeId: string): Option[] => byId.get(typeId)?.options ?? []

/** Relative to the page, because the site can be in a subfolder. */
export const thumbnailOf = (typeId: string): string | undefined =>
  typeId === placeholder.id || byId.has(typeId)
    ? `assets/catalogue/thumbnails/${typeId.replace('catalogue.', '')}.webp`
    : undefined
