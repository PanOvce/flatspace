/**
 * Moves by holding the same keys as on a keyboard. The 3D view then does the rest, so speed, walls
 * and furniture count for fingers too, and nothing of it has to be repeated here.
 */
const held = new Map<string, Set<string>>()
const down = () => new Set([...held.values()].flatMap((codes) => [...codes]))

/** Each `source`, such as the pad, holds its own keys. An empty list releases them. */
export function hold(source: string, codes: readonly string[]) {
  const before = down()
  held.set(source, new Set(codes))
  const after = down()
  // Without a `key`, so that it can't be taken for a shortcut.
  const send = (type: string, code: string) =>
    window.dispatchEvent(new KeyboardEvent(type, { code }))
  for (const code of before) if (!after.has(code)) send('keyup', code)
  for (const code of after) if (!before.has(code)) send('keydown', code)
}

export function releaseAll() {
  for (const source of held.keys()) hold(source, [])
}
