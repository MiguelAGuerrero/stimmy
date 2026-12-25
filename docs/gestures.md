# Gestures: what a hand can do, and what it cannot yet

Tried by touch on an emulated iPhone 13 (step 471). A gesture on the scene in Play is an input (`web/bindings.ts`, `web/vocabulary.ts`); one in Edit does something to the editor.

## There

| Gesture | In Play | In Edit, on the scene |
|---|---|---|
| Tap | `hit`, with where it lands | chooses, a level further in each time |
| Hold | `note` | on a group's copy, picks several |
| Drag | `drag`, across, up and speed; `finger` anywhere | moves what is chosen; the view with Pan on |
| Flick | `flick`, as strong as it was fast, across and up; `flies off` goes with it (step 473) | |
| Two fingers, apart or together | `pinch`, on one thing (every scene, step 471) | zooms and moves the view (step 471); begun on the shape chosen, sizes and turns it |
| Two fingers, round | `twist`, the same | on the shape chosen, turns it |
| On a sound's wave | | two fingers zoom it (step 471); one scrolls or edits |
| Swipe | the strip goes between scenes | the drawer goes between views |

## Not there, what would matter most first

1. **Double tap**: two taps are two taps. In Play an input of its own; in Edit, on nothing, the view reset.
2. **Two-finger tap to undo**, three to redo, as drawing apps have it. Undo is only a button.
3. **Pinch across things**: both fingers must be on one entity, so two small things cannot be drawn together.
4. **Rub**: back and forth in one place, as a level. It suits what the app is for.
5. **Pinch on the other waves and boards**: a voice's wave, the sequence editor and the Graph do not zoom by it.
6. **Pinch by trackpad or mouse in Play**: only fingers give it.
7. **Tilt and shake** of the phone. iOS asks leave first.
8. **How hard**: `pressure` is an input no finger gives. An iPhone's screen does not tell it; a pen does.

`pinch` and `twist` are heard by every scene, but of the built-in ones only Morph and Confluence answer them.
