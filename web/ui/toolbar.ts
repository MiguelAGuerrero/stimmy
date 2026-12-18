// The toolbar and its sheet: a slim bar across the top whose buttons each open
// one panel in a sheet at the bottom of the screen. One panel shows at a time;
// pressing its button again, the close button or Escape closes the sheet. Nothing
// covers the scene until a button is pressed.
//
// In the page, each toolbar button has `data-sheet="name"` and each panel in
// the sheet has `data-panel="name"`, with a `data-title`.

export interface Toolbar {
  /** The open panel, or null when the sheet is closed. */
  readonly open: string | null;
  show(name: string | null): void;
}

export function attachToolbar(bar: HTMLElement, sheet: HTMLElement, onChange: (open: string | null) => void): Toolbar {
  const buttons = [...bar.querySelectorAll<HTMLButtonElement>("button[data-sheet]")];
  const panels = [...sheet.querySelectorAll<HTMLElement>("[data-panel]")];
  const title = sheet.querySelector<HTMLElement>("[data-sheet-title]")!;
  let open: string | null = null;

  const show = (name: string | null) => {
    open = name;
    sheet.hidden = name === null;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.sheet === name));
    for (const panel of panels) panel.hidden = panel.dataset.panel !== name;
    const panel = panels.find((p) => p.dataset.panel === name);
    title.textContent = panel?.dataset.title ?? "";
    onChange(name);
  };

  for (const button of buttons) {
    button.addEventListener("click", () => show(open === button.dataset.sheet ? null : button.dataset.sheet!));
  }
  sheet.querySelector<HTMLButtonElement>("[data-sheet-close]")?.addEventListener("click", () => show(null));
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open !== null) show(null);
  });
  show(null);
  return {
    get open() {
      return open;
    },
    show,
  };
}
