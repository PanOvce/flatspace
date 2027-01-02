/** Every icon is drawn in a 24 x 24 box with lines of the same width. */
const PATHS = {
  select: 'M6 4l12 7-5.500 1.500L10 18z',
  wall: 'M3 7h18v10H3zM3 12h18M9 7v5M15 7v5M6 12v5M12 12v5M18 12v5',
  'low-wall': 'M3 13h18v5H3zM9 13v5M15 13v5M3 6h18',
  door: 'M5 20V5h3M5 20h14M8 5a14 14 0 0 1 11 15',
  window: 'M4 4h16v16H4zM12 4v16M4 12h16',
  opening: 'M3 8h5v8H3zM16 8h5v8h-5zM10.500 12h3',
  column: 'M8 4h8v16H8zM5 4h14M5 20h14',
  measure: 'M3 15 15 3l6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2',
  undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3',
  redo: 'm16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h3',
  help: 'M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .800-1 1.700M12 16.500v.100M12 3a9 9 0 1 0 .010 0',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  dimensions: 'M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3',
  'turn-left': 'M5 12a7 7 0 1 0 2-5M7 3v4h4',
  'turn-right': 'M19 12a7 7 0 1 1-2-5M17 3v4h-4',
  previous: 'm14 6-6 6 6 6',
  next: 'm10 6 6 6-6 6',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  open: 'm7 10 5 5 5-5',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  sun: 'M12 8a4 4 0 1 0 .010 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5',
  camera: 'M4 7h4l2-3h4l2 3h4v12H4zM12 10a3 3 0 1 0 .010 0',
  quality: 'M4 5h16v11H4zM9 20h6M12 16v4',
  sofa: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 11h3v4h12v-4h3v7H3zM5 18v2M19 18v2',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15 9h.010',
  edit: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4',
  more: 'M6 12h.010M12 12h.010M18 12h.010',
} as const

export type IconName = keyof typeof PATHS

/** Decoration only: the button around it needs an `aria-label` or a text. */
export const Icon = ({ name }: { name: IconName }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="size-4.5 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth={name === 'more' ? 2.6 : 1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={PATHS[name]} />
  </svg>
)

export const isIcon = (name: string | undefined): name is IconName => !!name && name in PATHS
