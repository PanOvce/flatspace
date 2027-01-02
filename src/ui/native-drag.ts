/**
 * Two things that WebKit does differently when the browser itself drags something. Without this,
 * clicks and drags in the plan and the 3D view get lost there.
 */
export function tameNativeDrag() {
  let dropped = false
  const started = (event: DragEvent) => {
    // A second quick press selects text somewhere on the page, and WebKit then drags that text
    // instead of reporting where the pointer goes. In the views, the app does all dragging itself.
    const { target } = event
    const element = target instanceof Element ? target : (target as Node | null)?.parentElement
    if (element?.closest('main, [role=application]')) event.preventDefault()
  }
  const ended = () => {
    dropped = true
  }
  const pressed = () => {
    dropped = false
  }
  const moved = (event: PointerEvent) => {
    // After a drop WebKit still thinks that the button is held, and reports the next press as a
    // movement: the first click after adding an item from the list would do nothing. A real
    // movement has button -1, unless a button changed while another one was held.
    if (!dropped || event.button !== 0) return
    dropped = false
    event.stopImmediatePropagation()
    event.target?.dispatchEvent(new PointerEvent('pointerdown', event))
  }
  const events = new AbortController()
  const options = { capture: true, signal: events.signal }
  window.addEventListener('dragstart', started, options)
  window.addEventListener('dragend', ended, options)
  window.addEventListener('pointerdown', pressed, options)
  window.addEventListener('pointermove', moved, options)
  return () => events.abort()
}
