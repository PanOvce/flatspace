import { defineModule, type PlacementService } from '@/contracts'
import { carriersOf } from './attach'
import { follow } from './follow'
import { isCovering, othersOf, overlapsWith } from './items'
import { kitchenFit } from './kitchens'
import { place, plain } from './place'
import { bodyOf } from './shapes'

const placement: PlacementService = {
  place,
  kitchenFit: (draft, defaults, groupId) => kitchenFit(plain(draft), defaults, groupId),
  overlaps(draft, _, itemId) {
    const level = plain(draft)
    const item = level.items[itemId]
    if (!item || isCovering(item, item.size.y, item.position.y)) return []
    const body = bodyOf(item.position, item.size, item.rotationY)
    return overlapsWith(body, othersOf(level, itemId), carriersOf(level.items, item.attachedTo))
  },
}

export default defineModule({
  name: 'placement',
  setup({ provide, registries }) {
    provide('placement', placement)
    // After geometry has split walls (10) and matched rooms (20).
    registries.normalizers.add({ id: 'placement.follow', order: 30, run: follow })
  },
})
