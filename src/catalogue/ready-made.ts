/** Four CC0 models from Poly Haven. Where they come from: public/assets/CREDITS.md. */
import type { Vec3 } from '@/contracts'
import type { Part, ReadyMadeType } from './starter-type'
import { ArmchairSymbol, ChairSymbol, LampSymbol } from './symbols'

const size = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
const part = (id: string): Part => ({ id, label: `catalogue:parts.${id}` })
const WARM = '#ffdcae'

export const readyMade: ReadyMadeType[] = [
  {
    id: 'catalogue.chair',
    label: 'catalogue:types.chair',
    category: 'furniture',
    mount: 'floor',
    size: size(566, 1006, 675),
    file: 'chair.glb',
    parts: [part('seat'), part('frame')],
    Symbol: ChairSymbol,
  },
  {
    id: 'catalogue.armchair',
    label: 'catalogue:types.armchair',
    category: 'furniture',
    mount: 'floor',
    size: size(820, 1023, 987),
    file: 'armchair.glb',
    parts: [part('cushions'), part('frame')],
    Symbol: ArmchairSymbol,
  },
  {
    id: 'catalogue.ceiling-lamp',
    label: 'catalogue:types.ceiling-lamp',
    category: 'lamps',
    mount: 'ceiling',
    size: size(432, 632, 432),
    file: 'ceiling-lamp.glb',
    parts: [part('globe'), part('metal')],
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
    parts: [part('body'), part('bulb')],
    // The bulb, under the shade.
    light: { position: size(0, 290, 61), color: WARM, lumens: 450 },
    glow: { body: { intensity: 2, opaque: true }, bulb: { intensity: 2 } },
    Symbol: LampSymbol,
  },
]
