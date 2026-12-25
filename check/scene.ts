// npm run scene -- <name> ...: a scene checked and photographed (docs/scene-check.md).
//
//   npm run scene -- ink tide     these
//   npm run scene -- all          every built-in scene
//   npm run scene -- ink --only=checks    without pictures
//   npm run scene -- ink --out=<folder>   where they go (scene-check/ unless said)
//
// What is wrong with it as data is said first (web/scenes/slips.ts). Then it is
// played as a session plays it, on a phone, a desktop and a very wide window,
// left alone, tapped, held and dragged: a sheet of the twelve pictures for each
// scene, and how much of the picture each touch changed. Ends with 1 if
// anything is wrong; how much a touch changes is for whoever looks to judge.

import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import type { Taken } from "../web/check.ts";

// The scenes' page reads its address and what is kept on the device: here there is neither.
Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { BUILT_IN } = await import("../web/scenes/index.ts");
const { slipsIn } = await import("../web/scenes/slips.ts");
const { LIBRARY } = await import("../src/library/index.ts");

const SIZES = [
  { name: "phone", width: 390, height: 844, ratio: 2, shown: 560 },
  { name: "desktop", width: 1440, height: 900, ratio: 1, shown: 330 },
  { name: "very wide", width: 2560, height: 1080, ratio: 1, shown: 250 },
] as const;
/** Under this share of what is near the finger changed, a touch is said to do little. */
const LITTLE = 0.1;

const args = process.argv.slice(2);
const option = (name: string) => args.find((it) => it.startsWith(`--${name}=`))?.slice(name.length + 3);
const asked = args.filter((it) => !it.startsWith("--"));
const names = asked.includes("all") ? Object.keys(BUILT_IN) : asked;
const unknown = names.filter((name) => !Object.hasOwn(BUILT_IN, name));
if (names.length === 0 || unknown.length > 0) {
  console.error(`${unknown.length > 0 ? `no scene is called ${unknown.join(", ")}` : "npm run scene -- <name> ... | all [--only=checks] [--out=folder]"}\nThe scenes: ${Object.keys(BUILT_IN).join(" ")}`);
  process.exit(2);
}

const wrong = new Map(names.map((name) => [name, slipsIn(BUILT_IN[name]!.scene, LIBRARY)]));
if (option("only") !== "checks") await photograph();
for (const [name, slips] of wrong) console.log(slips.length === 0 ? `✓ ${name}` : `✗ ${name}\n${slips.map((slip) => `    ${slip}`).join("\n")}`);
process.exit([...wrong.values()].some((slips) => slips.length > 0) ? 1 : 0);

async function photograph(): Promise<void> {
  // Not one of the project's own: it is there where Claude works, and elsewhere is installed by whoever wants the pictures.
  let chromium;
  try {
    ({ chromium } = createRequire(import.meta.url)("playwright"));
  } catch {
    console.error("no pictures: they need Playwright (npm install --no-save playwright). With --only=checks there are none.");
    process.exit(2);
  }
  const { createServer } = await import("vite");
  const root = resolve(import.meta.dirname, "../web");
  const server = await createServer({ root, logLevel: "error", server: { port: 0, hmr: false, watch: null } });
  await server.listen();
  const url = `${server.resolvedUrls!.local[0]}check.html`;
  const out = resolve(option("out") ?? "scene-check");
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const pages = await Promise.all(SIZES.map(async ({ name, width, height, ratio }) => {
      const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: ratio })).newPage();
      page.setDefaultTimeout(300_000);
      const heard: string[] = [];
      page.on("pageerror", (error: Error) => heard.push(error.message));
      page.on("console", (message: { type(): string; text(): string }) => message.type() === "error" && heard.push(message.text()));
      await page.goto(url);
      await page.waitForFunction("window.take !== undefined");
      return { name, page, heard };
    }));
    const sheets = await (await browser.newContext()).newPage();
    for (const name of names) {
      const began = performance.now();
      const slips = wrong.get(name)!;
      const all = await Promise.all(pages.map(async ({ name: size, page, heard }): Promise<Taken[]> => {
        heard.length = 0;
        try {
          return await page.evaluate((it: string) => (window as unknown as { take(name: string): Promise<Taken[]> }).take(it), name);
        } catch (error) {
          slips.push(`on a ${size} it stopped: ${(error as Error).message.split("\n")[0]}`);
          return [];
        } finally {
          for (const said of new Set(heard)) slips.push(`on a ${size}: ${said}`);
        }
      }));
      await sheets.setViewportSize({ width: 2400, height: 1240 });
      await sheets.setContent(sheetOf(name, all));
      const file = join(out, `${name}.jpg`);
      await sheets.locator("main").screenshot({ path: file, type: "jpeg", quality: 85 });
      const phone = all[0]!.filter((it) => it.near !== undefined);
      const little = phone.filter((it) => it.near! < LITTLE).map((it) => it.take);
      console.log(`${name}: ${phone.map((it) => `${it.take} ${percent(it.near!)} near, ${percent(it.all!)} in all`).join("; ")}${little.length === 0 ? "" : ` | LITTLE under the finger when ${little.join(", ")}`} (${((performance.now() - began) / 1000).toFixed(0)} s) ${file}`);
    }
    writeFileSync(join(out, "slips.json"), JSON.stringify(Object.fromEntries(wrong), null, 2));
  } finally {
    await browser.close();
    await server.close();
  }
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}
/** The pictures of a scene side by side, a row for each size, with a ring where the finger is. */
function sheetOf(name: string, all: readonly (readonly Taken[])[]): string {
  const rows = all.map((taken, k) => {
    const { name: size, width, height, shown } = SIZES[k]!;
    return `<section>${taken.map(({ take, picture, at, near, all }) => `<figure><div style="width:${Math.round((shown * width) / height)}px;height:${shown}px"><img src="${picture}">${at === undefined ? "" : `<i style="left:${at.x * 100}%;top:${at.y * 100}%"></i>`}</div><figcaption>${size}, ${take}${near === undefined ? "" : `: ${percent(near)} near, ${percent(all!)} in all`}</figcaption></figure>`).join("")}</section>`;
  });
  return `<style>body{margin:0;background:#222;color:#ddd;font:15px system-ui}main{display:inline-block;padding:16px}h1{font-size:20px;margin:0 0 8px}section{display:flex;gap:12px;margin-bottom:12px}figure{margin:0}div{position:relative}img{width:100%;height:100%;display:block}i{position:absolute;width:22px;height:22px;margin:-12px;border:1.5px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #000}</style><main><h1>${name}</h1>${rows.join("")}</main>`;
}
