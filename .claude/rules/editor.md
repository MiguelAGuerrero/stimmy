---
paths:
  - "web/*.ts"
  - "web/ui/**"
  - "web/index.html"
  - "docs/mockups/**"
---

# The editor

What the owner decided, with the step it was decided in.

## Words and help

- No explanatory text (191): no hints, instructions or descriptions; make the control self-evident instead. No guide to how a scene is played, a tooltip included: finding out is the novelty of it. Names, values, errors, warnings of loss and aria labels stay; a tooltip is a short name.
- The exception is a view with nothing in it, which says so in a few words over the one button that fills it (396: `emptyView`, `web/ui/empty-view.ts`). Every view that can be empty has one.
- Surface the inputs in use, never the defaults as a list. In the editor a preset instance is a device, of a kind: generator, detector, response or state machine.
- A sound's settings are its own, with sensible defaults, and travel with it from scene to scene: never show or hide them by what the scene hears.

## Where things go

- The drawer holds data: values, links and their settings. Operations are disclosed on the canvas, by what is selected, as far as possible. The column of actions at the canvas's edge is retired (287): ask where a new operation goes, never a button in the drawer. What is about layers (order, eye, blend, clip, mask, group, delete) is with the list, in the drawer (266).
- Drawers keep one fixed size: nothing chosen, opened or added changes the height, so the scene never shifts. The person picks between three heights by the grip (286, 288); a new control goes in a view of the trail and scrolls there.
- A level shows the list of what it holds and nothing else. Its views are tabs over the values they switch, under the trail (281); on a phone a tray at the drawer's foot, with no tab bar under it (404). A level that holds nothing to list opens on its values.
- The tabs shown are those of the row in the band, each opening that view of that row; with no row in the band they are the level's own (295). A view opened from a row goes back (‹) to the list the row is in (305).
- Every level keeps the general views: Transform, Appearance, Motions, States, All. A special kind only adds to them. There is no Layer view and no History view: blend and opacity are under Appearance.
- The scene shows the handles of the view open and no others (`handlesNow` in `web/main.ts`).
- A shape that holds others is a group: its own shape is a row in its list with Shape and Appearance, and the group has Transform, opacity and blend (294). In the data too (296: `apart`, `allApart` in `web/ui/layer-edits.ts`): an unseen `pivot` holds the shape and what was nested in it, each measured from the shape's edge by `around`.
- In Edit a touch on the scene chooses; with Try pressed it plays what is being edited, by itself (403).
- What can be removed has its bin on its own row in the list (405: `rowBin` in `web/ui/behaviours.ts`), with Undo.

## How it is made

- The app's own animations have three speeds and one curve (528): `web/ui/motion.ts` in code, `--quick`, `--steady`, `--slow`, `--ease`, `--go`, `--go-quick` in the styles. Never a duration of its own, and nothing travels with Reduce Motion: use `comes` and `travels`. A list of rows that can change calls `redrawn` (made again each time) or `watched` (the same elements).
- A surface held or dragged (a pad, a dial, a lane) has `touch-action: none`, never selects text (`web/ui/surfaces.ts`), and acts on pointer events, as it gets no click after a touch. A control that lives by its click keeps `manipulation`.
- Every panel, drawer and sheet scrolls by the sheet contract (`web/index.html`, "Sheets"; `web/ui/shell.ts`): `.sheet` with one `.sheet-scroll`, wide content in its own `.scroll-x`, and `reveal()` rather than `scrollIntoView`. A new one opts in with the classes, never its own overflow rules.
- The page is the phone's under 900 px wide or 500 px high (`PHONE`, `DESK`, `WIDE` in `web/room.ts`).
- The installable app is in `web/public/`. Its worker (`sw.js`) reads `dist/asset-manifest.json`, which `npm run build` writes: keep that flag. It registers only in the built site, so try it offline from a build and a static server, not `npm run dev`.
