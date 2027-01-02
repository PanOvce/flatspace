/**
 * Lists that modules add themselves to, so that no shared file has to change.
 * Ids are `<module>.<name>`. `label` is a translation key with namespace: `<module>:<key>`.
 */
import type { ComponentType } from 'react'
import type { EditorState, Mode, Selection } from './editor'
import type { Item, Level, Point, Project, Vec3 } from './project'
import type { Mount, SnapResult } from './services'

export type Entry = { id: string; order?: number }

export type PlanPointerEvent = {
  /** Exact pointer position. */
  point: Point
  snap: SnapResult
  target?: Selection
  /** Millimetres per screen pixel at the current zoom. */
  mmPerPixel: number
  shift: boolean
  alt: boolean
}

/** A tool of the 2D editor. Only the left mouse button reaches it. */
export type Tool = Entry & {
  label: string
  /** A single `KeyboardEvent.key`, lower case. Works in plan mode. */
  shortcut?: string
  /** A name from `src/ui/controls/Icon.tsx`. */
  icon?: string
  cursor?: string
  onDown?(event: PlanPointerEvent): void
  onMove?(event: PlanPointerEvent): void
  onUp?(event: PlanPointerEvent): void
  /** Returns true if it used the key. */
  onKey?(event: KeyboardEvent): boolean
  /** Escape, or another tool was chosen. Must undo anything unfinished. */
  onCancel?(): void
  /** SVG drawn on top of the plan while the tool is active. */
  Overlay?: ComponentType<PlanLayerProps>
}

export type PlanLayerProps = { mmPerPixel: number }

/** SVG in plan millimetres. Mark clickable elements with `selectable()` from `@/core`. */
export type PlanLayer = Entry & { Layer: ComponentType<PlanLayerProps> }

/** Objects in the 3D scene, in metres. Lower `order` is mounted first. */
export type SceneLayer = Entry & { Layer: ComponentType }

/** Fills the page below the toolbars. Shown in the modes it lists. */
export type View = Entry & { modes: Mode[]; View: ComponentType }

/**
 * Where a panel is shown.
 * - `build`, `furnish`: the tabs on the left. What people add to the flat.
 * - `selection`: on the right, only while something is selected. Settings of that thing and nothing else.
 * - `scene`: a button in the bar of the 3D view that opens the panel.
 * - `project`: under the project's name in the top bar.
 */
export type PanelPlace = 'build' | 'furnish' | 'selection' | 'scene' | 'project'

/** The groups of the Furnish tab, in the order shown. */
export const SHELVES = ['furniture', 'kitchen', 'lamps', 'decor', 'models'] as const
export type Shelf = (typeof SHELVES)[number]

export type Panel = Entry & {
  label: string
  place: PanelPlace
  /** Where it belongs in the Furnish tab. `furniture` if it is missing. */
  shelf?: Shelf
  /** For `scene`: a name from `src/ui/controls/Icon.tsx`. */
  icon?: string
  visible?(editor: EditorState, project: Project): boolean
  Panel: ComponentType
}

/** Lies over the page in every mode, such as a message during a drag. Places itself. */
export type Overlay = Entry & { Overlay: ComponentType }

/** A way to begin, offered while the flat is empty. */
export type Start = Entry & {
  label: string
  /** A short explanation below the label. */
  text?: string
  /** A name from `src/ui/controls/Icon.tsx`. */
  icon?: string
  /** A small drawing instead of the icon. */
  Picture?: ComponentType
  /** The plan is shown before this runs. `title` is the translated label. */
  run(title: string): void
}

export type Action = Entry & {
  label: string
  /** Such as `mod+z`, where mod is Ctrl, or Cmd on a Mac. */
  shortcut?: string
  /** Where its button is shown. Without it, it is only a shortcut. */
  bar?: 'top'
  enabled?(editor: EditorState, project: Project): boolean
  run(): void
}

export type ItemViewProps = { item: Item; selected: boolean }

export type ItemType = Entry & {
  label: string
  category: string
  mount: Mount
  size: Vec3
  /**
   * Parts that can be coloured, in the order shown to the user. `color` is the colour of a part
   * that has no saved finish.
   */
  parts: { id: string; label: string; color?: string }[]
  /** Lamps: where the light is relative to the item's origin, its colour and brightness. */
  light?: { position: Vec3; color: string; lumens: number }
  /** False for items without a body, such as rugs, which people walk over. */
  solid: boolean
  /** In metres, standing at the origin and filling `item.size`. */
  Model: ComponentType<ItemViewProps>
  /** In millimetres, centred on the origin. Missing: a rectangle. */
  Symbol?: ComponentType<ItemViewProps>
}

export type MaterialDefinition = Entry & {
  label: string
  category: string
  color: string
  glossiness: number
  /** Real width of one repeat in millimetres. */
  tileSize: number
  /** Files in `public/`, without a leading slash. */
  maps?: { color?: string; normal?: string; roughness?: string }
}

/**
 * Runs after every edit and inside the same undo step, to keep the level consistent: rooms that
 * follow walls, items that follow what they hang on. Lower `order` runs first.
 */
export type Normalizer = Entry & {
  /** Read `after` and `before`, write to `draft`. Return early if nothing relevant changed. */
  run(draft: Level, context: { before: Level; after: Level; project: Project }): void
}

export type RegistryTypes = {
  tools: Tool
  planLayers: PlanLayer
  sceneLayers: SceneLayer
  views: View
  panels: Panel
  overlays: Overlay
  starts: Start
  actions: Action
  itemTypes: ItemType
  materials: MaterialDefinition
  normalizers: Normalizer
}

export type Registry<T extends Entry> = {
  /** Throws if the id is taken. Returns a function that removes the entry. */
  add(entry: T): () => void
  get(id: string): T | undefined
  /** Sorted by `order`, then by id. The same array until something changes. */
  list(): readonly T[]
  subscribe(listener: () => void): () => void
}

export type Registries = { [K in keyof RegistryTypes]: Registry<RegistryTypes[K]> }
