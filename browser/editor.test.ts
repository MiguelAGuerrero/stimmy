// What people do in the editor, done in a real browser on the built site: a
// scene made, changed, undone, and there again after a reload. What the other
// tests cannot reach, as they have no page (npm run test:browser).

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { button, closeAll, DESKTOP, keep, kept, keptHas, on, PHONE, type Page } from "./page.ts";

after(closeAll);
const limit = { timeout: 60_000 };
const MINE = "stimmy.mine";
type Mine = Record<string, { label: string; scene: { entities: Record<string, { racks: string[]; definition: { components: Record<string, unknown> } }> } }>;

/** A new scene from the launcher, with a circle in it. */
async function withCircle(page: Page): Promise<void> {
  await button(page, "New scene").click();
  await page.waitForURL(/scene=mine-1/);
  // On a phone it opens on what may be added; on a desktop that is a card, by a button.
  const circle = button(page, "circle");
  await circle.waitFor({ timeout: 8000 }).catch(() => button(page, "Add a shape").click());
  await circle.click();
  await button(page, "Edit alone").waitFor();
}
const canvas = async (page: Page) => (await kept<Mine>(page, MINE))["mine-1"]!.scene.entities.canvas!;

test("phone: a shape is added, undone, redone, and there after a reload", limit, () => on(PHONE, async (open) => {
  const page = await open("?studio");
  await withCircle(page);
  const made = JSON.stringify(await canvas(page));
  await button(page, "Undo").click();
  await button(page, "Add a shape").waitFor();
  await button(page, "Redo").click();
  await button(page, "Remove circle").waitFor();
  assert.equal(JSON.stringify(await canvas(page)), made);
  await page.reload();
  await button(page, "Remove circle").click();
  await button(page, "Add a shape").waitFor();
  await button(page, "Undo").click();
  await button(page, "Remove circle").waitFor();
}));

test("desktop: a value typed is the shape's, and kept", limit, () => on(DESKTOP, async (open) => {
  const page = await open("?studio");
  await withCircle(page);
  const width = page.getByRole("textbox", { name: "width", exact: true }).first();
  await width.fill("200");
  await width.press("Enter");
  await button(page, "size, 200 × 200").waitFor();
  await page.reload();
  await button(page, "circle").click();
  await button(page, "size, 200 × 200").waitFor();
}));

test("phone: a motion is added and moves the shape, and is undone", limit, () => on(PHONE, async (open) => {
  const page = await open("?studio");
  await withCircle(page);
  await button(page, "Motions").click();
  await button(page, "Add pulse").click();
  await keptHas(page, MINE, '"behaviour":"pulse"');
  assert.equal((await canvas(page)).racks.length, 1);
  await button(page, "Undo").click();
  await keptHas(page, MINE, '"behaviour":"pulse"', false);
}));

test("phone: Play shows only the scene, and Edit comes back to it", limit, () => on(PHONE, async (open) => {
  const page = await open("?studio");
  await withCircle(page);
  await button(page, "Play: show only the scene").click();
  await button(page, "Edit: show the editor").waitFor();
  await button(page, "Undo").waitFor({ state: "hidden" });
  await button(page, "Edit: show the editor").click();
  await button(page, "Undo").waitFor();
}));

test("desktop: a sound's marks are cleared, undone, and there after a reload", limit, () => on(DESKTOP, async (open) => {
  const page = await open("?studio");
  await button(page, "New scene").click();
  const taps = (n: string) => page.getByRole("radio", { name: `▲ tap${n}`, exact: true }).first().waitFor();
  await page.getByRole("tab", { name: "Sounds" }).click();
  // The example, offered while the scene has no sound.
  await button(page, "Wind-up").click();
  await taps("1");
  await button(page, "Clear all").click();
  await taps("");
  // The sound's own Undo, beside its tools, not the scene's.
  await page.locator(".edit-tools button").first().click();
  await taps("1");
  await button(page, "Clear all").click();
  await taps("");
  // At once, before the store has written it. The dock is open as it was.
  await page.reload();
  await button(page, "wind-up").click();
  await taps("");
  // And it is the store's by then: nothing is left beside it.
  await keptHas(page, "stimmy.unwritten", "wind-up", false);
  await page.reload();
  await button(page, "wind-up").click();
  await taps("");
}));

test("phone: a built-in scene that is changed becomes one's own, the first left as it is", limit, () => on(PHONE, async (open) => {
  const page = await open("?scene=eclipse");
  await page.locator("[aria-label^='Remove ']").first().click();
  await keptHas(page, MINE, '"of":"eclipse"');
}));

test("phone: a scene that cannot be read costs no other, and it is said", limit, () => on(PHONE, async (open) => {
  const page = await open("?studio");
  await withCircle(page);
  const broken = { label: "Broken", scene: { entities: { a: null } }, changed: 1, listed: true };
  await keep(page, MINE, { ...await kept<Mine>(page, MINE), "mine-2": broken });
  await page.goto(page.url().replace(/\?.*/, "?studio"));
  await page.getByText("A scene of yours could not be read. It is still kept.").waitFor();
  await button(page, "New scene").click();
  await page.waitForURL(/scene=mine-3/);
  const all = await kept<Mine>(page, MINE);
  assert.deepEqual(Object.keys(all).sort(), ["mine-1", "mine-2", "mine-3"]);
  assert.deepEqual(all["mine-2"], broken);
}));

test("phone: what is made in two tabs is all kept", limit, () => on(PHONE, async (open) => {
  const [one, two] = [await open("?studio"), await open("?studio")];
  await withCircle(one);
  await button(two, "New scene").click();
  await two.waitForURL(/scene=mine-2/);
  await button(one, "Undo").click();
  await button(one, "Add a shape").waitFor();
  assert.deepEqual(Object.keys(await kept<Mine>(one, MINE)).sort(), ["mine-1", "mine-2"]);
}));

test("phone: a session opens in a scene, and goes on to the next", limit, () => on(PHONE, async (open) => {
  const page = await open("");
  await button(page, "Next scene").waitFor();
  const was = await page.evaluate(() => document.querySelector(".session-name")!.textContent!, undefined);
  await button(page, "Next scene").click();
  await page.waitForFunction((was) => document.querySelector(".session-name")!.textContent !== was, was);
}));
