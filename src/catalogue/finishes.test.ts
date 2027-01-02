import { expect, it } from 'vitest'
import { paint, paintedPart } from '@/core'
import { CANVAS, currentFinish, startUse } from './finishes'

const part = { id: 'body', label: '', color: '#8b9a8c', finish: CANVAS }

it('gives old untouched parts the new material in the same colour', () => {
  expect(startUse(part)).toEqual({ materialId: 'materials.canvas', tint: '#8b9a8c' })
  expect(currentFinish(paintedPart('#8B9A8C'), part)).toEqual({
    kind: 'replace',
    use: startUse(part),
  })
})
it('leaves everything that somebody chose as it is', () => {
  const chosen = [
    paintedPart('#112233'),
    { kind: 'replace' as const, use: { ...paint('#8b9a8c'), glossiness: 0.9 } },
    { kind: 'tint' as const, color: '#8b9a8c' },
    undefined,
  ]
  for (const finish of chosen) expect(currentFinish(finish, part)).toBe(finish)
})
