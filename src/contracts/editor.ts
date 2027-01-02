/** Editor state: never saved in the project and never part of undo. */
import type { Id, Side } from './project'

export type Mode = 'plan' | 'walk' | 'fly'
export type Quality = 'standard' | 'low'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export type Selection =
  | { kind: 'wall'; id: Id; side?: Side; zone?: number }
  | { kind: 'opening'; id: Id; part?: string }
  | { kind: 'room'; id: Id; surface?: 'floor' | 'ceiling' }
  | { kind: 'column'; id: Id }
  | { kind: 'item'; id: Id; part?: string }

export type EditorState = {
  mode: Mode
  toolId: string
  selection: Selection[]
  quality: Quality
  /** Eye height when walking, in millimetres. */
  eyeHeight: number
  /** Doors standing open, by opening id. */
  openDoors: Record<Id, boolean>
  saveStatus: SaveStatus
  /** Short message for the user: a translation key with its namespace. */
  notice: string | null
}
