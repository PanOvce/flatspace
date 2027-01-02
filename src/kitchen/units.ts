export const sizes = {
  filler: [100, 760, 600],
  base: [600, 760, 600],
  oven: [600, 760, 600],
  wall: [600, 720, 340],
  tall: [600, 2060, 600],
  fridge: [600, 2060, 600],
  worktop: [600, 40, 600],
  sink: [600, 40, 600],
  hob: [600, 40, 600],
  plinth: [600, 100, 540],
} as const
export type Kind = keyof typeof sizes
export const colors = {
  body: '#e2ded3',
  front: '#70877e',
  metal: '#afb6b9',
  glass: '#232c32',
  stone: '#eee8da',
  trim: '#394542',
}
export type Part = keyof typeof colors
export const finishes: Record<Kind, Part[]> = {
  filler: ['front'],
  base: ['body', 'front', 'metal'],
  wall: ['body', 'front', 'metal'],
  tall: ['body', 'front', 'metal'],
  oven: ['body', 'front', 'metal', 'glass'],
  fridge: ['body', 'metal', 'glass'],
  worktop: ['stone'],
  sink: ['stone', 'metal', 'glass'],
  hob: ['stone', 'glass', 'metal'],
  plinth: ['trim'],
}
