import { JACKETS, MAX_SEATS } from "../config";
import { SIDE_BUY, SIDE_NEWS, Tick } from "../chain/codec";
import { PitView, Trader, formatMoney } from "../game/view";
import { clear, s } from "./dom";

const SKIN = ["#f1c9a5", "#d9a77c", "#a8714a", "#7a4b2a", "#f6d5b8", "#c58c5c", "#8d5a37", "#e8b994"];
const HAIR = ["#2b2118", "#5a3a22", "#141414", "#8b5e34", "#c9a26b", "#3b2a1a", "#6b6b6b", "#1f1a17"];
const TICKETS = ["#f3ecdc", "#ffe58a", "#ffc3cf", "#c7ebc8", "#cfe0ff"];
const SIZE = 400;
const CENTER = SIZE / 2;
const MAX_TICKETS = 70;
let instance = 0;

const octagon = (radius: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = Math.PI / 8 + (i * Math.PI) / 4;
    return `${(CENTER + radius * Math.cos(angle)).toFixed(1)},${(CENTER + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(" ");

const badge = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 3)
    .toUpperCase() || "?";

const shade = (hex: string, amount: number) => {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => Math.max(0, Math.min(255, ((value >> shift) & 255) + amount));
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, "0")}`;
};

const hair = (style: number, color: string): SVGElement => {
  if (style === 0) return s("path", { d: "M-10.5 -15 Q-11 -27 0 -27.5 Q11 -27 10.5 -15 Q6 -21 0 -21 Q-6 -21 -10.5 -15 Z", fill: color });
  if (style === 1) return s("path", { d: "M-11 -12 Q-13 -28 1 -27.5 Q13 -27 11 -13 L8.5 -19 Q2 -22.5 -4 -19.5 Q-8 -17 -11 -12 Z", fill: color });
  if (style === 2) {
    const curls = s("g", { fill: color });
    for (const [x, y] of [[-7, -22], [0, -25], [7, -22], [-10.5, -16], [10.5, -16], [-3.5, -26], [3.5, -26]]) {
      curls.append(s("circle", { cx: x, cy: y, r: 4.6 }));
    }
    return curls;
  }
  const bald = s("g", {});
  bald.append(
    s("path", { d: "M-10.8 -11 Q-11.5 -18 -8 -19 M10.8 -11 Q11.5 -18 8 -19", stroke: color, "stroke-width": 3, fill: "none", "stroke-linecap": "round" }),
    s("circle", { cx: -4, cy: -14, r: 3.2, fill: "none", stroke: "#1b1b1b", "stroke-width": 1.1 }),
    s("circle", { cx: 4, cy: -14, r: 3.2, fill: "none", stroke: "#1b1b1b", "stroke-width": 1.1 }),
    s("path", { d: "M-0.8 -14 L0.8 -14", stroke: "#1b1b1b", "stroke-width": 1.1 }),
  );
  return bald;
};

type Figure = { group: SVGElement; bubbleShape: SVGElement; bubbleText: SVGElement; pnl: SVGElement; timer?: number };

export class PitFloor {
  readonly el: SVGElement;
  private seatsLayer: SVGElement;
  private ticketsLayer: SVGElement;
  private figures = new Map<number, Figure>();
  private centerPrice: SVGElement;
  private centerNote: SVGElement;
  private signature = "";
  private anchorSeat = 0;
  private round = -1;
  private id = `pit${++instance}`;

