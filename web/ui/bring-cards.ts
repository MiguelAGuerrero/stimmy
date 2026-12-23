// A scene with no sounds: two cards, a picture each, the ways to bring one in.
// The same on the pad in Play (main.ts) and in the Sounds panel (sounds.ts).

export type BringBy = "import" | "make";

/** A sound coming down into a tray, and a wave being shaped by its handles. Their colours are the card's. */
const BRING_ART = {
  import: `<g stroke-width="4"><path d="M22 28v8M31 20v24M40 11v42M49 22v20M58 6v52M67 18v28M76 25v14M85 14v36M94 24v16M103 29v6"/></g><path d="M16 58v8a8 8 0 0 0 8 8h76a8 8 0 0 0 8-8v-8" stroke-width="2.5" opacity=".55"/>`,
  make: `<path d="M12 42h100" stroke-width="1.5" stroke-dasharray="2 5" opacity=".45"/><path d="M12 42C22 4 37 4 47 42S72 80 82 42 102 14 112 26" stroke-width="4"/><path d="M12 13.5h35M47 70.5h35" stroke-width="1.5" opacity=".55"/><g class="art-dots" stroke-width="2.5"><circle cx="29.5" cy="13.5" r="5"/><circle cx="64.5" cy="70.5" r="5"/></g><path d="M100 48l2.2 6.8 6.8 2.2-6.8 2.2-2.2 6.8-2.2-6.8-6.8-2.2 6.8-2.2z" stroke="none" fill="currentColor"/>`,
} as const;
const CARDS = [
  { by: "import", text: "Import a sound", from: "File or library" },
  { by: "make", text: "Make your own", from: "Notes and beats" },
] as const;

/** The cards, `bring` told which was pressed. */
export function bringCards(bring: (by: BringBy) => void): HTMLButtonElement[] {
  return CARDS.map(({ by, text, from }) => {
    const card = Object.assign(document.createElement("button"), { type: "button", className: `bring-card ${by}` });
    card.innerHTML = `<svg viewBox="0 0 124 84" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BRING_ART[by]}</svg><b>${text}</b><small>${from}</small>`;
    card.addEventListener("click", () => bring(by));
    return card;
  });
}
