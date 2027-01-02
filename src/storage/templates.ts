import type { Level, Project } from '@/contracts'
import { createProjectStore, defaultWallFinish, emptyProject, newId } from '@/core'
export const templates = ['rectangle', 'studio', 'twoRooms'] as const
export type Template = (typeof templates)[number]

/** Draws the template on an empty level. */
export function draw(level: Level, project: Pick<Project, 'defaults'>, template: Template) {
  const width = template === 'rectangle' ? 5000 : 8000
  const height = template === 'rectangle' ? 4000 : 5500
  function node(x: number, y: number) {
    const id = newId()
    level.nodes[id] = { x, y }
    return id
  }
  function wall(from: string, to: string) {
    const id = newId()
    level.walls[id] = {
      from,
      to,
      thickness: project.defaults.wallThickness,
      left: defaultWallFinish(),
      right: defaultWallFinish(),
    }
    return id
  }
  function opening(wallId: string, offset: number, kind: 'window' | 'door') {
    level.openings[newId()] = {
      wallId,
      offset,
      kind,
      width: kind === 'door' ? 900 : 1500,
      height: kind === 'door' ? 2100 : 1300,
      sill: kind === 'door' ? 0 : 900,
      parts: {},
    }
  }
  const a = node(0, 0),
    b = node(width, 0),
    c = node(width, height),
    d = node(0, height)
  const right = template === 'studio' ? node(width, 2300) : c
  wall(b, right)
  if (right !== c) wall(right, c)
  wall(d, a)
  if (template === 'rectangle') {
    wall(a, b)
    wall(c, d)
    return
  }
  const top = node(4500, 0),
    bottom = node(4500, height)
  opening(wall(a, top), 1400, 'window')
  opening(wall(top, b), 1000, 'window')
  wall(c, bottom)
  opening(wall(bottom, d), 2500, 'door')
  if (template === 'twoRooms') opening(wall(top, bottom), 3000, 'door')
  else {
    const end = node(4500, 2300),
      corner = right
    opening(wall(top, end), 700, 'door')
    wall(end, corner)
  }
}

export function starter(name: string, template: Template) {
  const store = createProjectStore(emptyProject(name))
  store.edit('storage:template', (level, project) => draw(level, project, template))
  return store.getState().project
}
