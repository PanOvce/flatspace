/** Measures between two points, with two clicks or one drag. Changes nothing in the project. */
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { PlanLayerProps, PlanPointerEvent, Point, Tool } from '@/contracts'
import { service } from '@/core'
import { currentLevel, currentShapes } from '../current'
import { Dimension, HIGHLIGHT } from '../drawing'
import { distance } from '../math'
import { SNAP_PIXELS } from '../plan-view'
import { measurableEdges, snapTape } from '../tape'

type Tape = { from?: Point; to?: Point; pointer?: Point; running: boolean }
const tape = createStore<Tape>(() => ({ running: false }))
const clear = () =>
  tape.setState({ from: undefined, to: undefined, pointer: undefined, running: false })

function snapped(event: PlanPointerEvent, from?: Point) {
  if (event.alt) return event.point
  const level = currentLevel()
  const rooms = Object.values(service('geometry').roomShapes(level))
  const edges = measurableEdges(level, rooms, Object.values(currentShapes()))
  return snapTape(edges, event.point, SNAP_PIXELS * event.mmPerPixel, from, event.shift)
}

function Overlay({ mmPerPixel }: PlanLayerProps) {
  const { from, to, pointer } = useStore(tape)
  const dots = [from, to, pointer].filter((p) => p !== undefined)
  return (
    <g pointerEvents="none" data-tape="">
      {from && to && (
        <Dimension from={from} to={to} color={HIGHLIGHT} unit mmPerPixel={mmPerPixel} />
      )}
      {dots.map((p) => (
        <circle key={`${p.x},${p.y}`} cx={p.x} cy={p.y} r={3.5 * mmPerPixel} fill={HIGHLIGHT} />
      ))}
    </g>
  )
}

export const tapeTool: Tool = {
  id: 'editor2d.tape',
  order: 40,
  label: 'editor2d:tools.tape',
  icon: 'measure',
  shortcut: 'm',
  cursor: 'crosshair',
  Overlay,
  onDown(event) {
    const { from, running } = tape.getState()
    if (running && from) {
      tape.setState({ to: snapped(event, from), pointer: undefined, running: false })
    } else {
      const point = snapped(event)
      tape.setState({ from: point, to: point, pointer: undefined, running: true })
    }
  },
  onMove(event) {
    const { from, running } = tape.getState()
    if (running && from) tape.setState({ to: snapped(event, from) })
    else tape.setState({ pointer: snapped(event) })
  },
  onUp(event) {
    const { from, to, running } = tape.getState()
    // A drag ends here; a click leaves the tape running until the next one.
    if (running && from && to && distance(from, to) > SNAP_PIXELS * event.mmPerPixel) {
      tape.setState({ running: false })
    }
  },
  onKey({ key }) {
    if (key !== 'Escape' || !tape.getState().from) return false
    clear()
    return true
  },
  onCancel: clear,
}