  constructor() {
    this.el = s("svg", { viewBox: `-10 -14 ${SIZE + 20} ${SIZE + 28}`, class: "pit-floor", role: "img", "aria-label": "Trading pit" });
    this.el.append(this.defs());
    const rings = s("g", { class: "rings" });
    rings.append(
      s("polygon", { points: octagon(202), fill: "rgba(0,0,0,0.35)", transform: "translate(0 7)" }),
      s("polygon", { points: octagon(197), fill: `url(#${this.id}-rail)`, class: "rail" }),
      s("polygon", { points: octagon(186), fill: "none", stroke: "rgba(255,230,190,0.35)", "stroke-width": 1.2 }),
      s("polygon", { points: octagon(184), fill: `url(#${this.id}-step1)` }),
      s("polygon", { points: octagon(184), fill: `url(#${this.id}-carpet)` }),
      s("polygon", { points: octagon(140), fill: `url(#${this.id}-step2)` }),
      s("polygon", { points: octagon(140), fill: `url(#${this.id}-carpet)` }),
      s("polygon", { points: octagon(140), fill: "none", stroke: "rgba(255,255,255,0.13)", "stroke-width": 2 }),
      s("polygon", { points: octagon(98), fill: `url(#${this.id}-step3)` }),
      s("polygon", { points: octagon(98), fill: `url(#${this.id}-carpet)` }),
      s("polygon", { points: octagon(98), fill: "none", stroke: "rgba(255,255,255,0.11)", "stroke-width": 2 }),
    );
    const well = s("polygon", { points: octagon(58), fill: `url(#${this.id}-well)`, class: "well" });
    const glow = s("polygon", { points: octagon(64), class: "well-glow", fill: "none" });
    this.ticketsLayer = s("g", { class: "tickets" });
    const spot = s("polygon", { points: octagon(184), fill: `url(#${this.id}-spot)`, class: "spot", "pointer-events": "none" });
    this.centerPrice = s("text", { x: CENTER, y: CENTER + 6, class: "well-price", "text-anchor": "middle" }, "—");
    this.centerNote = s("text", { x: CENTER, y: CENTER + 26, class: "well-note", "text-anchor": "middle" }, "");
    this.seatsLayer = s("g", { class: "seats" });
    this.el.append(rings, glow, well, this.ticketsLayer, spot, this.centerPrice, this.centerNote, this.seatsLayer);
  }

