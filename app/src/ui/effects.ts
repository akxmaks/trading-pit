import { h } from "./dom";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const TICKET_COLORS = ["#f3ecdc", "#ffe58a", "#ffc3cf", "#c7ebc8", "#cfe0ff"];

export const flyTicket = (from: Element, to: Element | null, buy: boolean): void => {
  if (calm() || !to) return;
  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  const ticket = h("div", { class: `fly-ticket ${buy ? "buy" : "sell"}` }, buy ? "BUY" : "SELL");
  document.body.append(ticket);
  const x0 = start.left + start.width / 2;
  const y0 = start.top + start.height / 2;
  const x1 = end.left + end.width / 2;
  const y1 = end.top + end.height / 3;
  const spin = (Math.random() - 0.5) * 120;
  ticket
    .animate(
      [
        { transform: `translate(${x0}px, ${y0}px) translate(-50%, -50%) scale(1.1) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 60}px) translate(-50%, -50%) scale(0.9) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x1}px, ${y1}px) translate(-50%, -50%) scale(0.4) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 520, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)" },
    )
    .finished.finally(() => ticket.remove());
};

export const quake = (el: HTMLElement, up: boolean, strong: boolean): void => {
  el.classList.remove("quake", "pulse-up", "pulse-down");
  void el.offsetWidth;
  el.classList.add(up ? "pulse-up" : "pulse-down");
  if (strong && !calm()) el.classList.add("quake");
  window.setTimeout(() => el.classList.remove("quake", "pulse-up", "pulse-down"), 900);
};

export const stamp = (text: string, tone: "open" | "close"): void => {
  const el = h("div", { class: `stamp stamp-${tone}`, "aria-hidden": "true" }, h("span", {}, text));
  document.body.append(el);
  window.setTimeout(() => el.remove(), 1700);
};

export const confetti = (host: HTMLElement, count = 46): void => {
  if (calm()) return;
  host.querySelector(".confetti")?.remove();
  const layer = h("div", { class: "confetti", "aria-hidden": "true" });
  for (let i = 0; i < count; i++) {
    const piece = h("i", {
      style: [
        `left:${Math.random() * 100}%`,
        `background:${TICKET_COLORS[i % TICKET_COLORS.length]}`,
        `animation-delay:${(Math.random() * 0.9).toFixed(2)}s`,
        `animation-duration:${(1.8 + Math.random() * 1.6).toFixed(2)}s`,
        `--spin:${Math.floor(Math.random() * 720 - 360)}deg`,
        `--drift:${Math.floor(Math.random() * 120 - 60)}px`,
      ].join(";"),
    });
    layer.append(piece);
  }
  host.append(layer);
  window.setTimeout(() => layer.remove(), 4200);
};
