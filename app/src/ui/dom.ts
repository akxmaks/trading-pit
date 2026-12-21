type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | ((event: Event) => void)>;

const SVG_NS = "http://www.w3.org/2000/svg";

const apply = (el: Element, attrs: Attrs) => {
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === "function") el.addEventListener(name.replace(/^on/, ""), value);
    else el.setAttribute(name, value === true ? "" : String(value));
  }
};

const append = (el: Element, children: Child[]) => {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
};

export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]) => {
  const el = document.createElement(tag);
  apply(el, attrs);
  append(el, children);
  return el;
};

export const s = (tag: string, attrs: Attrs = {}, ...children: Child[]): SVGElement => {
  const el = document.createElementNS(SVG_NS, tag) as SVGElement;
  apply(el, attrs);
  append(el, children);
  return el;
};

export const clear = (el: Element) => {
  while (el.firstChild) el.firstChild.remove();
};

export const icon = (paths: string, size = 24) => {
  const el = s("svg", { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" });
  el.innerHTML = paths;
  return el;
};

export const ICONS = {
  palmIn: '<path d="M8 21v-6.5L5.6 11a1.6 1.6 0 0 1 2.5-2l1.9 2.2V4.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v5.5A5.5 5.5 0 0 1 13.5 21H8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  palmOut: '<path d="M16 21v-6.5l2.4-3.5a1.6 1.6 0 0 0-2.5-2L14 11.2V4.5a1.5 1.5 0 0 0-3 0V10m0-1.5a1.5 1.5 0 0 0-3 0V11m0-1a1.5 1.5 0 0 0-3 0v5.5A5.5 5.5 0 0 0 10.5 21H16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 3l3 3M21 3l-3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  crew: '<circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16.5" cy="9" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2.5 19a5.5 5.5 0 0 1 11 0M13.5 15.2A4.5 4.5 0 0 1 21 18.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
};
