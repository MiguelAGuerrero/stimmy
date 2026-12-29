# Components and formulas local to a scene

A scene has components and formulas of its own, used anywhere in it and seen in no other scene. What is worth having elsewhere is published to the library. The owner: "the singer shouldn't be accessible throughout the app, but it's certainly reusable within the component, within the scene it was created."

Built in step 488. A component's one main and its instances, step 492, below: they replaced Publish and Update from any copy.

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
- **A copy remembers the library's as it was taken** (`took`, a print of it). Another print there now is an update; the scene's own changed since is something to publish (`formulaStanding`, `web/named.ts`; a component's is told by its main, `componentStanding`).

The library is on the device: components (`web/parts.ts`) and formulas (`web/kept-formulas.ts`). A component put in it brings the components inside it and the formulas they call. One brought only that way is kept, not offered (`carried`), and goes with the last that needs it.

## In the editor

- **The scene's menu** lists This scene's components and Library components. ＋ New component makes one of the scene's.
- **＋ Library** is on a main's row, once; **Update** is on an instance's, only while the main has changed since (step 492, below).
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
2. A formula has no main: it is still published, and updated, from any scene that has it. The library's and the scene's each changed since, publishing asks first and updating replaces the scene's.
3. A library shared between devices or people.

## One main, and its instances

Built in step 492.

The owner, of Publish and Update as built: "it's kind of confusing in the sense that any scene that holds the component will broadcast changes to its own local instance rather than it being changes made on a template." Every scene's copy is the equal of every other, and any of them can be published over the library's.

Mockup, playable: `docs/mockups/main-component.html`, after [Figma](https://help.figma.com/hc/en-us/articles/360038662654-Guide-to-Components-in-Figma/): edits to a [main component](https://help.figma.com/hc/en-us/articles/360038665934-Edit-main-components) reach instances in its file at once, and in other files once published and [accepted there](https://help.figma.com/hc/en-us/articles/360039234193-Review-and-accept-library-updates); an [instance](https://help.figma.com/hc/en-us/articles/360039150733-Apply-changes-to-instances) has values of its own over it, or is [detached](https://help.figma.com/hc/en-us/articles/360038665754-Detach-an-Instance-from-the-Component).

- **One main**, in the scene it was made in: a group made a component from its row becomes it, where it is. Only there is it changed.
- **An instance** is the main with values of its own over it. Gone into, it offers This one, Main (which goes to the scene the main is in, and back) and Detach. It never publishes.
- **In the library once**, from the main's row. No publishing again after each edit, which is where it is simpler than Figma.
- **Other scenes ask first** (the owner): each shows Update on its instance and stays as it was until it is pressed.

**As built**

- **The main is a group like any other** in the scene, with `main: key` on it (`ArrangementRoot.main`). What the component is, is read from the group after every edit (`fromMains`, `web/parts.ts`), so the instances beside it follow at once, and undo takes back both.
- **An instance keeps its own values in `sets`** on its use, by the shape of the component and the property: `sets: { "lantern › shade": { "fill.h": 360 } }` (`withSets`, `src/scene/component.ts`). A value set to what the main has is no longer its own. Its row says how many it has, and each has a way back to the main's.
- **The library knows the scene** the main is in (`Part.home`), and is written again as the main changes (`shareMains`, `web/named.ts`). Main in Pond goes there, and ‹ Night comes back.
- **Detach** writes the instance's shapes and motions into the scene (`detachedAt`). It is refused, saying why, for one with values of its own by name (`knobs`), slots filled, or formulas that take nothing.
- **A main duplicated** is an instance. A main put inside something else is a plain group again, and the component stays.
- **A main whose scene is gone**, one made with ＋ New component, and those put in the library before this, are edited on a page of their own.

**Not built**: an instance's own motions, over the main's; values of one copy's own where a layout holds the instance (it is the instance's, in every copy).

## Edited where it is used

Built in step 508. The owner: "if I create a component and use it in a fill, I can't necessarily edit the component anymore. It's not very obvious how to do that."

- **Edit** is on an instance's row, and in its title in place of Main. It opens the component where it is, in a layout or by itself, with the scene around it. A band over the scene says what is edited and how many change; Done, or going anywhere else, leaves it.
- **There is still one component.** The main follows, and every instance, as each edit is made. The main may have been deleted.
- **An instance's own values** are changed from its row's views as before, and what is under the list says so: "only these 2 change". They are put away while the component is open, and come back.
- **As built** (`web/in-place.ts`): the use is put in the scene as its shapes and motions, as Detach does (`openedAt`), so the editor needs nothing of its own. The component is read back from them (`editedIn`), the main made as it is (`withMain`). What is kept, undone and shared has the use, never what is open (`folded`, in `writtenNow`).

**Goes to its main instead**, with a way back: one with voices or states; one with something in its slots; one used inside the component that is open; one whose main is in another scene, where the button says which. Voice and States are not offered while one is open.

## The inputs a component reads

Built in step 493.

A component hears the inputs of the scene it is in, by name. One read an input that only its own scene had (`inputs` on a scene) and, taken elsewhere, heard nothing.

- **They go to the library with it** (`Part.inputs`): those it reads that not every scene has, and what those are told of in turn (a tap in time, of a tap). They follow the main as it changes.
- **A scene that takes it is given those it lacks** (`givenInputs`, `web/parts.ts`), as it is added, updated or opened, for the components it holds too. One the scene has by that name stays the scene's.
- **They are not in a component's print**, so no scene is offered an update for them alone.
- **One kept in the library before this** has none written: `tap in time` and `early or late`, which every scene once had, are known still (`FORMER_INPUTS`). Another input of a scene's own is written as its main is next edited.

**Not brought**: what gives an input, where that is a route of the scene (Wind bells' `rung`): it has the input, and nothing in the new scene gives it. A motion copied by itself, not in a component, brings none.
