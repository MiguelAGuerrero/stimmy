# stimmy

A web-first app that gives a feel-good sensation for emotional regulation: humming, pressing, tapping or a pad drive a composable modulation system whose values drive a visual render. The modulation core is a library in `src/`; the page in `web/` is one consumer of it.

Rules for one part of the code are in `.claude/rules/`, each naming the files it is for; read the one for the files you touch. This file is for what every task needs: keep it under 120 lines, and put anything else in a rule or a document.

## Where to look

- `docs/index.md`: every document and folder, by subject. Search it for the subject of the work, and read what it names; never all of it.
- `docs/implementation-steps.md`: what was built, a step at a time, and the owner's decisions. Its first page says where things stand. It is long: find a step by its number or a word (`grep -n "^### Step"`), never read it through.
- `docs/modulation-core-concepts.md`: the reference design (intent). Notes marked **As built** say where the implementation differs.

```
src/core/      primitive nodes, patches, compile, step, State
src/library/   what definitions name: presets, racks, motions, component kinds, effects, blends, entries
src/scene/     entities and scenes as data, arrangements, formulas, charts, rules, components
web/           the app. main.ts runs a scene in the editor, play.ts only plays one, session.ts leads through scenes
web/scenes/    the built-in scenes, and the person's own (mine.ts)
web/sources/   what gives inputs: sounds and their marks, loops, generators, voices, tempo
web/audio/     what is heard
web/render/    what is drawn
web/ui/        the editor
web/kept.ts    how what the person made is kept on the device
test/  bench/  check/  browser/
```

## Words

Each has one meaning, in the UI, the docs and comments:

- An **event** is where something happens (a tap, a hold), modelled in the app, so a finger, a sound or a loop can cause the same one. It gives **inputs** (`web/bindings.ts`), each from 0 to 1, or -1 to 1 where it has two sides.
- A **motion** is a named, ready-made piece that turns inputs into output (pulse, breathes). Its output moves a **property**. Half as strong an input moves it half as far.
- A **formula** is the one line on a property that turns what it reads into its value. A **value** is anything resolved that a formula can read.
- Never say "expression" for any of them. It stays in names in the code and in what is kept on devices (`{ expression: "pulse" }`), which must stay readable.
- A **rack** is a bundle of nodes and links assigned and removed as one. A **mapping** is an input that sets a property directly.

## Working method

- Build the least that works, then the next least. Then compare with the reference design, add an **As built** note there where it differs, and add the step to the end of `docs/implementation-steps.md`, with what was checked and what was not.
- Ask clarifying questions when a request is underspecified; give one recommendation rather than a survey. A decision the owner made is not reopened without asking.
- Look for an established library before writing something of its kind.
- Look for what there is before writing a helper: `web/ui/dom.ts`, `web/ui/number.ts`, `web/ui/motion.ts`, `web/kept.ts`. The same lines in a third place become one function.
- A file over 1,000 lines gets no new subject: what is new goes in a file of its own.
- Code outside a folder of `src/` imports from its `index.ts`, never from a file inside it.
- Nothing unused stays: the type check refuses unused locals and parameters; an export nothing imports is deleted.
- What is kept on the device is read and written through `web/kept.ts`. What cannot be read is never written over.

## Commands

- `npm run test:quick`: the quick tests, about a minute; use it as you work, or `node --test test/<file>` for one file
- `npm test`: all of them, the long ones too (every built-in scene, and scenes played for minutes)
- `npm run test:browser`: the editor in a real browser, on a phone and a desktop, from the built site
- `npm run typecheck`
- `npm run dev`: the page with Vite
- `npm run build`: static site in `dist/`, relative paths
- `npm run bench`: what a step and a frame's drawing cost; before and after a change to the engine or the renderer
- `npm run scene -- <name> ...`: a scene's slips and a sheet of its pictures (`docs/scene-check.md`); `all` for every one

A test that runs over every built-in scene, or takes more than about 3 seconds, is a `sweep` or `long` of `test/long.ts`.

Before committing: type check, all tests, build, browser tests, and a look at what changed on an emulated phone.

## Branches and deploy

Do each feature or fix on a temporary worktree, on a branch of its own from the latest `origin/main`. Once the checks above pass, land it in `main` without asking the owner: this is their standing approval to push there. Land it as a fast-forward (merge `origin/main` first if it has moved; never force), then remove the worktree and its branch. If the session was given a branch of its own, push the same commits there too.

The exception: when the owner explicitly asks for something to be staged, leave it on its worktree, its branch pushed so it is not lost, and off `main` until they say so.

Every push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes to https://miguelaguerrero.github.io/stimmy/.
