# Interface design

Decided by the owner on 2027-01-02.

## Principle

The flat is the colourful part, not the interface. Panels, fields, text and the background of the plan are plain grey, so that they never compete with the colours people choose for their flat. Sage marks only:

- the app icon,
- the Plan / 3D switch and the active drawing tool,
- what is selected,
- the one button to press next.

Everything else that is switched on is grey (`<Button active>`).

Red-brown (`danger`) is only for mistakes, warnings and deleting. There is one palette, and no setting to change it.

## Rules

- **Colours** are defined in [`src/app/styles.css`](../src/app/styles.css). Use them as classes (`bg-fill`, `text-dim`) or, in drawings, as `var(--color-accent)`. A test rejects other colour classes. Colours of the flat itself (materials, furniture, 3D) are not part of this.
- **The plan** has a plain background. The grid is there only while a tool is active.
- **Controls** come from `@/ui/controls`: `Button`, `Dialog`, `Input`, `Select` and `Icon`. Checkboxes, sliders and file fields are plain `<input>`s and get their look from `styles.css`.
- **One main button** per panel or dialog: `<Button look="main">`. `look="danger"` is for deleting something for good.
- **Icons** are drawn in [`Icon.tsx`](../src/ui/controls/Icon.tsx), in a 24 x 24 box with lines of one width. No text characters as icons. A button with only an icon needs an `aria-label`.
- **Typeface:** Figtree, bundled with the app, so nothing is loaded from other sites.

## Layout

All panels float over the plan or the 3D view, which fill the whole page and never move or change size.

| Place | Contents | `place` of a panel |
|---|---|---|
| Top bar | Projects, Plan / 3D, undo, help | `project` |
| Left, **Build** | Drawing tools, tracing a picture, rooms, new walls | `build` |
| Left, **Furnish** | Furniture, kitchen, lamps, decor, own models | `furnish`, with a `shelf` |
| Right | Only settings of what is selected. Not there when nothing is | `selection` |
| Bar of the 3D view | Walk / Fly, light, camera, quality | `scene` |

- A panel says in its `module.ts` where it belongs. Settings that don't belong to the selected thing never go on the right.
- **Narrow screens** (below 960 px): the tools are a strip below the top bar, the two tabs are in the lower right corner, and of the selection only its name is shown until **Edit** is pressed. That way the thing can still be seen and dragged.
- The widths in `src/ui/shell.css`, `useNarrow` in `src/ui/panels.tsx` and the margins in `src/editor2d/plan-view.ts` belong together.

## Starting and moving

- **While the app or the 3D view loads**, the app icon draws itself ([`loading.svg`](../assets/loading.svg)), or stands still for people who want less motion. A short wait shows nothing.
- **An empty flat** shows the ways to start in the middle of the page, in the plan and in 3D. Modules add theirs to the `starts` registry. A way with a `Picture` is shown as a ready-made flat. They all change the open project, so undo brings the choice back.
- **A picture without walls** has a bar that offers to find or draw the walls.
- **3D opens in a furnished room**, looking at the furniture and a window, not at a wall.
- **In 3D a drag turns the camera**, unless it starts on an item that was selected before. That is the same for mouse, pen and finger. The pointer shows the difference.