  private defs(): SVGElement {
    const defs = s("defs", {});
    const gradient = (tag: string, id: string, attrs: Record<string, string | number>, stops: [number, string][]) => {
      const el = s(tag, { id: `${this.id}-${id}`, ...attrs });
      stops.forEach(([offset, color]) => el.append(s("stop", { offset, "stop-color": color })));
      defs.append(el);
    };
    gradient("linearGradient", "rail", { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, "#d39a58"], [0.45, "#8a5426"], [0.55, "#a8703a"], [1, "#5e3517"]]);
    gradient("radialGradient", "step1", { cx: 0.5, cy: 0.42, r: 0.62 }, [[0.6, "#24427c"], [1, "#172c56"]]);
    gradient("radialGradient", "step2", { cx: 0.5, cy: 0.42, r: 0.62 }, [[0.5, "#1e3a70"], [1, "#152a52"]]);
    gradient("radialGradient", "step3", { cx: 0.5, cy: 0.42, r: 0.62 }, [[0.3, "#1a3263"], [1, "#11244a"]]);
    gradient("radialGradient", "well", { cx: 0.5, cy: 0.4, r: 0.65 }, [[0, "#1d3567"], [1, "#07112a"]]);
    gradient("radialGradient", "spot", { cx: 0.5, cy: 0.4, r: 0.55 }, [[0, "rgba(255,226,170,0.18)"], [1, "rgba(255,226,170,0)"]]);
    JACKETS.forEach((jacket, i) =>
      gradient("linearGradient", `j${i}`, { x1: 0, y1: 0, x2: 0.35, y2: 1 }, [[0, shade(jacket.color, 34)], [0.55, jacket.color], [1, shade(jacket.color, -46)]]),
    );
    const carpet = s("pattern", { id: `${this.id}-carpet`, width: 6, height: 6, patternUnits: "userSpaceOnUse" });
    carpet.append(s("circle", { cx: 1.5, cy: 1.5, r: 0.7, fill: "rgba(255,255,255,0.05)" }), s("circle", { cx: 4.5, cy: 4.5, r: 0.7, fill: "rgba(0,0,0,0.12)" }));
    defs.append(carpet);
    return defs;
  }

  private spot(seatIndex: number) {
    const angle = Math.PI / 2 + ((seatIndex - this.anchorSeat) * 2 * Math.PI) / MAX_SEATS;
    return { x: CENTER + 158 * Math.cos(angle), y: CENTER + 158 * Math.sin(angle) - 6 };
  }

  private build(trader: Trader): Figure {
    const jacket = JACKETS[trader.jacket % JACKETS.length];
    const skin = SKIN[(trader.index * 3 + trader.name.length) % SKIN.length];
    const hairColor = HAIR[(trader.name.charCodeAt(0) || 0) % HAIR.length];
    const style = ((trader.name.charCodeAt(1) || 0) + trader.index) % 4;
    const { x, y } = this.spot(trader.index);
    const group = s("g", { class: `trader${trader.isMe ? " is-me" : ""}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
    const body = s("g", { class: "body" });
    const arm = s("g", { class: "arm" });
    arm.append(
      s("path", { d: "M13 2 L23 -20", stroke: shade(jacket.color, -10), "stroke-width": 8, "stroke-linecap": "round", fill: "none" }),
      s("path", { d: "M21.6 -17.4 L23.2 -20.8", stroke: "#f4f1ea", "stroke-width": 8.4, fill: "none" }),
      s("circle", { cx: 24, cy: -24, r: 4.8, fill: skin }),
      s("path", { d: "M21.5 -27.5 L21.5 -31 M24 -28.5 L24 -32.5 M26.5 -27.5 L26.5 -31", stroke: skin, "stroke-width": 2, "stroke-linecap": "round" }),
    );
    const bubbleText = s("text", { x: 0, y: -50, "text-anchor": "middle" }, "");
    const bubble = s("g", { class: "bubble" });
    const bubbleShape = s("path", { d: "M-30 -68 H30 Q34 -68 34 -64 V-46 Q34 -42 30 -42 H6 L0 -36 L-6 -42 H-30 Q-34 -42 -34 -46 V-64 Q-34 -68 -30 -68 Z", fill: "#2fbf71" });
    bubble.append(bubbleShape, bubbleText);
    const label = s("text", { x: 0, y: 46, class: "trader-name", "text-anchor": "middle" }, trader.name.slice(0, 10));
    const pnl = s("text", { x: 0, y: 59, class: "trader-pnl", "text-anchor": "middle" }, "");
    body.append(
      s("path", { d: "M-13 2 Q-21 13 -18 24", stroke: shade(jacket.color, -30), "stroke-width": 7.5, "stroke-linecap": "round", fill: "none" }),
      s("circle", { cx: -18, cy: 26, r: 4, fill: skin }),
      arm,
      s("path", { d: "M-21 30 Q-23 4 -12 -3 L12 -3 Q23 4 21 30 Z", fill: `url(#${this.id}-j${trader.jacket % JACKETS.length})`, class: "jacket" }),
      s("path", { d: "M-7 -3 L0 12 L7 -3 Z", fill: "#f4f1ea" }),
      s("path", { d: "M-1.8 -1 L1.8 -1 L2.6 9 L0 12.5 L-2.6 9 Z", fill: trader.index % 2 ? "#7a1f2b" : "#1f2a44" }),
      s("path", { d: "M-7 -3 L-1 11 M7 -3 L1 11", stroke: "rgba(0,0,0,0.35)", "stroke-width": 1.4, fill: "none" }),
      s("rect", { x: -18.5, y: 7, width: 15, height: 9.5, rx: 1.5, class: "badge" }),
      s("text", { x: -11, y: 14.3, class: "badge-code", "text-anchor": "middle" }, badge(trader.name)),
      s("rect", { x: -3.5, y: -6, width: 7, height: 5, fill: shade(skin, -18) }),
      s("circle", { cx: -10.6, cy: -13, r: 2.6, fill: skin }),
      s("circle", { cx: 10.6, cy: -13, r: 2.6, fill: skin }),
      s("circle", { cx: 0, cy: -14, r: 10.5, fill: skin }),
      s("circle", { cx: -3.6, cy: -14.5, r: 1.2, fill: "#1b1b1b" }),
      s("circle", { cx: 3.6, cy: -14.5, r: 1.2, fill: "#1b1b1b" }),
      s("path", { d: "M-3 -8.6 Q0 -7.2 3 -8.6", stroke: "#5b2b1d", "stroke-width": 1.2, fill: "none", "stroke-linecap": "round", class: "mouth" }),
      s("ellipse", { cx: 0, cy: -8, rx: 2.8, ry: 2.4, fill: "#5b1f17", class: "mouth-open" }),
      hair(style, hairColor),
    );
    group.append(
      s("ellipse", { cx: 0, cy: 31, rx: 27, ry: 8, class: "leader-ring" }),
      s("ellipse", { cx: 0, cy: 31, rx: 22, ry: 6, class: "shadow" }),
      body,
      label,
      pnl,
      bubble,
    );
    return { group, bubbleShape, bubbleText, pnl };
  }

  update(view: PitView): void {
    if (view.table.round !== this.round) {
      this.round = view.table.round;
      clear(this.ticketsLayer);
    }
    const anchor = view.me?.index ?? 0;
    const signature = `${anchor}|${view.traders.map((t) => `${t.index}:${t.player}:${t.name}:${t.jacket}`).join(",")}`;
    if (signature !== this.signature) {
      this.signature = signature;
      this.anchorSeat = anchor;
      clear(this.seatsLayer);
      this.figures.clear();
      const taken = new Set(view.traders.map((trader) => trader.index));
      for (let index = 0; index < MAX_SEATS; index++) {
        if (taken.has(index)) continue;
        const { x, y } = this.spot(index);
        this.seatsLayer.append(s("circle", { cx: x, cy: y + 10, r: 15, class: "open-seat" }));
      }
      const ordered = [...view.traders].sort((a, b) => this.spot(a.index).y - this.spot(b.index).y);
      for (const trader of ordered) {
        const figure = this.build(trader);
        this.figures.set(trader.index, figure);
        this.seatsLayer.append(figure.group);
      }
    }
    for (const trader of view.traders) {
      const figure = this.figures.get(trader.index);
      if (!figure) continue;
      figure.pnl.textContent = view.phase === "lobby" ? "" : formatMoney(trader.pnl);
      figure.pnl.setAttribute("class", `trader-pnl ${trader.pnl > 0 ? "up" : trader.pnl < 0 ? "down" : ""}`);
      figure.group.classList.toggle("leader", trader.rank === 1 && view.phase !== "lobby" && trader.trades > 0);
    }
    this.centerPrice.textContent = (view.table.price / 100).toFixed(2);
    this.centerNote.textContent =
      view.phase === "live" ? `${view.secondsLeft}s left` : view.phase === "closed" ? "Books closed" : view.phase === "bell" ? "Bell" : "Waiting for the bell";
  }

  myFigure(): Element | null {
    return this.el.querySelector(".trader.is-me .body");
  }

  private dropTicket(seatIndex: number, buy: boolean): void {
    const from = this.spot(seatIndex);
    const reach = (74 + Math.random() * 72) / 158;
    const dx = from.x - CENTER;
    const dy = from.y - CENTER;
    const side = (Math.random() - 0.5) * 0.5;
    const x = CENTER + (dx - dy * side) * reach;
    const y = CENTER + (dy + dx * side) * reach;
    const color = TICKETS[Math.floor(Math.random() * TICKETS.length)];
    const ticket = s("g", { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${Math.floor(Math.random() * 360)})` });
    const paper = s("g", { class: "ticket" });
    paper.append(
      s("rect", { x: -5.5, y: -3.6, width: 11, height: 7.2, rx: 0.8, fill: color }),
      s("path", { d: "M-3.5 -1 H3.5 M-3.5 1.2 H1.5", stroke: buy ? "#148a4c" : "#c62828", "stroke-width": 0.9 }),
    );
    ticket.append(paper);
    this.ticketsLayer.append(ticket);
    while (this.ticketsLayer.childElementCount > MAX_TICKETS) this.ticketsLayer.firstElementChild?.remove();
  }

  shout(tick: Tick): void {
    if (tick.side === SIDE_NEWS) {
      this.el.classList.remove("shock");
      void this.el.getBoundingClientRect();
      this.el.classList.add("shock");
      this.figures.forEach((figure) => {
        figure.group.classList.remove("startle");
        void figure.group.getBoundingClientRect();
        figure.group.classList.add("startle");
      });
      return;
    }
    const figure = this.figures.get(tick.seat);
    if (!figure) return;
    const buy = tick.side === SIDE_BUY;
    this.dropTicket(tick.seat, buy);
    figure.bubbleText.textContent = `${buy ? "▲ Buy" : "▼ Sell"} ${tick.size}`;
    figure.bubbleShape.setAttribute("fill", buy ? "#2fbf71" : "#ef4b4b");
    figure.group.classList.remove("shout-buy", "shout-sell", "startle");
    void figure.group.getBoundingClientRect();
    figure.group.classList.add(buy ? "shout-buy" : "shout-sell");
    window.clearTimeout(figure.timer);
    figure.timer = window.setTimeout(() => figure.group.classList.remove("shout-buy", "shout-sell"), 1300);
  }
}
