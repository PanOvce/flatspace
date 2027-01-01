import { describe, expect, it } from 'vitest'
import { parseProject } from '@/core'
import { samples } from './index'

describe.each(Object.entries(samples))('sample %s', (_, create) => {
  it('is a valid project', () => {
    expect(() => parseProject(create())).not.toThrow()
  })

  it('has openings that fit in their walls without overlapping', () => {
    for (const level of create().levels) {
      for (const [wallId, wall] of Object.entries(level.walls)) {
        const a = level.nodes[wall.from]
        const b = level.nodes[wall.to]
        let end = 0
        Object.values(level.openings)
          .filter((opening) => opening.wallId === wallId)
          .sort((p, q) => p.offset - q.offset)
          .forEach((opening) => {
            expect(opening.offset).toBeGreaterThanOrEqual(end)
            end = opening.offset + opening.width
          })
        expect(end).toBeLessThanOrEqual(Math.hypot(a!.x - b!.x, a!.y - b!.y))
      }
    }
  })
})
