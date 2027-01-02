/** Four CC0 models from Poly Haven. Where they come from: public/assets/CREDITS.md. */
import type { Vec3 } from '@/contracts'
import type { Part, ReadyMadeType } from './starter-type'
import { ArmchairSymbol, ChairSymbol, LampSymbol } from './symbols'

const size = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
/** `ownColor` is measured from the file, with `coloursOf` of `features/restyling`. */
const part = (id: string, ownColor: string): Part => ({
  id,
  label: `catalogue:parts.${id}`,
  ownColor,
})
const WARM = '#ffdcae'

export const readyMade: ReadyMadeType[] = [
  {
    id: 'catalogue.chair',
    label: 'catalogue:types.chair',
    category: 'furniture',
    mount: 'floor',
    size: size(566, 1006, 675),
    file: 'chair.glb',
    parts: [part('seat', '#1b2a41'), part('frame', '#848484')],
    Symbol: ChairSymbol,
  },
  {
    id: 'catalogue.armchair',
    label: 'catalogue:types.armchair',
    category: 'furniture',
    mount: 'floor',
    size: size(820, 1023, 987),
    file: 'armchair.glb',
    parts: [part('cushions', '#151413'), part('frame', '#7d593b')],
    Symbol: ArmchairSymbol,
  },
  {
    id: 'catalogue.ceiling-lamp',
    label: 'catalogue:types.ceiling-lamp',
    category: 'lamps',
    mount: 'ceiling',
    size: size(432, 632, 432),
    file: 'ceiling-lamp.glb',
    parts: [part('globe', '#cbc6bf'), part('metal', '#877f75')],
    // The middle of the globe.
    light: { position: size(0, 165, 0), color: WARM, lumens: 1000 },
    glow: { globe: { color: WARM, intensity: 0.9 } },
    Symbol: LampSymbol,
  },
  {
    id: 'catalogue.desk-lamp',
    label: 'catalogue:types.desk-lamp',
    category: 'lamps',
    mount: 'surface',
    size: size(183, 364, 262),
    file: 'desk-lamp.glb',
    parts: [part('body', '#a0a09f'), part('bulb', '#ada59a')],
    // The bulb, under the shade.
    light: { position: size(0, 290, 61), color: WARM, lumens: 450 },
    glow: { body: { intensity: 2, opaque: true }, bulb: { intensity: 2 } },
    Symbol: LampSymbol,
  },
]
