/** What the parts of our own furniture are made of when nobody has chosen anything else. */
import type { MaterialUse, PartFinish } from '@/contracts'
import { PAINT, paint } from '@/core'
import type { Finish, Part } from './starter-type'

const of = (name: string): Finish => ({ materialId: `materials.${name}` })
export const WOOD = of('oak')
export const PINE = of('pine')
export const DARK_WOOD = of('ash')
export const LINEN = of('linen')
export const TWEED = of('tweed')
export const CARPET = of('loopCarpet')
export const METAL = of('blackMetal')
export const STAINLESS = of('steel')
/** Fine grains, so that it doesn't show where one piece of worktop ends. */
export const QUARTZ: Finish = { ...of('granite'), tileSize: 200 }
/** Doors and drawers have a slight shine, unlike walls. */
export const LACQUER: Finish = { materialId: PAINT, glossiness: 0.4 }
export const CERAMIC: Finish = { materialId: PAINT, glossiness: 0.35 }

/** Shinier than pots: toilets, basins and baths. */
export const GLAZED: Finish = { materialId: PAINT, glossiness: 0.8 }
/** Our steel reflects too little to look like a tap. */
export const CHROMED: Finish = { materialId: PAINT, glossiness: 0.9 }
export const GLASS = of('clearGlass')

export const startUse = ({ color = '#cccccc', finish }: Part): MaterialUse => ({
  ...paint(color),
  ...finish,
})

/**
 * Projects from before the furniture had materials say "paint" in our starting colour. That was
 * nobody's choice, so it gets the material too. The colour is the same either way.
 */
export function currentFinish(
  finish: PartFinish | undefined,
  part: Part | undefined,
): PartFinish | undefined {
  if (!part?.color || !part.finish || finish?.kind !== 'replace') return finish
  const { materialId, tint, ...own } = finish.use
  const untouched =
    materialId === PAINT &&
    tint?.toLowerCase() === part.color.toLowerCase() &&
    Object.values(own).every((value) => value === undefined)
  return untouched ? { kind: 'replace', use: startUse(part) } : finish
}
