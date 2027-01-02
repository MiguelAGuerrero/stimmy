---
paths:
  - "src/**"
  - "bench/**"
---

# The engine (`src/`)

- Keep it pure: no clock, no globals, no randomness, no rendering. Memory lives only in `State`. No dependencies but Yoga, which lays out rows, columns, cells and stacks, is known only to `src/library/flex.ts`, and is handed to the engine in the registry.
- Express what entities do as plain-data primitive nodes. New ones are presets that write primitives; add a primitive only when no composition of existing ones will do.
- Presets live in `src/library/presets/`, one file per category by what they take in and give out: generators (time to value), detectors (values to flag), responses (flag to value over time), and the phases groups are built from. Presets import only the core's types; the core's compiler uses three responses (`adsr`, `transition`, `limitRate`) for link shorthand.
- A definition names presets, racks and motions; it never calls them. A name is given in `src/library/registry.ts`.
- A motion is data the UI reads, never a name it knows. What it is called (`label`), what each input is and what plays it when first linked (`takes`), and whether it gives a place, a turn or one a copy (`place`, `turns`, `each`, `measured`) are in its definition, so a new one shows up everywhere on its own.
- Every input arrives from 0 to 1, and a motion goes half as far for half as strong an input, so one can be swapped for another without retuning (`test/normalized.test.ts`).
- A new place, turn, vary, shape or composition is an entry in `src/library/entries.ts`, written in formulas, not code. A new sound in `src/library/sounds.ts` goes at the end.
- A property most never use is `spare`.
- Library racks are in `src/library/racks/`. Generic ones go there; one built on an entity's own states is written in the entity's definition.
- A running entity is a patch plus its surface, `exposes`: the properties a renderer reads, the events it announces and its parameters. Entities see each other through events only, and code outside one reads only its surface; the debug panel is the one exception, and says so. `exposes.parameters` is for what an entity is given by name: a template's as it is spawned, a copy's place.
- Definitions are never changed in place, so what is worked out from one may be kept by it (a `WeakMap`). `LIBRARY.entries` is changed in place: never keep anything by it.
- Run `npm run bench` before and after.
