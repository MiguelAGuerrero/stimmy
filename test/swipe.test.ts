// A swipe between a drawer's levels (web/ui/swipe.ts): when the drawer goes
// aside with a finger, and when it is left where it is. The page is stood in
// for by the little of it that a swipe reads.

import { test } from "node:test";
import assert from "node:assert/strict";

class Piece extends EventTarget {
  parentElement: Piece | null = null;
  readonly style: Record<string, string> = {};
  readonly touch: string;
  readonly is: string;
  constructor(is = "", touch = "manipulation") {
    super();
    [this.is, this.touch] = [is, touch];
  }
  matches(selector: string): boolean {
    return this.is !== "" && selector.split(", ").includes(this.is);
  }
  closest(selector: string): Piece | null {
    return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null;
  }
}
Object.assign(globalThis, { HTMLElement: Piece, SVGElement: class {}, getComputedStyle: (it: Piece) => ({ touchAction: it.touch }) });
const { swipes } = await import("../web/ui/swipe.ts");

/** A drawer with a scrolling body, and a finger that begins on `on`, in it. */
function drawer(on: Piece) {
  const [element, body] = [new Piece(".sheet", "pan-y pinch-zoom"), new Piece(".sheet-scroll", "pan-y pinch-zoom")];
  body.parentElement = element;
  on.parentElement = body;
  swipes(element as unknown as HTMLElement, { slide: () => body as unknown as HTMLElement, not: ".row", can: (way) => way === -1, go: () => {} });
  const tell = (to: Piece, type: string, x: number, y: number) => {
    const touch = { identifier: 1, clientX: x, clientY: y };
    const event = Object.assign(new Event(type, { cancelable: true }), { touches: type === "touchend" ? [] : [touch], changedTouches: [touch] });
    Object.defineProperty(event, "target", { value: on });
    to.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return {
    start: () => tell(element, "touchstart", 100, 100),
    move: (dx: number, dy: number) => tell(element, "touchmove", 100 + dx, 100 + dy),
    /** Heard only where the finger began, as when what was there has been drawn again. */
    end: (dx: number, dy: number) => tell(on, "touchend", 100 + dx, 100 + dy),
    aside: () => body.style.transform ?? "",
  };
}

test("the drawer goes aside with a finger that sets off sideways where there is a level that way, and does not scroll as well", () => {
  const it = drawer(new Piece());
  it.start();
  assert.equal(it.move(40, 3), true);
  assert.equal(it.aside(), "translateX(32px)");
  it.move(-20, 3);
  assert.equal(it.aside(), "", "never past its place the other way");
});

test("nowhere to go that way, it stays, wherever the finger goes next", () => {
  const it = drawer(new Piece());
  it.start();
  assert.equal(it.move(-40, 3), false);
  it.move(60, 3);
  assert.equal(it.aside(), "");
});

test("a finger that sets off up or down scrolls, however far aside it drifts", () => {
  const it = drawer(new Piece());
  it.start();
  it.move(4, -14);
  it.move(90, -70);
  assert.equal(it.aside(), "");
});

test("a control dragged sideways keeps the finger: it says so by its touch-action, itself or what it is in", () => {
  for (const touch of ["none", "pan-y", "pan-y pinch-zoom"]) {
    const it = drawer(new Piece("", touch));
    it.start();
    it.move(60, 2);
    assert.equal(it.aside(), "", touch);
  }
  const it = drawer(new Piece(".row"));
  it.start();
  it.move(60, 2);
  assert.equal(it.aside(), "", "one named");
});

test("let go short of a swipe, it goes back, though what the finger began on has been drawn again", () => {
  const it = drawer(new Piece());
  it.start();
  it.move(40, 2);
  it.end(10, 2);
  assert.equal(it.aside(), "");
});
