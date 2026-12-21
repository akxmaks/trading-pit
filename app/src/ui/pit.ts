import { JACKETS, MAX_SEATS } from "../config";
import { SIDE_BUY, SIDE_NEWS, Tick } from "../chain/codec";
import { PitView, Trader, formatMoney } from "../game/view";
import { clear, s } from "./dom";

const SKIN = ["#f1c9a5", "#d9a77c", "#a8714a", "#7a4b2a", "#f6d5b8", "#c58c5c", "#8d5a37", "#e8b994"];
const SIZE = 400;
const CENTER = SIZE / 2;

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

type Figure = { group: SVGElement; bubble: SVGElement; bubbleText: SVGElement; label: SVGElement; pnl: SVGElement; timer?: number };

export class PitFloor {
  readonly el: SVGElement;
  private seatsLayer: SVGElement;
  private figures = new Map<number, Figure>();
  private centerPrice: SVGElement;
  private centerNote: SVGElement;
  private signature = "";
  private anchorSeat = 0;

  constructor() {
    this.el = s("svg", { viewBox: `0 0 ${SIZE} ${SIZE}`, class: "pit-floor", role: "img", "aria-label": "Trading pit" });
    const rings = s("g", { class: "rings" });
    rings.append(
      s("polygon", { points: octagon(196), class: "rail" }),
      s("polygon", { points: octagon(184), class: "step step-1" }),
      s("polygon", { points: octagon(140), class: "step step-2" }),
      s("polygon", { points: octagon(98), class: "step step-3" }),
      s("polygon", { points: octagon(58), class: "well" }),
    );
    this.centerPrice = s("text", { x: CENTER, y: CENTER + 4, class: "well-price", "text-anchor": "middle" }, "—");
    this.centerNote = s("text", { x: CENTER, y: CENTER + 24, class: "well-note", "text-anchor": "middle" }, "");
    this.seatsLayer = s("g", { class: "seats" });
    this.el.append(rings, this.centerPrice, this.centerNote, this.seatsLayer);
  }

  private spot(seatIndex: number) {
    const angle = Math.PI / 2 + ((seatIndex - this.anchorSeat) * 2 * Math.PI) / MAX_SEATS;
    return { x: CENTER + 158 * Math.cos(angle), y: CENTER + 158 * Math.sin(angle) - 6 };
  }

  private build(trader: Trader): Figure {
    const jacket = JACKETS[trader.jacket % JACKETS.length];
    const { x, y } = this.spot(trader.index);
    const group = s("g", { class: `trader${trader.isMe ? " is-me" : ""}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
    const arm = s("g", { class: "arm" });
    arm.append(
      s("path", { d: "M13 2 L23 -20", stroke: jacket.color, "stroke-width": 8, "stroke-linecap": "round", fill: "none" }),
      s("circle", { cx: 23.5, cy: -23, r: 4.5, fill: SKIN[trader.index % SKIN.length] }),
    );
    const bubble = s("g", { class: "bubble" });
    const bubbleText = s("text", { x: 0, y: -44, "text-anchor": "middle" }, "");
    bubble.append(s("rect", { x: -27, y: -60, width: 54, height: 22, rx: 4 }), bubbleText);
    const label = s("text", { x: 0, y: 44, class: "trader-name", "text-anchor": "middle" }, trader.name.slice(0, 10));
    const pnl = s("text", { x: 0, y: 58, class: "trader-pnl", "text-anchor": "middle" }, "");
    group.append(
      s("ellipse", { cx: 0, cy: 30, rx: 22, ry: 6, class: "shadow" }),
      arm,
      s("path", { d: "M-21 28 Q-23 2 -12 -3 L12 -3 Q23 2 21 28 Z", fill: jacket.color, class: "jacket" }),
      s("path", { d: "M-6 -3 L0 11 L6 -3", fill: "none", stroke: jacket.ink, "stroke-width": 1.6, opacity: 0.7 }),
      s("rect", { x: -17, y: 6, width: 15, height: 9, rx: 1.5, class: "badge" }),
      s("text", { x: -9.5, y: 13.2, class: "badge-code", "text-anchor": "middle" }, badge(trader.name)),
      s("circle", { cx: 0, cy: -14, r: 10.5, fill: SKIN[trader.index % SKIN.length] }),
      s("path", { d: "M-10 -17 Q0 -29 10 -17", fill: "#2b2118", opacity: 0.85 }),
      label,
      pnl,
      bubble,
    );
    return { group, bubble, bubbleText, label, pnl };
  }

  update(view: PitView): void {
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
        this.seatsLayer.append(s("circle", { cx: x, cy: y + 8, r: 16, class: "open-seat" }));
      }
      for (const trader of view.traders) {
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

  shout(tick: Tick): void {
    if (tick.side === SIDE_NEWS) {
      this.el.classList.remove("shock");
      void this.el.getBoundingClientRect();
      this.el.classList.add("shock");
      return;
    }
    const figure = this.figures.get(tick.seat);
    if (!figure) return;
    const buy = tick.side === SIDE_BUY;
    figure.bubbleText.textContent = `${buy ? "Buy" : "Sell"} ${tick.size}`;
    figure.group.classList.remove("shout-buy", "shout-sell");
    void figure.group.getBoundingClientRect();
    figure.group.classList.add(buy ? "shout-buy" : "shout-sell");
    window.clearTimeout(figure.timer);
    figure.timer = window.setTimeout(() => figure.group.classList.remove("shout-buy", "shout-sell"), 1300);
  }
}
