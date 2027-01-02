/**
 * A page that is being closed may not finish writing to the database. It also puts its last
 * changes in `localStorage`, which is written at once, and the next start stores them properly.
 */
import type { Id, Project } from '@/contracts'
import { parseProject } from '@/core'
import { noteKeys, readNote, writeNote } from './browser-store'
import { continueFrom, knownStamp, stopContinuing, writeOrCopy } from './records'

const PREFIX = 'flatspace.rescue.'

export function keepForNextStart(project: Project): boolean {
  const note = JSON.stringify({ stamp: knownStamp(project.id), project })
  return writeNote('localStorage', PREFIX + project.id, note)
}

export const dropRescued = (id: Id) => void writeNote('localStorage', PREFIX + id, null)

/** Everything that waits to be stored, as text. */
export const rescuedTexts = () =>
  noteKeys('localStorage', PREFIX).map((key) => readNote('localStorage', key) ?? '')

/** What can't be stored now stays for the next start. */
export async function storeRescued(): Promise<void> {
  for (const key of noteKeys('localStorage', PREFIX)) {
    try {
      const { stamp, project } = JSON.parse(readNote('localStorage', key) ?? '')
      const checked = parseProject(project)
      continueFrom(checked, stamp)
      await writeOrCopy(checked)
      writeNote('localStorage', key, null)
    } catch (error) {
      console.error('The last changes could not be stored yet', error)
    } finally {
      stopContinuing()
    }
  }
}
