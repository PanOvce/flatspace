import type { Action } from '@/contracts'
import { editorStore, projectStore, registries } from '@/core'

/** `mod` is Ctrl, or Cmd on a Mac. */
export function matches(shortcut: string, event: KeyboardEvent): boolean {
  const parts = shortcut.toLowerCase().split('+')
  const key = parts.pop()
  return (
    event.key.toLowerCase() === key &&
    (event.ctrlKey || event.metaKey) === parts.includes('mod') &&
    event.shiftKey === parts.includes('shift') &&
    event.altKey === parts.includes('alt')
  )
}

export const isEnabled = (action: Action) =>
  action.enabled?.(editorStore.getState(), projectStore.getState().project) ?? true

export function handleShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing) return
  if (
    event.target instanceof Element &&
    event.target.closest(
      'input, textarea, select, [contenteditable], dialog, [role=dialog], [role=alertdialog], [role=menu], [role=listbox]',
    )
  )
    return
  const action = registries.actions
    .list()
    .find(({ shortcut }) => shortcut && matches(shortcut, event))
  if (action) {
    event.preventDefault()
    if (isEnabled(action)) action.run()
    return
  }
  if (editorStore.getState().mode !== 'plan') return
  const tool = registries.tools.list().find(({ shortcut }) => shortcut && matches(shortcut, event))
  if (tool) {
    event.preventDefault()
    editorStore.setState({ toolId: tool.id })
  }
}
