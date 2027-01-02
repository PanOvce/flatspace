import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { projectSchema } from '@/contracts'
import { activeLevel } from '@/core'
import { starter, templates } from './templates'

beforeAll(loadModules)
it.each(templates)('creates a valid independent %s project', (key) => {
  const project = projectSchema.parse(starter('Home', key))
  const level = activeLevel(project)
  expect(Object.keys(level.rooms)).toHaveLength(key === 'rectangle' ? 1 : 2)
  expect(Object.keys(level.openings)).toHaveLength(key === 'rectangle' ? 0 : 4)
  expect(starter('Home', key).id).not.toBe(project.id)
})
