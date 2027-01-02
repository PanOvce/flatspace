/** Adding items to the flat and copying them. */
import { type Id, type Item, type PlacementResult, toRadians } from '@/contracts'
import { activeLevel, editorStore, newId, projectStore, registries, select, service } from '@/core'
import { bestOf, findSpot, isFree, mountOf, type Scope, type Try } from './find-spot'

function insert(label: string, item: Item, spot: PlacementResult): Id {
  const id = newId()
  const { position, rotationY, attachedTo } = spot
  projectStore.edit(label, (level) => {
    level.items[id] = { ...item, position, rotationY, ...(attachedTo && { attachedTo }) }
  })
  select({ kind: 'item', id })
  // Say why it landed on something else.
  if (!spot.valid || spot.overlaps.length) editorStore.setState({ notice: 'catalogue:tight' })
  return id
}

const scopeNow = (): Scope => {
  const { project } = projectStore.getState()
  return { level: activeLevel(project), defaults: project.defaults }
}

/** Puts a new item into the flat. Says so and changes nothing if there is no place for it. */
export function placeItem(item: Item): Id | undefined {
  const mount = mountOf(item)
  const spot = findSpot(scopeNow(), item, mount)
  if (spot) return insert('catalogue:edits.add', item, spot)
  editorStore.setState({
    notice: mount === 'wall' ? 'catalogue:noWall' : 'catalogue:noSpace',
  })
}

export function addItem(typeId: string): Id | undefined {
  if (registries.itemTypes.get(typeId)) return placeItem(service('catalogue').createItem(typeId))
}

/** A copy beside the original, on the same wall or table if there is one. */
export function duplicateItem(id: Id): Id | undefined {
  const scope = scopeNow()
  const original = scope.level.items[id]
  if (!original) return
  const { attachedTo, groupId: _, locked: __, ...item } = original
  const mount = mountOf(original)
  const over =
    attachedTo?.kind === 'wall'
      ? { kind: 'wall' as const, id: attachedTo.wallId }
      : attachedTo?.kind === 'item'
        ? { kind: 'item' as const, id: attachedTo.itemId }
        : undefined
  const angle = toRadians(item.rotationY)
  const { x: width, y: height, z: depth } = item.size
  const beside: Try[] = [
    [width + 50, 0],
    [-width - 50, 0],
    [0, depth + 50],
    [0, -depth - 50],
  ].map(([x = 0, z = 0]) => ({
    point: {
      x: item.position.x + x * Math.cos(angle) + z * Math.sin(angle),
      y: item.position.y + (mount === 'wall' ? height / 2 : 0),
      z: item.position.z - x * Math.sin(angle) + z * Math.cos(angle),
    },
    ...(over && { over }),
  }))
  const at = { x: item.position.x, y: item.position.z }
  const geometry = service('geometry')
  const room = geometry.roomShapes(scope.level)[geometry.roomAt(scope.level, at) ?? '']
  const next = bestOf(scope, { room }, item, mount, beside)
  const spot = next && isFree(next.cost) ? next.spot : findSpot(scope, item, mount, room)
  if (spot) return insert('catalogue:edits.duplicate', item, spot)
  editorStore.setState({ notice: 'catalogue:noSpace' })
}
