import type { Level, Project } from '@/contracts'

/** The only floor in v1. Use this instead of `levels[0]`, so more floors can come later. */
export function activeLevel(project: Project): Level {
  const level = project.levels[0]
  if (!level) throw new Error('The project has no level')
  return level
}

/** References to things that don't exist. Empty for a healthy level. */
export function brokenReferences(level: Level): string[] {
  const problems: string[] = []
  const check = (exists: unknown, what: string) => {
    if (!exists) problems.push(what)
  }
  for (const [id, wall] of Object.entries(level.walls)) {
    check(level.nodes[wall.from], `wall ${id}: node ${wall.from}`)
    check(level.nodes[wall.to], `wall ${id}: node ${wall.to}`)
  }
  for (const [id, opening] of Object.entries(level.openings)) {
    check(level.walls[opening.wallId], `opening ${id}: wall ${opening.wallId}`)
  }
  for (const [id, room] of Object.entries(level.rooms)) {
    for (const { wallId } of room.wallSides) {
      check(level.walls[wallId], `room ${id}: wall ${wallId}`)
    }
  }
  for (const [id, { attachedTo }] of Object.entries(level.items)) {
    if (attachedTo?.kind === 'wall') {
      check(level.walls[attachedTo.wallId], `item ${id}: wall ${attachedTo.wallId}`)
    } else if (attachedTo?.kind === 'ceiling') {
      check(level.rooms[attachedTo.roomId], `item ${id}: room ${attachedTo.roomId}`)
    } else if (attachedTo?.kind === 'item') {
      check(level.items[attachedTo.itemId], `item ${id}: item ${attachedTo.itemId}`)
    }
  }
  return problems
}

/**
 * Removes what deleted things leave behind, so that tools can simply delete a wall or an item.
 * Changes only what is broken, and leaves an untouched draft otherwise.
 */
export function pruneLevel(level: Level): void {
  for (const [id, wall] of Object.entries(level.walls)) {
    if (!level.nodes[wall.from] || !level.nodes[wall.to] || wall.from === wall.to) {
      delete level.walls[id]
    }
  }
  const used = new Set(Object.values(level.walls).flatMap((wall) => [wall.from, wall.to]))
  for (const id of Object.keys(level.nodes)) {
    if (!used.has(id)) delete level.nodes[id]
  }
  for (const [id, opening] of Object.entries(level.openings)) {
    if (!level.walls[opening.wallId]) delete level.openings[id]
  }
  for (const room of Object.values(level.rooms)) {
    if (room.wallSides.some((side) => !level.walls[side.wallId])) {
      room.wallSides = room.wallSides.filter((side) => level.walls[side.wallId])
    }
  }
  for (const item of Object.values(level.items)) {
    const to = item.attachedTo
    const lost =
      (to?.kind === 'wall' && !level.walls[to.wallId]) ||
      (to?.kind === 'ceiling' && !level.rooms[to.roomId]) ||
      (to?.kind === 'item' && !level.items[to.itemId])
    if (lost) delete item.attachedTo
  }
}
