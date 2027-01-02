// The DOM helpers the panels share.

/** An element of `tag`, with a class if `className` is not empty, holding `children`. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** An element with `text` in it, if any; a button is one that submits nothing. */
export function plain<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = el(tag, className, ...(text === undefined ? [] : [text]));
  if (node instanceof HTMLButtonElement) node.type = "button";
  return node;
}

const NS = "http://www.w3.org/2000/svg";
/** An element of a drawing, holding `children`. */
export function svg(tag: string, attributes: Readonly<Record<string, string | number>> = {}, ...children: Element[]): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}
