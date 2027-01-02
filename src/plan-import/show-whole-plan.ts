import { registries } from '@/core'

const PATIENCE_MS = 10_000

/**
 * Zooms the plan to fit a new picture. The editor counts the picture only once it has loaded it,
 * and doesn't say when that is, so this waits until the picture is on the page.
 */
export function showWholePlan() {
  const drawn = document.querySelector('svg image')
  const before = drawn?.getAttribute('href')
  const until = performance.now() + PATIENCE_MS
  const look = () => {
    const href = document.querySelector('svg image')?.getAttribute('href')
    if (href && href !== before) {
      // One frame later the editor knows the corners.
      requestAnimationFrame(() => registries.actions.get('editor2d.fit')?.run())
    } else if (performance.now() < until) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}
