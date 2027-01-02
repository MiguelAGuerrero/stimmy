// A browser on the built site, for the tests of the editor: what a person
// sees and presses, by its name.

import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join, resolve, sep } from "node:path";
import type { AddressInfo } from "node:net";

/** What these tests use of Playwright's page. Playwright is not one of the project's own (docs/scene-check.md), so its types are not here. */
export interface Found {
  first(): Found;
  click(options?: object): Promise<void>;
  fill(text: string): Promise<void>;
  press(key: string): Promise<void>;
  inputValue(): Promise<string>;
  waitFor(options?: object): Promise<void>;
  count(): Promise<number>;
}
export interface Page {
  goto(url: string): Promise<unknown>;
  reload(): Promise<unknown>;
  url(): string;
  screenshot(options: object): Promise<unknown>;
  getByRole(role: string, options?: object): Found;
  getByText(text: string | RegExp, options?: object): Found;
  locator(css: string, options?: object): Found;
  waitForURL(url: RegExp): Promise<void>;
  waitForFunction<T>(check: (given: T) => unknown, given: T): Promise<unknown>;
  evaluate<T, R>(work: (given: T) => R, given: T): Promise<R>;
  on(event: string, listener: (said: never) => void): void;
}
interface Context {
  newPage(): Promise<Page>;
  setDefaultTimeout(ms: number): void;
  close(): Promise<void>;
}

const DIST = resolve(import.meta.dirname, "../dist");
const FAILED = resolve(import.meta.dirname, "../browser-failed");
const TYPES: Readonly<Record<string, string>> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("these run the built site: npm run build first");

const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url!, "http://localhost").pathname);
  const file = resolve(DIST, `.${path.endsWith("/") ? `${path}index.html` : path}`);
  if (!file.startsWith(DIST + sep)) return void response.writeHead(404).end();
  readFile(file).then((body) => response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body), () => response.writeHead(404).end());
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
export const SITE = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
export async function closeAll(): Promise<void> {
  await browser.close();
  server.close();
}

export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
export const DESKTOP = { viewport: { width: 1280, height: 800 } };

/** A device with nothing kept on it, its pages opened by `open`; after `visit`, any error one of them said is the test's. */
export async function on(device: object, visit: (open: (address: string) => Promise<Page>) => Promise<void>): Promise<void> {
  const context = await browser.newContext({ ...device, serviceWorkers: "block" }) as Context;
  context.setDefaultTimeout(15_000);
  const errors: string[] = [];
  const pages: Page[] = [];
  try {
    await visit(async (address) => {
      const page = await context.newPage();
      pages.push(page);
      page.on("pageerror", (error: Error) => void errors.push(error.message));
      page.on("console", (said: { type(): string; text(): string }) => void (said.type() === "error" && errors.push(said.text())));
      await page.goto(SITE + address);
      return page;
    });
  } catch (error) {
    // What was on the screen, to see why.
    for (const page of pages) await page.screenshot({ path: join(FAILED, `${Date.now()}.png`) }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
  if (errors.length > 0) throw new Error(`the page said: ${[...new Set(errors)].join("\n")}`);
}

export const button = (page: Page, name: string): Found => page.getByRole("button", { name, exact: true }).first();
/** What is kept under `key`, as it is written. */
export const kept = <T>(page: Page, key: string): Promise<T> => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null") as never, key);
export const keep = (page: Page, key: string, value: unknown): Promise<void> => page.evaluate(([key, text]) => localStorage.setItem(key!, text!), [key, JSON.stringify(value)]);
/** Wait until the text kept under `key` has `text` in it, or has not. */
export const keptHas = (page: Page, key: string, text: string, has = true): Promise<unknown> =>
  page.waitForFunction(({ key, text, has }) => (localStorage.getItem(key) ?? "").includes(text) === has, { key, text, has });
