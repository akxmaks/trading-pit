import { CONTRACT, CONTRACT_CODE } from "../config";
import { SIDE_NEWS } from "../chain/codec";
import { PitView, formatPct, formatPrice } from "../game/view";
import { h } from "./dom";

export class Board {
  readonly el: HTMLElement;
  private price: HTMLElement;
  private change: HTMLElement;
  private range: HTMLElement;
  private canvas: HTMLCanvasElement;
  private lastPrice = 0;
  private lastDraw = "";

  constructor() {
    this.price = h("div", { class: "board-price" }, "100.00");
    this.change = h("div", { class: "board-change" }, "+0.00%");
    this.range = h("div", { class: "board-range" }, "");
    this.canvas = h("canvas", { class: "board-chart", "aria-hidden": "true" });
    this.el = h(
      "section",
      { class: "board", "aria-label": "Price board" },
      h("div", { class: "board-head" }, h("span", { class: "board-contract" }, CONTRACT), h("span", { class: "board-code" }, CONTRACT_CODE)),
      h("div", { class: "board-quote" }, this.price, h("div", { class: "board-side" }, this.change, this.range)),
      this.canvas,
    );
    new ResizeObserver(() => {
      this.lastDraw = "";
    }).observe(this.canvas);
  }

  update(view: PitView): void {
    const { table } = view;
    this.price.textContent = formatPrice(table.price);
    if (this.lastPrice && table.price !== this.lastPrice) {
      const up = table.price > this.lastPrice;
      this.price.classList.remove("tick-up", "tick-down");
      void this.price.offsetWidth;
      this.price.classList.add(up ? "tick-up" : "tick-down");
    }
    this.lastPrice = table.price;
    this.change.textContent = formatPct(view.changePct);
    this.change.className = `board-change ${view.changePct > 0 ? "up" : view.changePct < 0 ? "down" : ""}`;
    this.range.textContent = `High ${formatPrice(table.high)}  Low ${formatPrice(table.low)}`;
    const key = `${table.round}:${table.tradeSeq}:${this.canvas.clientWidth}`;
    if (key !== this.lastDraw) {
      this.lastDraw = key;
      this.draw(view);
    }
  }

  private draw(view: PitView): void {
    const { table } = view;
    const ratio = window.devicePixelRatio || 1;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);
    const points = table.history.length > 1 ? table.history : [table.openPrice, table.price];
    const open = table.openPrice;
    const min = Math.min(...points, open);
    const max = Math.max(...points, open);
    const span = Math.max(max - min, open * 0.01);
    const pad = 10;
    const x = (i: number) => pad + (i / Math.max(points.length - 1, 1)) * (width - pad * 2);
    const y = (value: number) => height - pad - ((value - min) / span) * (height - pad * 2);

    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y(open));
    ctx.lineTo(width - pad, y(open));
    ctx.stroke();
    ctx.setLineDash([]);

    const ticks = table.tape;
    ticks.forEach((tick, i) => {
      if (tick.side !== SIDE_NEWS) return;
      const index = points.length - (ticks.length - i);
      if (index < 0) return;
      ctx.fillStyle = "rgba(255,178,30,0.16)";
      ctx.fillRect(x(index) - 1, pad, 2, height - pad * 2);
    });

    const up = table.price >= open;
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, up ? "rgba(47,191,113,0.28)" : "rgba(239,75,75,0.28)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath();
    points.forEach((value, i) => (i ? ctx.lineTo(x(i), y(value)) : ctx.moveTo(x(i), y(value))));
    ctx.lineTo(x(points.length - 1), height);
    ctx.lineTo(x(0), height);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    points.forEach((value, i) => (i ? ctx.lineTo(x(i), y(value)) : ctx.moveTo(x(i), y(value))));
    ctx.strokeStyle = "#ffb21e";
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(255,178,30,0.7)";
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    const lastX = x(points.length - 1);
    const lastY = y(points[points.length - 1]);
    ctx.fillStyle = "rgba(255,178,30,0.25)";
    ctx.beginPath();
    ctx.arc(lastX, lastY, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffb21e";
    ctx.beginPath();
    ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
