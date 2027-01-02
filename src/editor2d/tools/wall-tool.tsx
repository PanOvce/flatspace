/** Draws walls as a chain of clicks. Typing a number while drawing sets the exact length. */
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { Level, PlanLayerProps, PlanPointerEvent, Point, SnapResult, Tool } from '@/contracts'
import { defaultWallFinish, newId, projectStore, service, useLevel } from '@/core'
import { type Corner, landing, layOut } from '../chain'
import { currentDefaults, currentLevel } from '../current'
import { Guides, HIGHLIGHT, Label } from '../drawing'
import { formatLength, formatNumber, parseLength } from '../lengths'
import { add, angleBetween, distance, middle, nearestOnSegment, sub, tidy, unit } from '../math'
import { SNAP_PIXELS } from '../plan-view'
import { wallDirection, wallsAt } from '../walls'

type Chain = { corners: Corner[]; typed: string; pointer?: PlanPointerEvent }

/** Shared by all wall tools, because only one tool is active at a time. */
const chain = createStore<Chain>(() => ({ corners: [], typed: '' }))
const reset = () => chain.setState({ corners: [], typed: '' })

// Undo can take away the last wall. Drawing then continues from the corner before it.
projectStore.subscribe(() => {
  const { corners } = chain.getState()
  const { nodes } = currentLevel()
  let count = corners.length
  while (count > 1 && !nodes[corners[count - 1]?.nodeId ?? '']) count--
  if (count < corners.length) chain.setState({ corners: corners.slice(0, count), typed: '' })
})

const MIN_LENGTH = 50
/** With a typed length the pointer only shows the direction, so angles snap more easily. */
const TYPED_ANGLE_REACH = 8

/** The same direction, or the nearest multiple of 45 degrees when that is close. */
function easyDirection(direction: Point): Point {
  const angle = (Math.atan2(direction.y, direction.x) * 180) / Math.PI
  const nearest = Math.round(angle / 45) * 45
  if (Math.abs(angle - nearest) > TYPED_ANGLE_REACH) return direction
  const turn = (nearest * Math.PI) / 180
  return { x: Math.cos(turn), y: Math.sin(turn) }
}

/** The corners as they are now. Each of them can have moved since it was drawn. */
const cornersNow = (corners: Corner[], { nodes }: Level): Corner[] =>
  corners.map((corner) => ({ ...corner, point: nodes[corner.nodeId ?? ''] ?? corner.point }))

/** Where the next corner would go. */
function nextCorner(
  { corners, typed, pointer }: Chain,
  level: Level,
  half: number,
): SnapResult | undefined {
  if (!pointer) return undefined
  const last = corners.at(-1)?.point
  const snap: SnapResult = pointer.alt
    ? { point: tidy(pointer.point), kind: 'none', guides: [] }
    : service('geometry').snap(level, pointer.point, {
        radius: SNAP_PIXELS * pointer.mmPerPixel,
        from: last,
      })
  const length = parseLength(typed)
  if (!last || !length) return snap
  const target = snap.kind === 'grid' ? pointer.point : snap.point
  if (distance(last, target) < 1) return undefined
  const direction = unit(last, target)
  const exact = pointer.alt || snap.kind === 'node' || snap.kind === 'angle'
  const point = tidy(add(last, exact ? direction : easyDirection(direction), length))
  const met = landing(level, [...corners, { point, inside: length }], half)
  if (!met) return { point, kind: 'none', guides: [[last, point]] }
  const { nodeId } = met.corner
  return {
    point: met.corner.point,
    kind: nodeId ? 'node' : 'wall',
    nodeId,
    wallId: met.wallId,
    guides: [[last, met.corner.point]],
  }
}

/** The chain with its next corner, and where all of its corners go then. */
function nextStep(state: Chain, level: Level, thickness: number) {
  const half = thickness / 2
  const corners = cornersNow(state.corners, level)
  const next = nextCorner({ ...state, corners }, level, half)
  if (!next) return undefined
  const { nodeId, kind } = next
  const fixed = kind === 'node' || kind === 'wall'
  const length = parseLength(state.typed)
  // A wall that ends at something that is there has the length that fits.
  const inside = fixed ? undefined : length
  const all: Corner[] = [
    ...corners,
    { point: next.point, ...(nodeId && { nodeId }), ...(inside && { inside }) },
  ]
  const before = corners.at(-1)
  if (!before || distance(before.point, next.point) < 1) {
    return { next, all, points: all.map(({ point }) => point), inside: 0 }
  }
  // Where another wall now crosses one of these, moving its ends would bend it.
  const whole = corners.every(
    ({ nodeId: id }, i) =>
      i === 0 ||
      wallsAt(level, id ?? '').some((w) =>
        wallsAt(level, corners[i - 1]?.nodeId ?? '').includes(w),
      ),
  )
  const steady = whole
    ? all
    : all.map((corner, i) => (i < corners.length ? { ...corner, inside: undefined } : corner))
  let layout = layOut(level, steady, half, kind === 'node' || (fixed && !!length))
  const wall = kind === 'wall' && !length ? level.walls[next.wallId ?? ''] : undefined
  const [a, b] = [level.nodes[wall?.from ?? ''], level.nodes[wall?.to ?? '']]
  if (a && b) {
    // The corner before can have moved. The new one stays on the wall that it ends at.
    const { nearest } = nearestOnSegment(layout.points.at(-1) as Point, a, b)
    layout = layOut(level, [...steady.slice(0, -1), { point: tidy(nearest) }], half, true)
  }
  return { next, all, ...layout }
}

