import { expect, it } from 'vitest'
import { projectSchema } from '@/contracts'
import { emptyProject } from './defaults'
import { activeLevel } from './level'

it('preserves a detached surface model and accepts older model sources', () => {
  const project = emptyProject('Models')
  const items = activeLevel(project).items
  const model = {
    source: { kind: 'model', assetId: 'lamp' } as const,
    position: { x: 0, y: 0, z: 0 },
    rotationY: 0,
    size: { x: 100, y: 200, z: 100 },
    parts: {},
  }
  items.legacy = model
  items.current = { ...model, source: { ...model.source, mount: 'surface' } }
  expect(activeLevel(projectSchema.parse(project)).items).toEqual(items)
})
