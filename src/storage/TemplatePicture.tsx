import { useState } from 'react'
import { emptyLevel, emptyProject } from '@/core'
import { draw, type Template } from './templates'

const SPACE = 200

/** A template from above: walls with gaps for doors and windows, and what stands on the floor. */
function TemplatePicture({ template }: { template: Template }) {
  const [{ nodes, walls, openings, items }] = useState(() => {
    const level = emptyLevel()
    draw(level, emptyProject(), template)
    return level
  })
  const points = Object.values(nodes)
  const width = Math.max(...points.map(({ x }) => x)) + 2 * SPACE
  const height = Math.max(...points.map(({ y }) => y)) + 2 * SPACE
  return (
    <svg
      viewBox={`${-SPACE} ${-SPACE} ${width} ${height}`}
      aria-hidden="true"
      className="h-14 w-full"
    >
      {Object.entries(items).map(
        ([id, { position, rotationY, size }]) =>
          position.y < 50 &&
          size.y > 50 && (
            <rect
              key={id}
              transform={`translate(${position.x} ${position.z}) rotate(${-rotationY})`}
              x={-size.x / 2}
              y={-size.z / 2}
              width={size.x}
              height={size.z}
              rx="60"
              fill="var(--color-line)"
            />
          ),
      )}
      {Object.entries(walls).map(([id, { from, to }]) => {
        const [a, b] = [nodes[from], nodes[to]]
        if (!a || !b) return null
        const length = Math.hypot(b.x - a.x, b.y - a.y)
        const at = (distance: number) =>
          `${a.x + ((b.x - a.x) * distance) / length} ${a.y + ((b.y - a.y) * distance) / length}`
        return (
          <g key={id} fill="none" strokeWidth="200" strokeLinecap="square">
            <path d={`M${at(0)}L${at(length)}`} stroke="var(--color-wall)" />
            {Object.entries(openings).map(
              ([key, { wallId, offset, width: wide, kind }]) =>
                wallId === id && (
                  <path
                    key={key}
                    d={`M${at(offset)}L${at(offset + wide)}`}
                    strokeLinecap="butt"
                    strokeWidth="210"
                    stroke={kind === 'window' ? 'var(--color-glass)' : 'var(--color-fill)'}
                  />
                ),
            )}
          </g>
        )
      })}
    </svg>
  )
}

export const pictureOf = (template: Template) => () => <TemplatePicture template={template} />
