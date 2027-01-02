/** Places doors, windows and plain openings on the wall under the pointer. */
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { Opening, PlanLayerProps, PlanPointerEvent, Tool } from '@/contracts'
import { newId, projectStore, select, useLevel } from '@/core'
import { currentLevel, currentShapes, snapping } from '../current'
import { HIGHLIGHT, OpeningSymbol, onWall } from '../drawing'
import { stopsOf, useRoomSides, WallDimensions } from '../layers/dimensions'
import { findSpot, usableStretch } from '../openings'

const SIZES = {
  door: { width: 800, height: 2000, sill: 0 },
  window: { width: 1200, height: 1300, sill: 900 },
  opening: { width: 1000, height: 2100, sill: 0 },
} as const

const REACH_PIXELS = 20
/** Lowest opening that makes sense. Low walls have no space for a window. */
const MIN_HEIGHT = 300

/** The opening this tool would add here, or undefined where there is no space for one. */
export function previewOpening(
  kind: Opening['kind'],
  event: PlanPointerEvent,
): Opening | undefined {
  const level = currentLevel()
  const shapes = currentShapes()
  const { width, height, sill } = SIZES[kind]
  const spot = findSpot(level, shapes, {
    point: event.point,
    width,
    reach: REACH_PIXELS * event.mmPerPixel,
    snap: snapping(event),
  })
  const shape = spot && shapes[spot.wallId]
  if (!shape || shape.height - sill < MIN_HEIGHT) return undefined
  // Doors open towards the pointer, against the nearer end of the wall. Shift swaps the hinges.
  const nearFrom = spot.offset + width / 2 <= shape.length / 2
  const hinge = nearFrom !== event.shift ? 'left' : 'right'
  return {
    wallId: spot.wallId,
    kind,
    offset: spot.offset,
    width,
    height: Math.min(height, shape.height - sill),
    sill,
    ...(kind === 'door' && { swing: `${hinge}-${spot.side === 'left' ? 'in' : 'out'}` as const }),
    parts: {},
  }
}

/** Shared by the three tools, because only one is active at a time. */
const store = createStore<{ preview?: Opening }>(() => ({}))

function Overlay({ mmPerPixel }: PlanLayerProps) {
  const level = useLevel()
  const sidesOf = useRoomSides()
  const { preview } = useStore(store)
  const wall = preview && level.walls[preview.wallId]
  const shape = preview && currentShapes()[preview.wallId]
  if (!wall || !shape) return null
  const { offset, width } = preview
  return (
    <g pointerEvents="none" data-preview={preview.kind}>
      <g transform={onWall(...shape.ends)}>
        <OpeningSymbol
          opening={preview}
          thickness={wall.thickness}
          mmPerPixel={mmPerPixel}
          color={HIGHLIGHT}
        />
      </g>
      <WallDimensions
        shape={shape}
        thickness={wall.thickness}
        stops={stopsOf(usableStretch(shape), [{ start: offset, end: offset + width }])}
        occupied={sidesOf(preview.wallId)}
        mmPerPixel={mmPerPixel}
      />
    </g>
  )
}

export function createOpeningTool(
  kind: Opening['kind'],
  entry: Pick<Tool, 'id' | 'order' | 'label' | 'shortcut' | 'icon'>,
): Tool {
  return {
    ...entry,
    cursor: 'crosshair',
    Overlay,
    onMove: (event) => store.setState({ preview: previewOpening(kind, event) }),
    onDown(event) {
      const opening = previewOpening(kind, event)
      if (!opening) return
      const id = newId()
      projectStore.edit(`editor2d:edits.${kind}`, (level) => {
        level.openings[id] = opening
      })
      select({ kind: 'opening', id })
      store.setState({ preview: undefined })
    },
    onCancel: () => store.setState({ preview: undefined }),
  }
}
