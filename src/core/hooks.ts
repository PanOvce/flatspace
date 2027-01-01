import { useStore } from 'zustand'
import type { EditorState, Level, Project, Selection } from '@/contracts'
import { editorStore } from './editor-store'
import { activeLevel } from './level'
import { type ProjectState, projectStore } from './project-store'

/**
 * Selectors must return something that already exists in the state. Building a new object or array
 * in one makes React render forever; use `useMemo` on the result instead.
 */
export const useProject = <T>(selector: (project: Project) => T): T =>
  useStore(projectStore, (state) => selector(state.project))

export const useLevel = (): Level => useProject(activeLevel)

export const useHistory = <T>(selector: (state: ProjectState) => T): T =>
  useStore(projectStore, selector)

export const useEditor = <T>(selector: (state: EditorState) => T): T =>
  useStore(editorStore, selector)

export const useIsSelected = (kind: Selection['kind'], id: string): boolean =>
  useEditor((state) => state.selection.some((entry) => entry.kind === kind && entry.id === id))
