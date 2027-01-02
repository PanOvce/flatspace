import type { Level, Project } from '@/contracts'
import { createProjectStore, emptyProject } from '@/core'
import { studio, twoRooms } from './template-flats'
import { kit } from './template-kit'

export const templates = ['rectangle', 'studio', 'twoRooms'] as const
export type Template = (typeof templates)[number]

/** Four walls and nothing else, to start from scratch. */
function rectangle(level: Level, project: Pick<Project, 'defaults'>) {
  const flat = kit(level, project, { a: [0, 0], b: [5000, 0], c: [5000, 4000], d: [0, 4000] })
  flat.walls('a-b', 'b-c', 'c-d', 'd-a')
}

const draws = { rectangle, studio, twoRooms }

/** Draws the template on an empty level. */
export const draw = (
  level: Level,
  project: Pick<Project, 'defaults' | 'northAngle'>,
  template: Template,
) => draws[template](level, project)

export function starter(name: string, template: Template) {
  const store = createProjectStore(emptyProject(name))
  store.edit('storage:template', (level, project) => draw(level, project, template))
  return store.getState().project
}
