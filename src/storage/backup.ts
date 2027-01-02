/** Protection against the browser clearing its data: persistent storage and exported files. */
import type { Id } from '@/contracts'
import { editorStore } from '@/core'
import { firstTimeThisWeek } from './browser-store'

/** By then it is a real project, so a question from the browser makes sense. */
const ASK_AFTER_SAVES = 20
/** Saves without a new file before the reminder. About an evening of work (a guess). */
export const REMIND_AFTER_CHANGES = 150

/** True when the browser promised not to clear the data by itself. */
export async function isKept(): Promise<boolean> {
  try {
    return (await globalThis.navigator?.storage?.persisted?.()) ?? false
  } catch {
    return false
  }
}

/** Firefox asks the user, other browsers decide by themselves and may agree later. */
export async function askToKeepData(saves = ASK_AFTER_SAVES): Promise<void> {
  if (saves < ASK_AFTER_SAVES || !globalThis.navigator?.storage?.persist) return
  try {
    if (!(await isKept()) && firstTimeThisWeek('persist')) await navigator.storage.persist()
  } catch (error) {
    console.warn('Persistent storage is not available', error)
  }
}

export function remindToExport(id: Id, changes: number) {
  if (changes < REMIND_AFTER_CHANGES || editorStore.getState().notice) return
  if (firstTimeThisWeek(`export.${id}`)) editorStore.setState({ notice: 'storage:backup.remind' })
}
