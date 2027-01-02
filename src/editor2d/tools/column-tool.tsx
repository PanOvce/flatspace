/** A click places a square column, dragging draws one of any size. */
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { Column, PlanLayerProps, PlanPointerEvent, Point, Tool } from '@/contracts'
import { defaultWallFinish, newId, projectStore, select, service } from '@/core'
import { standAgainstWalls } from '../columns'
import { currentDefaults, currentLevel, currentShapes, snapping } from '../current'
import { Dimension, HIGHLIGHT } from '../drawing'
import { ColumnSymbol, columnTransform } from '../layers/building'
import { middle, rectangle, roundTo } from '../math'

const SIZE = 300
const MIN_SIZE = 50
const DRAG_PIXELS = 6

type Box = Pick<Column, 'position' | 'size' | 'rotation'>
const store = createStore<{ start?: PlanPointerEvent; box?: Box }>(() => ({}))

function heightAt(point: Point) {
  const level = currentLevel()
  const room = level.rooms[service('geometry').roomAt(level, point) ?? '']
  return room?.ceilingHeight ?? currentDefaults().wallHeight
}

function snapped(event: PlanPointerEvent): Point {
  const snap = snapping(event)
  const { x, y } = event.point
  return snap ? { x: roundTo(x, snap.step), y: roundTo(y, snap.step) } : event.point
}

function boxFor(start: PlanPointerEvent | undefined, event: PlanPointerEvent): Box {
  const dragged =
    start &&
    Math.hypot(event.point.x - start.point.x, event.point.y - start.point.y) >
      DRAG_PIXELS * event.mmPerPixel
  if (dragged) {
    const [a, b] = [snapped(start), snapped(event)]
    const size = {
      x: Math.max(MIN_SIZE, Math.abs(a.x - b.x)),
      y: heightAt(middle(a, b)),
      z: Math.max(MIN_SIZE, Math.abs(a.y - b.y)),
    }
    return { position: middle(a, b), size, rotation: 0 }
  }
  const { point } = start ?? event
  const size = { x: SIZE, y: heightAt(point), z: SIZE }
  const snap = snapping(start ?? event)
  if (!snap) return { position: point, size, rotation: 0 }
  const flush = standAgainstWalls(currentShapes(), point, size, 0, snap.radius)
  return { position: flush === point ? snapped(start ?? event) : flush, size, rotation: 0 }
}

function Overlay({ mmPerPixel }: PlanLayerProps) {
  const { box } = useStore(store)
  if (!box) return null
  const [a, b, c] = rectangle(box.position, box.size.x, box.size.z, box.rotation)
  return (
    <g pointerEvents="none">
      <g transform={columnTransform(box)} opacity={0.7}>
        <ColumnSymbol size={box.size} color={HIGHLIGHT} mmPerPixel={mmPerPixel} />
      </g>
      {a && b && c && (
        <>
          <Dimension from={a} to={b} offset={12} color={HIGHLIGHT} mmPerPixel={mmPerPixel} />
          <Dimension from={b} to={c} offset={12} color={HIGHLIGHT} mmPerPixel={mmPerPixel} />
        </>
      )}
    </g>
  )
}

export const columnTool: Tool = {
  id: 'editor2d.column',
  order: 30,
  label: 'editor2d:tools.column',
  icon: 'column',
  shortcut: 'c',
  cursor: 'crosshair',
  Overlay,
  onDown: (event) => store.setState({ start: event, box: boxFor(undefined, event) }),
  onMove: (event) => store.setState(({ start }) => ({ box: boxFor(start, event) })),
  onUp(event) {
    const { start } = store.getState()
    if (!start) return
    const box = boxFor(start, event)
    const id = newId()
    projectStore.edit('editor2d:edits.column', (level) => {
      level.columns[id] = { ...box, finish: defaultWallFinish() }
    })
    select({ kind: 'column', id })
    store.setState({ start: undefined, box: undefined })
  },
  onKey({ key }) {
    if (key !== 'Escape' || !store.getState().start) return false
    store.setState({ start: undefined, box: undefined })
    return true
  },
  onCancel: () => store.setState({ start: undefined, box: undefined }),
}
