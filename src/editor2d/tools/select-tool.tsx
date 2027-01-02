/** Selects, moves and deletes what is already in the plan. */
import { useStore } from 'zustand'
import type { PlanLayerProps, PlanPointerEvent, Selection, Tool } from '@/contracts'
import {
  editorStore,
  type Gesture,
  projectStore,
  SELECT_TOOL,
  select,
  useEditor,
  useLevel,
} from '@/core'
import { currentDefaults, currentLevel } from '../current'
import {
  cornerNear,
  type Drag,
  dragColumn,
  dragCorner,
  dragOpening,
  dragSelection,
  dragWall,
  insideBox,
} from '../drags'
import { Dimension, Guides, HIGHLIGHT } from '../drawing'
import { endInteraction, interaction } from '../interaction'

const DRAG_PIXELS = 3
const CORNER_PIXELS = 9

type Press = {
  event: PlanPointerEvent
  /** Undefined for a selection box. */
  drag?: Drag
  box?: boolean
  gesture?: Gesture
  /** A click on one of several selected things selects only that one, unless it was a drag. */
  onClick?: () => void
  /** Selection to add to. */
  before: Selection[]
}
let press: Press | undefined

const same = (a: Selection, b: Selection) => a.kind === b.kind && a.id === b.id

/** Corners win over walls and rooms, but not over what stands on them. */
export const cornerAt = ({ point, target, mmPerPixel }: PlanPointerEvent) =>
  !target || target.kind === 'wall' || target.kind === 'room'
    ? cornerNear(currentLevel(), point, CORNER_PIXELS * mmPerPixel)
    : undefined

function dragFor(event: PlanPointerEvent, target: Selection, selection: Selection[]) {
  const start = { level: currentLevel(), defaults: currentDefaults(), point: event.point }
  if (target.kind === 'item') {
    return start.level.items[target.id]?.locked
      ? undefined
      : dragSelection(start, selection, target)
  }
  if (target.kind === 'room') return undefined
  if (target.kind === 'opening') return dragOpening(start, target.id)
  if (selection.length > 1) return dragSelection(start, selection, target)
  return target.kind === 'wall' ? dragWall(start, target.id) : dragColumn(start, target.id)
}

function onDown(event: PlanPointerEvent) {
  const { target, shift } = event
  const before = editorStore.getState().selection
  const cornerId = shift ? undefined : cornerAt(event)
  if (cornerId) {
    const start = { level: currentLevel(), defaults: currentDefaults(), point: event.point }
    press = {
      event,
      before,
      drag: dragCorner(start, cornerId),
      onClick: () => select(...(target ? [target] : [])),
    }
    return
  }
  if (shift) {
    if (target && target.kind !== 'room') {
      const without = before.filter((entry) => !same(entry, target))
      select(...without, ...(without.length === before.length ? [target] : []))
    } else press = { event, before, box: true }
    return
  }
  const isSelected = target && before.some((entry) => same(entry, target))
  if (!isSelected) select(...(target ? [target] : []))
  const { selection } = editorStore.getState()
  const drag = target && dragFor(event, target, selection)
  press = {
    event,
    before: [],
    drag,
    box: !target || target.kind === 'room',
    onClick: isSelected && selection.length > 1 ? () => select(target) : undefined,
  }
}

function onMove(event: PlanPointerEvent) {
  if (!press) {
    const cornerId = cornerAt(event)
    if (interaction.getState().cornerId !== cornerId) interaction.setState({ cornerId })
    return
  }
  const { event: start, drag, box } = press
  const moved = Math.hypot(event.point.x - start.point.x, event.point.y - start.point.y)
  const { dragging } = interaction.getState()
  if (!dragging && moved < DRAG_PIXELS * event.mmPerPixel) return
  if (box) {
    interaction.setState({ dragging: true, box: [start.point, event.point] })
    return
  }
  if (!drag) return
  press.gesture ??= projectStore.beginGesture(drag.label)
  const step = drag.step(event)
  if (step) press.gesture.update(step.recipe)
  interaction.setState({
    dragging: true,
    draggedItems: drag.items ?? [],
    guides: step?.guides ?? [],
    clearances: step?.clearances ?? [],
    overlaps: step?.overlaps ?? [],
  })
}

function onUp(event: PlanPointerEvent) {
  if (!press) return
  const { gesture, onClick, before } = press
  const { dragging, box } = interaction.getState()
  press = undefined
  endInteraction()
  gesture?.commit()
  if (!dragging) onClick?.()
  else if (box) {
    const found = insideBox(
      { level: currentLevel(), defaults: currentDefaults(), point: event.point },
      box,
    )
    select(...before, ...found.filter((entry) => !before.some((other) => same(other, entry))))
  }
}

function cancel() {
  press?.gesture?.cancel()
  press = undefined
  endInteraction()
}

function Overlay({ mmPerPixel }: PlanLayerProps) {
  const { box, cornerId, guides, clearances, movingEnd } = useStore(interaction)
  const { nodes, walls } = useLevel()
  const selection = useEditor((state) => state.selection)
  const only = selection.length === 1 && selection[0]?.kind === 'wall' ? selection[0].id : ''
  const wall = walls[only]
  const corners = new Map<string, boolean>()
  // Filled: the end that moves when a length is typed in the panel.
  if (wall) corners.set(wall.from, movingEnd === 'from').set(wall.to, movingEnd === 'to')
  if (cornerId) corners.set(cornerId, true)
  return (
    <g pointerEvents="none">
      <Guides guides={guides} mmPerPixel={mmPerPixel} />
      {clearances.map(({ from, to }) => (
        <Dimension
          key={`${from.x},${from.y},${to.x},${to.y}`}
          from={from}
          to={to}
          color={HIGHLIGHT}
          mmPerPixel={mmPerPixel}
        />
      ))}
      {[...corners].map(([id, filled]) => {
        const node = nodes[id]
        return (
          node && (
            <circle
              key={id}
              data-corner={id}
              cx={node.x}
              cy={node.y}
              r={6 * mmPerPixel}
              fill={filled ? HIGHLIGHT : 'var(--color-panel)'}
              stroke={filled ? 'var(--color-panel)' : HIGHLIGHT}
              strokeWidth={2 * mmPerPixel}
            />
          )
        )
      })}
      {box && (
        <rect
          data-selection-box=""
          x={Math.min(box[0].x, box[1].x)}
          y={Math.min(box[0].y, box[1].y)}
          width={Math.abs(box[0].x - box[1].x)}
          height={Math.abs(box[0].y - box[1].y)}
          fill={HIGHLIGHT}
          fillOpacity={0.08}
          stroke={HIGHLIGHT}
          strokeWidth={mmPerPixel}
        />
      )}
    </g>
  )
}

export const selectTool: Tool = {
  id: SELECT_TOOL,
  order: 0,
  label: 'editor2d:tools.select',
  icon: 'select',
  shortcut: 'v',
  Overlay,
  onDown,
  onMove,
  onUp,
  onKey({ key }) {
    if (key !== 'Escape') return false
    if (press) cancel()
    else if (editorStore.getState().selection.length) select()
    // Nothing to do here, so it may close a menu.
    else return false
    return true
  },
  onCancel: cancel,
}
