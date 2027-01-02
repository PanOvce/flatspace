import type { Level, Point, Selection } from '@/contracts'
import { activeLevel, createProjectStore, editorStore, newId, projectStore, service } from '@/core'
import { obstructionTest, outline } from './outline'

export const directions = ['left', 'centreX', 'right', 'top', 'centreY', 'bottom'] as const
type Direction = (typeof directions)[number]

function bounds(points: Point[]) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  return { left, right, top, bottom, centreX: (left + right) / 2, centreY: (top + bottom) / 2 }
}

export function inspect({ items }: Level, selection: Selection[]) {
  const ids = Object.keys(items)
  const picked = new Set(selection.filter((s) => s.kind === 'item').map((s) => s.id))
  const groups = new Map<string, string[]>()
  const children = new Map<string, string[]>()
  for (const id of ids) {
    const item = items[id]
    if (item?.groupId) {
      const group = groups.get(item.groupId) ?? []
      group.push(id)
      groups.set(item.groupId, group)
    }
    const link = item?.attachedTo
    if (link?.kind === 'item') {
      const list = children.get(link.itemId) ?? []
      list.push(id)
      children.set(link.itemId, list)
    }
  }
  const members = (id: string) => groups.get(items[id]?.groupId ?? '') ?? [id]
  const parts = new Set(ids.filter((id) => picked.has(id)).map((id) => members(id)))
  const expanded = [...parts].flat()
  const grouped = [...parts].filter((part) => part.length > 1).flat()
  // Following a carrier can connect otherwise separate groups. Merge intersecting
  // sets before measuring them so every item receives at most one translation.
  const sets: Set<string>[] = []
  for (const part of parts) {
    const connected = new Set(part)
    for (const id of connected) {
      for (const child of children.get(id) ?? []) {
        for (const peer of members(child)) connected.add(peer)
      }
    }
    for (const existing of [...sets]) {
      if (![...existing].some((id) => connected.has(id))) continue
      for (const id of existing) connected.add(id)
      sets.splice(sets.indexOf(existing), 1)
    }
    sets.push(connected)
  }
  const onWall = (id: string) => items[id]?.attachedTo?.kind === 'wall'
  const units = sets.flatMap((set) => {
    const points = expanded.flatMap((id) => {
      const item = items[id]
      return item && set.has(id) && !onWall(id) ? outline(item) : []
    })
    if (!points.length) return []
    const fixed = [...set].some((id) => items[id]?.locked || onWall(id))
    return [{ set, points, fixed }]
  })
  return {
    expanded,
    grouped,
    canGroup: parts.size >= 2,
    wall: expanded.some(onWall),
    units,
    canAlign: units.length >= 2 && units.some((u) => !u.fixed),
  }
}

function current() {
  return inspect(activeLevel(projectStore.getState().project), editorStore.getState().selection)
}

export function regroup(action: 'group' | 'ungroup') {
  if (projectStore.getState().busy) return
  const { expanded, grouped, canGroup } = current()
  const joining = action === 'group'
  if (joining ? !canGroup : !grouped.length) return
  const groupId = newId()
  projectStore.edit(`group-align:${action}`, (level) => {
    for (const id of joining ? expanded : grouped) {
      const item = level.items[id]
      if (!item) continue
      if (joining) item.groupId = groupId
      else delete item.groupId
    }
  })
}

export function align(direction: Direction) {
  const { busy, project } = projectStore.getState()
  const { units, canAlign } = current()
  if (busy || !canAlign) return
  const fixed = units.filter((u) => u.fixed)
  const reference = bounds((fixed.length ? fixed : units).flatMap((u) => u.points))[direction]
  const axis = ['left', 'centreX', 'right'].includes(direction) ? 'x' : 'z'
  /** Everything that moves, with its unit. */
  const moved = new Map<string, Set<string>>()
  const changes = new Map<string, number>()
  for (const { set, points, fixed } of units) {
    const delta = reference - bounds(points)[direction]
    if (fixed || Math.abs(delta) < 1e-7) continue
    for (const id of set) {
      moved.set(id, set)
      const link = activeLevel(project).items[id]?.attachedTo
      if (link?.kind === 'item' && set.has(link.itemId)) continue
      changes.set(id, delta)
    }
  }
  if (!changes.size) return
  const translate = (level: Level) => {
    for (const [id, delta] of changes) {
      const item = level.items[id]
      if (item) item.position[axis] += delta
    }
  }
  // Run the same normalizers as the real edit, including placement.follow.
  // place() may snap away from an obstruction and validate a different pose.
  const preview = createProjectStore(project)
  const label = `group-align:${direction}`
  preview.edit(label, translate)
  const after = activeLevel(preview.getState().project)
  const blocked = obstructionTest(after, project.defaults)
  for (const id of moved.keys()) {
    const item = after.items[id]
    if (item && blocked(item)) {
      editorStore.setState({ notice: 'group-align:blocked' })
      return
    }
  }
  // Parts of one group may overlap on purpose, and aligning doesn't change that.
  const overlap = [...moved].some(([id, unit]) =>
    service('placement')
      .overlaps(after, project.defaults, id)
      .some((other) => !unit.has(other)),
  )
  projectStore.edit(label, translate)
  editorStore.setState({ notice: overlap ? 'group-align:overlap' : null })
}
