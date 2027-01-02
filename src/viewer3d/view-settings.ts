import { createStore } from 'zustand/vanilla'

/** Settings of the 3D view that no other module needs. */
export const viewSettings = createStore(() => ({
  /** Millimetres per second. */
  speed: 2200,
  /** The mouse turns the view without a button held. */
  mouseLook: false,
}))
