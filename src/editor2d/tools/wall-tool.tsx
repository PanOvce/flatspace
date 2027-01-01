/** Draws walls as a chain of clicks. Typing a number while drawing sets the exact length. */
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type {
  Id,
  Level,
  PlanLayerProps,
  PlanPointerEvent,
  Point,
  SnapResult,
  Tool,
} from '@/contracts'
import { defaultWallFinish, newId, projectStore, service, useLevel } from '@/core'
import { currentLevel } from '../current'
import { Guides, HIGHLIGHT, Label } from '../drawing'
import { formatLength, formatNumber, parseLength } from '../lengths'
import { add, angleBetween, distance, middle, nearestOnSegment, sub, tidy, unit } from '../math'
import { SNAP_PIXELS } from '../plan-view'
import { wallDirection, wallsAt } from '../walls'

type Corner = { point: Point; nodeId?: Id }
type Chain = { corners: Corner[]; typed: string; pointer?: PlanPointerEvent }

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

/** Where the next corner would go. */
export function nextCorner(
  { corners, typed, pointer }: Chain,
  level: Level,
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
  const nodeId = Object.keys(level.nodes).find(
    (id) => distance(level.nodes[id] as Point, point) < 1,
  )
  return { point, kind: nodeId ? 'node' : 'none', nodeId, guides: [[last, point]] }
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

export type WallToolOptions = Pick<Tool, 'id' | 'order' | 'label' | 'shortcut'> & {
  /** Only for walls that don't reach the ceiling. */
  height?: number
}

export function createWallTool({ height, ...entry }: WallToolOptions): Tool {
  const chain = createStore<Chain>(() => ({ corners: [], typed: '' }))
  const reset = () => chain.setState({ corners: [], typed: '' })

  function addCorner() {
    const level = currentLevel()
    const state = chain.getState()
    const next = nextCorner(state, level)
    const last = state.corners.at(-1)
    if (!next) return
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
        draft.nodes[to] ??= next.point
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
          { point: next.point, nodeId: to },
        ],
        typed: '',
      })
    }
  }

  // Undo can take away the last wall. Drawing then continues from the corner before it.
  projectStore.subscribe(() => {
    const { corners } = chain.getState()
    const { nodes } = currentLevel()
    let count = corners.length
    while (count > 1 && !nodes[corners[count - 1]?.nodeId ?? '']) count--
    if (count < corners.length) chain.setState({ corners: corners.slice(0, count), typed: '' })
  })

  function Overlay({ mmPerPixel }: PlanLayerProps) {
    const { t, i18n } = useTranslation()
    const state = useStore(chain)
    const level = useLevel()
    const thickness = projectStore.getState().project.defaults.wallThickness
    const next = nextCorner(state, level)
    if (!next) return null
    const { point, guides, kind } = next
    const last = state.corners.at(-1)?.point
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
              text={t('editor2d:cm', {
                length: state.typed
                  ? `${state.typed}▏`
                  : formatLength(distance(last, point), i18n.language),
              })}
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
