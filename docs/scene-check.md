# Checking a scene

`npm run scene -- ink` checks a built-in scene and takes its picture, before anyone else sees it. Several names check several, and `all` every one (about 20 minutes; two scenes with trails take the longest). Run it on every scene made or changed, and **look at the sheet**: the command can say that a scene is broken, never that it is good.

## What it says

1. **Slips** (`web/scenes/slips.ts`): what making a scene does not refuse. A misspelt field, a blend or a layer that is not there, a motion played by an input nobody gives or never switched on, a number written as text, a value past its range. `npm test` holds every built-in scene to none (`test/slips.test.ts`). `--only=checks` says these alone, in seconds and with no browser.
2. **A sheet of twelve pictures**, `scene-check/<name>.jpg` (`--out=` for another folder): a phone, a desktop and a very wide window, each left alone, tapped, held and dragged, with a ring where the finger is.
3. **How much a touch changed**, of the whole picture and of what is near the finger. It is compared with the same scene left alone for as long, so what moves by itself is not counted. Under a tenth near the finger is marked LITTLE.

An error on the page is a slip too, and the command then ends with 1. LITTLE does not: a scene may answer elsewhere on purpose.

## What to look for on the sheet

- Is it finished before it is touched, or blank?
- Does something answer *under* the finger, not only round it?
- In the very wide window, does what is behind end before the window does?
- Does anything stop, or run off the picture, that should not?

## What it cannot tell

Sound; how fast it runs on a real phone (`?fps=<name>`); what comes after the first few seconds, such as a state many taps away; how it feels.

## How it works

`check/scene.ts` serves `web/check.html`, a page for this alone and not in the built app. That page (`web/check.ts`) plays the scene as a session does (`web/play.ts`), by a clock of its own, so two runs are alike. The touch is where a session's own finger would press. Pictures need Playwright, which is where Claude works and is not one of the project's dependencies.
