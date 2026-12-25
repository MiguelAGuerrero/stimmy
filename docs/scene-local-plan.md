# Components and formulas local to a scene

A scene has components and formulas of its own, used anywhere in it and seen in no other scene. What is worth having elsewhere is published to the library. The owner: "the singer shouldn't be accessible throughout the app, but it's certainly reusable within the component, within the scene it was created."

Built in step 488.

## What the owner chose

- **Local first.** What is made in a scene is that scene's. Nothing goes in the library by being made.
- **Published by hand**, with what it needs.
- **A scene keeps its own copy** of what it takes from the library, and is offered the update when the library's changes. It is never changed from elsewhere. (The other ways were one shared by every scene, or a copy with no tie to the library.)

## In the data

A scene has `components` and `formulas` beside its entities (`SceneDefinition`, `src/scene/named.ts`):

```ts
components: { singer: SINGER }
formulas: { sway: { params: ["x"], body: "wave(x * 3)" }, near: { params: [], body: "tap.x * 2" } }
```

- **The scene runs on its own registry**, the library with its names laid over it (`registryOf`). A component of the scene shadows the library's of the same key.
- **A formula is put in where it is called**, so it costs nothing and can read what the place it is in can. Formulas may call one another, not themselves, and are read inside the scene's components too.
- **One that takes nothing is a value**: a link and a state's arrow read it as an input, `"formula near"` (`formulaRef`).
- **A copy remembers the library's as it was taken** (`took`, a print of it). Another print there now is an update; the scene's own changed since is something to publish (`componentStanding`, `formulaStanding`, `web/named.ts`).

The library is on the device: components (`web/parts.ts`) and formulas (`web/kept-formulas.ts`). A component published brings the components inside it and the formulas they call. One brought only that way is kept, not offered (`carried`), and goes with the last that needs it.

## In the editor

- **The scene's menu** lists This scene's components and Library components. ＋ New component makes one of the scene's.
- **Publish** and **Update** are on a component's row, only while there is something to do, and beside Done on a component's own page.
- **Formulas** are in a value's formula view: the scene's first, each written in place, with Publish or Update; then the library's, pressed to put one in. One in use is not removed or renamed: it says where it is used.
- Formulas that take nothing are in the tray of what can be linked, and in the arrows' **Formulas** view.
- Every change to a scene is a step to undo. Publishing changes the library, and is not.

## Scenes from before

- A scene kept on the device is given copies of the library's components it uses, once, as it is first read. It looks and plays the same.
- A scene's file has its components and formulas in it. Older files are read, and theirs become the scene's.
- **The Singer** is Choir's (`web/scenes/singer.ts`), and in no list elsewhere. A scene or a component that used it has its own copy.
- Functions written on a group still work, and are listed first. New ones are the scene's.

## Not built

1. Motions of one's own are still the whole app's (`web/library.ts`).
2. A group that is already in a scene has no button to save it as a component: that action has had no place since the column was retired (step 287). Proposed: on the group's row, where a shape has its folder, and named there. The whole journey, playable: `docs/mockups/save-publish-update.html`.
3. The library's and the scene's differ in both ways at once (each changed since): publishing asks first, and updating replaces the scene's. Nothing merges them.
4. A library shared between devices or people.
