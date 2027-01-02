import { createStore } from 'zustand/vanilla'
import { editorStore } from '@/core'
import { adjusting } from './picture-size'

type Which = 'import' | 'rescale'
type State = {
  /** Loaded when they are first needed. */
  loaded?: typeof import('./ImportDialog')
  open?: Which
  show(which: Which): Promise<void>
  close(): void
}

/** Which dialog is open. The panel shows it, but the start screen can open it too. */
export const dialogs = createStore<State>((set) => ({
  async show(which) {
    adjusting.setState({ on: false })
    try {
      set({ loaded: await import('./ImportDialog'), open: which })
    } catch (error) {
      console.error(error)
      editorStore.setState({ notice: 'plan-import:problems.offline' })
    }
  },
  close: () => set({ open: undefined }),
}))
