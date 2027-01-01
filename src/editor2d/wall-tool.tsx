/** STAND-IN (package B): a chain of clicks. No typed lengths yet. */
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { Id, PlanLayerProps, PlanPointerEvent, Point, SnapResult, Tool } from '@/contracts'
import { activeLevel, defaultWallFinish, newId, projectStore, service } from '@/core'

type Chain = { last?: { nodeId?: Id; point: Point }; first?: Id; pointer?: SnapResult }

const chain = createStore<Chain>(() => ({}))
const MIN_LENGTH = 50

/** Snaps again, now knowing where the line starts. */
const snapFrom = ({ point, mmPerPixel }: PlanPointerEvent) =>
  service('geometry').snap(activeLevel(projectStore.getState().project), point, {
    radius: 12 * mmPerPixel,
    from: chain.getState().last?.point,
  })

const reset = () => chain.setState({}, true)

function Overlay({ mmPerPixel }: PlanLayerProps) {
  const { last, pointer } = useStore(chain)
  if (!pointer) return null
  const { point, guides, kind } = pointer
  return (
    <g pointerEvents="none" stroke="#dc5327" strokeWidth={2 * mmPerPixel}>
      {guides.map(([a, b]) => (
        <line
          key={`${a.x},${a.y},${b.x},${b.y}`}
          {...{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }}
          strokeDasharray={6 * mmPerPixel}
          opacity={0.5}
        />
      ))}
      {last && <line x1={last.point.x} y1={last.point.y} x2={point.x} y2={point.y} />}
      <circle
        cx={point.x}
        cy={point.y}
        r={(kind === 'node' ? 7 : 4) * mmPerPixel}
        fill={kind === 'node' ? 'none' : '#dc5327'}
      />
    </g>
  )
}

export const wallTool: Tool = {
  id: 'editor2d.wall',
  order: 10,
  label: 'editor2d:tools.wall',
  shortcut: 'w',
  cursor: 'crosshair',
  Overlay,
  onMove: (event) => chain.setState({ pointer: snapFrom(event) }),
  onDown(event) {
    const snap = snapFrom(event)
    const { last, first } = chain.getState()
    if (!last) {
      chain.setState({ last: { point: snap.point, nodeId: snap.nodeId }, first: snap.nodeId })
      return
    }
    if (Math.hypot(snap.point.x - last.point.x, snap.point.y - last.point.y) < MIN_LENGTH) return
    const from = last.nodeId ?? newId()
    const to = snap.nodeId ?? newId()
    projectStore.edit('editor2d:edits.wall', (level, project) => {
      level.nodes[from] ??= last.point
      level.nodes[to] ??= snap.point
      level.walls[newId()] = {
        from,
        to,
        thickness: project.defaults.wallThickness,
        left: defaultWallFinish(),
        right: defaultWallFinish(),
      }
    })
    // The chain ends where it meets something that was already there, or its own start.
    if (snap.kind === 'node' || snap.kind === 'wall') reset()
    else chain.setState({ last: { nodeId: to, point: snap.point }, first: first ?? from })
  },
  onKey({ key }) {
    if ((key !== 'Escape' && key !== 'Enter') || !chain.getState().last) return false
    reset()
    return true
  },
  onCancel: reset,
}

// Undo can take away the node the chain continues from.
projectStore.subscribe(({ project }) => {
  const nodeId = chain.getState().last?.nodeId
  if (nodeId && !activeLevel(project).nodes[nodeId]) reset()
})
