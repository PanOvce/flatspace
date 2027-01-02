/** How large the pieces of a kitchen are, in mm. What they look like is in the catalogue. */
export const sizes = {
  filler: [100, 760, 600],
  base: [600, 760, 600],
  oven: [600, 760, 600],
  wall: [600, 720, 340],
  fridge: [600, 2060, 600],
  worktop: [600, 40, 600],
  sink: [600, 40, 600],
  hob: [600, 40, 600],
  plinth: [600, 100, 540],
} as const
export type Kind = keyof typeof sizes
