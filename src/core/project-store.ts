/**
 * The project and its undo history. Every change goes through `edit` or a gesture.
 *
 * History keeps whole projects, not patches: Immer shares everything that didn't change, so an
 * entry costs about as much as a patch and can't be applied wrongly.
 */
import { produce } from 'immer'
import { createStore } from 'zustand/vanilla'
import type { Level, Project, Registry } from '@/contracts'
import type { Normalizer } from '@/contracts/registries'
import { emptyProject } from './defaults'
import { activeLevel, pruneLevel } from './level'
import { registries } from './registries'

type Recipe = (level: Level, project: Project) => void
type Step = { label: string; project: Project; mergeKey?: string; time: number }

export type ProjectState = {
  project: Project
  past: readonly Step[]
  future: readonly Step[]
  /** True while a gesture is running; the project then isn't final yet. */
  busy: boolean
}

export type Gesture = {
  /** Applies the recipe to the project as it was at the START of the gesture. */
  update(recipe: Recipe): void
  commit(): void
  cancel(): void
}

const HISTORY_LIMIT = 200
const MERGE_WINDOW_MS = 1000

export function createProjectStore(
  initial: Project = emptyProject(),
  normalizers: Pick<Registry<Normalizer>, 'list'> = registries.normalizers,
) {
  const store = createStore<ProjectState>(() => ({
    project: initial,
    past: [],
    future: [],
    busy: false,
  }))
  let gesture: { base: Project; label: string } | null = null

  function apply(base: Project, recipe: Recipe): Project {
    let next = produce(base, (draft) => {
      recipe(activeLevel(draft), draft)
      pruneLevel(activeLevel(draft))
    })
    if (next === base) return base
    for (const normalizer of normalizers.list()) {
      const after = next
      next = produce(after, (draft) =>
        normalizer.run(activeLevel(draft), {
          before: activeLevel(base),
          after: activeLevel(after),
          project: after,
        }),
      )
    }
    // A normalizer can delete things too, such as the room a lamp hangs in.
    return produce(next, (draft) => pruneLevel(activeLevel(draft)))
  }

  function record(before: Project, after: Project, label: string, mergeKey?: string) {
    if (after === before) {
      store.setState({ project: after, busy: false })
      return
    }
    const { past } = store.getState()
    const last = past.at(-1)
    const time = Date.now()
    const merge =
      mergeKey !== undefined && last?.mergeKey === mergeKey && time - last.time < MERGE_WINDOW_MS
    const step: Step = merge ? { ...last, time } : { label, project: before, mergeKey, time }
    store.setState({
      project: after,
      past: [...(merge ? past.slice(0, -1) : past), step].slice(-HISTORY_LIMIT),
      future: [],
      busy: false,
    })
  }

  function finishGesture(keep: boolean) {
    if (!gesture) return
    const { base, label } = gesture
    gesture = null
    record(base, keep ? store.getState().project : base, label)
  }

  function travel(from: 'past' | 'future', to: 'past' | 'future') {
    finishGesture(false)
    const state = store.getState()
    const step = state[from].at(-1)
    if (!step) return
    store.setState({
      project: step.project,
      [from]: state[from].slice(0, -1),
      [to]: [...state[to], { label: step.label, project: state.project, time: 0 }],
    })
  }

  return {
    getState: store.getState,
    getInitialState: store.getInitialState,
    subscribe: store.subscribe,

    /**
     * One undoable change. `label` is a translation key. Edits with the same `mergeKey` in quick
     * succession, such as from a colour picker, become one undo step.
     */
    edit(label: string, recipe: Recipe, options: { mergeKey?: string } = {}) {
      finishGesture(true)
      const before = store.getState().project
      record(before, apply(before, recipe), label, options.mergeKey)
    },

    /** A drag: many updates, one undo step. Starting another one commits the first. */
    beginGesture(label: string): Gesture {
      finishGesture(true)
      const mine = { base: store.getState().project, label }
      gesture = mine
      store.setState({ busy: true })
      return {
        update(recipe) {
          if (gesture === mine) store.setState({ project: apply(mine.base, recipe) })
        },
        commit: () => gesture === mine && finishGesture(true),
        cancel: () => gesture === mine && finishGesture(false),
      }
    },

    undo: () => travel('past', 'future'),
    redo: () => travel('future', 'past'),

    /** Opens another project and forgets the history. */
    load(project: Project) {
      gesture = null
      store.setState({ project, past: [], future: [], busy: false })
    },
  }
}

export const projectStore = createProjectStore()
