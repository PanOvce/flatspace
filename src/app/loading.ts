/** Takes away the loading screen of index.html once the app is on the screen. */
export function endLoading() {
  const screen = document.getElementById('loading')
  if (!screen) return
  // From here on a fault is not a failed start any more, and the app can be used.
  screen.querySelector('#loading-failed')?.remove()
  screen.style.pointerEvents = 'none'
  const unseen = getComputedStyle(screen).opacity === '0'
  if (unseen || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    screen.remove()
    return
  }
  screen.animate({ opacity: 0 }, { duration: 250, fill: 'forwards' }).onfinish = () =>
    screen.remove()
}
