import { ProjectFormatError } from '@/core'

/** The project was saved by someone else since this tab read it. Nothing was overwritten. */
export class ConflictError extends Error {
  constructor(id: string) {
    super(`Project ${id} was changed in another tab`)
    this.name = 'ConflictError'
  }
}

/** A `.flatspace` file that can't be read. */
export class ProjectFileError extends Error {
  constructor(
    readonly reason: 'foreign' | 'damaged' | 'newer-version' | 'too-large',
    detail: string,
  ) {
    super(`Can't use the project file (${reason}): ${detail}`)
    this.name = 'ProjectFileError'
  }
}

/** The 3D view isn't ready, or the browser made no picture of it. */
export class PictureError extends Error {
  constructor(cause: unknown) {
    super('No picture of the 3D view', { cause })
    this.name = 'PictureError'
  }
}

export type Problem = 'full' | 'failed'

/** Dexie wraps the browser's own error, sometimes more than once. */
export function problemOf(error: unknown): Problem {
  for (let at = error; at instanceof Object; at = (at as { inner?: unknown }).inner) {
    if ((at as { name?: unknown }).name === 'QuotaExceededError') return 'full'
  }
  return 'failed'
}

/** The translation key that explains an error to the user. */
export function explain(error: unknown): string {
  if (error instanceof ProjectFileError) return `storage:file.${error.reason}`
  if (error instanceof ProjectFormatError) return `storage:project.${error.reason}`
  if (error instanceof PictureError) return 'storage:pngFailed'
  return `storage:problem.${problemOf(error)}`
}