/** What the angle of the next wall is measured from: the wall before it, or horizontal. */
function referenceDirection(corners: Corner[], level: Level): Point {
  const [before, last] = [corners.at(-2), corners.at(-1)]
  if (!last) return { x: 1, y: 0 }
  if (before) return unit(last.point, before.point)
  const joined = last.nodeId ? wallsAt(level, last.nodeId)[0] : undefined
  if (joined) {
    const direction = wallDirection(level, joined)
    return level.walls[joined]?.from === last.nodeId ? direction : sub({ x: 0, y: 0 }, direction)
  }
  for (const [id, wall] of Object.entries(level.walls)) {
    const [a, b] = [level.nodes[wall.from], level.nodes[wall.to]]
    if (a && b && nearestOnSegment(last.point, a, b).distance < 1) return wallDirection(level, id)
  }
  return { x: 1, y: 0 }
}

function Overlay({ mmPerPixel }: PlanLayerProps) {
  const { t, i18n } = useTranslation()
  const state = useStore(chain)
  const level = useLevel()
  const thickness = projectStore.getState().project.defaults.wallThickness
  const step = nextStep(state, level, thickness)
  if (!step) return null
  const { guides, kind } = step.next
  const point = step.points.at(-1) as Point
  const last = step.points.at(-2)
  const drawing = last && distance(last, point) >= 1
  const beside = (by: number) => ({ x: point.x, y: point.y + by * mmPerPixel })
  const angle = drawing
    ? angleBetween(referenceDirection(state.corners, level), unit(last, point))
    : 0
  return (
    <g pointerEvents="none">
      <Guides guides={guides} mmPerPixel={mmPerPixel} />
      {drawing && (
        <>
          <line
            {...{ x1: last.x, y1: last.y, x2: point.x, y2: point.y }}
            stroke={HIGHLIGHT}
            strokeWidth={thickness}
            opacity={0.3}
          />
          <line
            {...{ x1: last.x, y1: last.y, x2: point.x, y2: point.y }}
            stroke={HIGHLIGHT}
            strokeWidth={2 * mmPerPixel}
          />
          <Label
            at={middle(last, point)}
            text={
              state.typed
                ? t('editor2d:cmInside', { length: `${state.typed}▏` })
                : t('editor2d:cm', { length: formatLength(step.inside, i18n.language) })
            }
            size={15}
            weight={700}
            color={HIGHLIGHT}
            mmPerPixel={mmPerPixel}
          />
          <Label
            at={beside(22)}
            text={`${formatNumber(angle, i18n.language)}°`}
            mmPerPixel={mmPerPixel}
          />
        </>
      )}
      <circle
        cx={point.x}
        cy={point.y}
        r={(kind === 'node' ? 7 : 4) * mmPerPixel}
        fill={kind === 'node' ? 'none' : HIGHLIGHT}
        stroke={HIGHLIGHT}
        strokeWidth={2 * mmPerPixel}
      />
    </g>
  )
}

export type WallToolOptions = Pick<Tool, 'id' | 'order' | 'label' | 'shortcut' | 'icon'> & {
  /** Only for walls that don't reach the ceiling. */
  height?: number
}

export function createWallTool({ height, ...entry }: WallToolOptions): Tool {
  function addCorner() {
    const level = currentLevel()
    const state = chain.getState()
    const step = nextStep(state, level, currentDefaults().wallThickness)
    if (!step) return
    const { next, all, points } = step
    const last = all.at(-2)
    const end = points.at(-1) as Point
    if (!last) {
      chain.setState({ corners: [{ point: next.point, nodeId: next.nodeId }], typed: '' })
      return
    }
    if (distance(next.point, last.point) < MIN_LENGTH) {
      // A double click, or a second click on the last corner.
      if (state.corners.length > 1 && !state.typed) reset()
      return
    }
    const from = last.nodeId && level.nodes[last.nodeId] ? last.nodeId : newId()
    const to = next.nodeId ?? newId()
    const exists = wallsAt(level, from).some((id) => wallsAt(level, to).includes(id))
    if (!exists) {
      projectStore.edit('editor2d:edits.wall', (draft, project) => {
        draft.nodes[from] ??= last.point
        draft.nodes[to] ??= end
        // The first corner stays. The others can move by half a wall, now that this one is known.
        all.slice(1, -1).forEach(({ nodeId }, i) => {
          const node = draft.nodes[nodeId ?? '']
          const point = points[i + 1]
          if (node && point && distance(node, point) > 0.01) Object.assign(node, point)
        })
        draft.walls[newId()] = {
          from,
          to,
          thickness: project.defaults.wallThickness,
          ...(height && { height }),
          left: defaultWallFinish(),
          right: defaultWallFinish(),
        }
      })
    }
    // The chain ends where it meets something that was already there, or its own start.
    if (next.kind === 'node' || next.kind === 'wall') reset()
    else {
      chain.setState({
        corners: [
          ...state.corners.slice(0, -1),
          { ...last, nodeId: from },
          { ...all.at(-1), point: end, nodeId: to },
        ],
        typed: '',
      })
    }
  }

  return {
    ...entry,
    cursor: 'crosshair',
    Overlay,
    onMove: (pointer) => chain.setState({ pointer }),
    onDown(pointer) {
      chain.setState({ pointer })
      addCorner()
    },
    onKey({ key, ctrlKey, metaKey }) {
      const { corners, typed } = chain.getState()
      if (!corners.length || ctrlKey || metaKey) return false
      if (/^[\d.,]$/.test(key)) chain.setState({ typed: typed + key })
      else if (key === 'Backspace' && typed) chain.setState({ typed: typed.slice(0, -1) })
      else if (key === 'Escape' && typed) chain.setState({ typed: '' })
      else if (key === 'Enter' && typed) addCorner()
      else if (key === 'Escape' || key === 'Enter') reset()
      else return false
      return true
    },
    onCancel: () => chain.setState({ corners: [], typed: '', pointer: undefined }),
  }
}
