import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import type { Id, Level, Point, Side } from '@/contracts'
import { projectStore, service, useLevel, useProject } from '@/core'
import { interaction } from '../interaction'
import { distance, unit } from '../math'
import {
  type End,
  innerWall,
  type Moves,
  moveCorners,
  openSide,
  resizeInnerWall,
  stretchWall,
} from '../walls'
import { DeleteButton, Fields, LengthField, shared } from './fields'
import { useSelectedIds } from './selected'

const MIN_LENGTH = 50
const MAX_THICKNESS = 2000
const LOW_WALL = 1100

/** What people call this end when they look at the plan. */
export function endName(direction: Point, end: End): 'left' | 'right' | 'top' | 'bottom' {
  const sign = end === 'to' ? 1 : -1
  const [x, y] = [direction.x * sign, direction.y * sign]
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? 'right' : 'left'
  return y > 0 ? 'bottom' : 'top'
}

function LengthFields({ id }: { id: Id }) {
  const { t } = useTranslation()
  const name = useId()
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const movingEnd = useStore(interaction, (state) => state.movingEnd)
  const shapes = service('geometry').wallShapes(level, defaults)
  const shape = shapes[id]
  if (!shape) return null
  const { ends } = shape
  const direction = unit(...ends)
  const outward = movingEnd === 'to' ? direction : { x: -direction.x, y: -direction.y }
  const move = (moves: Moves) =>
    projectStore.edit('editor2d:edits.length', (draft) => moveCorners(draft, moves))
  const roomName = (side: Side) => {
    const rooms = Object.values(level.rooms)
    const index = rooms.findIndex(({ wallSides }) =>
      wallSides.some((entry) => entry.wallId === id && entry.side === side),
    )
    return rooms[index]?.name || t('editor2d:roomName', { number: index + 1 })
  }
  const inside = (['left', 'right'] as const).map((side) => ({
    side,
    inner: innerWall(level, shapes, id, side),
  }))
  /** The same lengths as the plan shows come first: what a tape measure says. */
  const measured = distance(...openSide(shape))
  return (
    <>
      {inside.every(({ inner }) => !inner) && (
        <LengthField
          label={t('editor2d:fields.length')}
          value={measured}
          min={MIN_LENGTH}
          onSave={(length) => move(stretchWall(level, id, movingEnd, length - measured))}
        />
      )}
      {inside.map(
        ({ side, inner }) =>
          inner && (
            <LengthField
              key={side}
              label={t('editor2d:fields.lengthInside', { room: roomName(side) })}
              value={inner.length}
              min={MIN_LENGTH}
              onSave={(length) => move(resizeInnerWall(level, inner, outward, length))}
            />
          ),
      )}
      <LengthField
        label={t('editor2d:fields.lengthCentre')}
        value={distance(...ends)}
        min={MIN_LENGTH}
        onSave={(length) => move(stretchWall(level, id, movingEnd, length - distance(...ends)))}
      />
      <fieldset className="flex items-center gap-3">
        <legend className="float-left">{t('editor2d:fields.movingEnd')}</legend>
        {(['from', 'to'] as const).map((end) => (
          <label key={end} className="flex items-center gap-1">
            <input
              type="radio"
              name={name}
              checked={movingEnd === end}
              onChange={() => interaction.setState({ movingEnd: end })}
            />
            {t(`editor2d:ends.${endName(direction, end)}`)}
          </label>
        ))}
      </fieldset>
    </>
  )
}

export function WallPanel() {
  const { t } = useTranslation()
  const ids = useSelectedIds('wall')
  const level = useLevel()
  const walls = ids.flatMap((id) => level.walls[id] ?? [])
  const [first] = ids
  if (!first) return null
  const edit = (recipe: (wall: Level['walls'][Id]) => void) =>
    projectStore.edit('editor2d:edits.wallProperties', (draft) => {
      for (const id of ids) {
        const wall = draft.walls[id]
        if (wall) recipe(wall)
      }
    })
  const low = walls.every((wall) => wall.height !== undefined)
  return (
    <Fields key={ids.join()}>
      {ids.length === 1 && <LengthFields id={first} />}
      <LengthField
        label={t('editor2d:fields.thickness')}
        value={shared(walls.map((wall) => wall.thickness))}
        min={10}
        max={MAX_THICKNESS}
        onSave={(thickness) => edit((wall) => void Object.assign(wall, { thickness }))}
      />
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={low}
          onChange={() =>
            edit((wall) => {
              if (low) delete wall.height
              else wall.height ??= LOW_WALL
            })
          }
        />
        {t('editor2d:fields.lowWall')}
      </label>
      {low ? (
        <LengthField
          label={t('editor2d:fields.height')}
          value={shared(walls.map((wall) => wall.height))}
          min={50}
          onSave={(height) => edit((wall) => void Object.assign(wall, { height }))}
        />
      ) : (
        <p className="text-dim">{t('editor2d:fullHeight')}</p>
      )}
      <DeleteButton />
    </Fields>
  )
}
