import { defineModule, type PlacementService } from '@/contracts'

/** STAND-IN (package J): puts everything on the floor, exactly where the pointer is. */
const placement: PlacementService = {
  place: ({ point, rotationY }) => ({
    position: { x: point.x, y: 0, z: point.z },
    rotationY,
    valid: true,
    overlaps: [],
    clearances: [],
  }),
  overlaps: () => [],
}

export default defineModule({
  name: 'placement',
  setup: ({ provide }) => provide('placement', placement),
})
