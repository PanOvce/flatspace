import { FORMAT_VERSION, type Project, projectSchema } from '@/contracts'
import { brokenReferences } from './level'

/** Turns a project of version n into version n + 1. Add one per format change; never edit old ones. */
const upgrades: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {}

export class ProjectFormatError extends Error {
  constructor(
    readonly reason: 'newer-version' | 'damaged',
    detail: string,
  ) {
    super(`Can't open the project (${reason}): ${detail}`)
    this.name = 'ProjectFormatError'
  }
}

/** Checks data from a file or the database, and upgrades it if an older version saved it. */
export function parseProject(data: unknown): Project {
  if (typeof data !== 'object' || data === null || !('formatVersion' in data)) {
    throw new ProjectFormatError('damaged', 'no format version')
  }
  let current = data as Record<string, unknown>
  let version = Number(current.formatVersion)
  if (version > FORMAT_VERSION) {
    throw new ProjectFormatError('newer-version', `version ${version}`)
  }
  while (version < FORMAT_VERSION) {
    const upgrade = upgrades[version]
    if (!upgrade) throw new ProjectFormatError('damaged', `unknown version ${version}`)
    version += 1
    current = { ...upgrade(current), formatVersion: version }
  }
  const result = projectSchema.safeParse(current)
  if (!result.success) throw new ProjectFormatError('damaged', result.error.message)
  const broken = result.data.levels.flatMap(brokenReferences)
  if (broken.length) throw new ProjectFormatError('damaged', `missing ${broken.join(', ')}`)
  return result.data
}
