/** The kitchen that is being designed. The panel changes it, and the plan shows it. */
import { create } from 'zustand'
import type { Id, Item, KitchenRequest, Point, Project, Side } from '@/contracts'
import { activeLevel, newId, service, useProject } from '@/core'
import { withoutKitchen } from './existing'

export type Run = KitchenRequest['runs'][number]
export type Draft = {
  /** What it was made for. When the room changes, it starts again. */
  key: string
  first: Run
  second?: Run
  corner: boolean
  upper: boolean
  appliances: KitchenRequest['appliances']
}
type State = {
  open: boolean
  /** Whether its panel can be seen. */
  shown: boolean
  roomId?: Id
  /** The kitchen that is changed. Without it, a new one is added. */
  groupId?: Id
  draft?: Draft
}
export const useBuilder = create<State>(() => ({ open: false, shown: false }))
export const close = () =>
  useBuilder.setState({ open: false, shown: false, groupId: undefined, draft: undefined })

/** A wall that stands free in the room has both its sides in the list. */
export const keyOf = ({ wallId, side }: { wallId: Id; side: Side }) => `${wallId}:${side}`

/** The wall that forms the corner. Of the two neighbours, the one where a kitchen fits. */
function neighbour(project: Project, spans: Run[], draft: Omit<Draft, 'key'>) {
  const at = spans.findIndex((span) => keyOf(span) === keyOf(draft.first))
  const two = [spans[(at + 1) % spans.length], spans.at(at - 1)]
  return (
    two.find((second) => layoutOf(project, { ...draft, corner: true, second }).items.length) ??
    two[0]
  )
}

function layoutOf(project: Project, draft: Omit<Draft, 'key'>) {
  const { first, second, corner, upper, appliances } = draft
  return service('kitchen').layout({
    level: activeLevel(project),
    defaults: project.defaults,
    runs: corner && second ? [first, second] : [first],
    wallUnits: upper,
    appliances,
  })
}

export type Design = {
  roomId: Id
  spans: (Run & { ends: readonly [Point, Point] })[]
  draft: Draft
  runs: Run[]
  items: Item[]
  problems: string[]
  /** It would stand in something else. */
  conflict: boolean
}

function design(project: Project, { roomId, draft: saved, groupId }: State): Design | undefined {
  const level = activeLevel(project)
  const id = roomId && level.rooms[roomId] ? roomId : Object.keys(level.rooms)[0]
  const room = id && level.rooms[id]
  if (!room) return undefined
  const shapes = service('geometry').wallShapes(level, project.defaults)
  const spans = room.wallSides.flatMap(({ wallId, side }) => {
    const shape = shapes[wallId]
    return shape ? [{ wallId, side, start: 0, end: shape.length, ends: shape.ends }] : []
  })
  const [longest] = spans
  if (!longest) return undefined
  const key = JSON.stringify([project.id, id, spans])
  let draft = saved
  if (draft?.key !== key) {
    const start = {
      corner: false,
      upper: true,
      appliances: ['sink', 'hob', 'oven'] as Draft['appliances'],
    }
    const free = spans.find((first) => layoutOf(project, { ...start, first }).items.length)
    draft = { key, ...start, first: free ?? longest }
  }
  const { items, problems } = layoutOf(project, draft)
  // Compare each proposed piece only with what stands there already.
  const others = groupId ? withoutKitchen(level, groupId) : level
  const probe = newId()
  const conflict = items.some(
    (item) =>
      service('placement').overlaps(
        { ...others, items: { ...others.items, [probe]: item } },
        project.defaults,
        probe,
      ).length > 0,
  )
  const runs = draft.corner && draft.second ? [draft.first, draft.second] : [draft.first]
  return { roomId: id, spans, draft, runs, items, problems, conflict }
}

// The panel and the plan show the same one, and zooming doesn't change it.
let last: { project: Project; state: State; result: Design | undefined } | undefined
function currentDesign(project: Project, state: State) {
  if (last?.project !== project || last.state !== state)
    last = { project, state, result: design(project, state) }
  return last.result
}
export function useDesign() {
  const project = useProject((p) => p)
  const state = useBuilder()
  return currentDesign(project, state)
}

export function change(now: Design, next: Partial<Draft>) {
  useBuilder.setState({ draft: { ...now.draft, ...next } })
}

/** Chooses the first wall. In an L, its neighbour comes along. */
export function pickWall(project: Project, now: Design, wall: string, corner = now.draft.corner) {
  const first = now.spans.find((span) => keyOf(span) === wall)
  if (!first) return
  const draft = { ...now.draft, first, corner }
  change(now, { ...draft, ...(corner && { second: neighbour(project, now.spans, draft) }) })
}

/** Starts from a kitchen that stands there. False if it can't be recognised any more. */
export function reopen(project: Project, groupId: Id, found: Found | undefined) {
  if (!found) return false
  const { roomId, ...draft } = found
  const spans = design(project, { open: true, shown: true, roomId })
  if (!spans) return false
  useBuilder.setState({
    open: true,
    shown: true,
    roomId,
    groupId,
    draft: { ...draft, key: spans.draft.key },
  })
  return true
}
export type Found = Omit<Draft, 'key'> & { roomId: Id }
