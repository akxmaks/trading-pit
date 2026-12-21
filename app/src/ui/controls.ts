import { MAX_CLIP, MAX_POSITION, explorerTx } from "../config";
import { SIDE_BUY, SIDE_SELL } from "../chain/codec";
import { SendResult } from "../chain/rollup";
import { PitView, formatMoney } from "../game/view";
import { ICONS, h, icon } from "./dom";

type Trade = (side: number, size: number) => void;

export class Controls {
  readonly el: HTMLElement;
  private clip = 1;
  private buy: HTMLButtonElement;
  private sell: HTMLButtonElement;
  private clipButtons: HTMLButtonElement[] = [];
  private meterFill: HTMLElement;
  private meterLabel: HTMLElement;
  private pnl: HTMLElement;
  private rank: HTMLElement;
  private latency: HTMLAnchorElement;
  private enabled = false;

  constructor(private readonly onTrade: Trade) {
    this.sell = h(
      "button",
      { class: "shout shout-sell", type: "button", onclick: () => this.fire(SIDE_SELL) },
      icon(ICONS.palmOut, 30),
      h("span", { class: "shout-word" }, "Sell"),
      h("span", { class: "shout-hint" }, "palms out · ↓"),
    );
    this.buy = h(
      "button",
      { class: "shout shout-buy", type: "button", onclick: () => this.fire(SIDE_BUY) },
      icon(ICONS.palmIn, 30),
      h("span", { class: "shout-word" }, "Buy"),
      h("span", { class: "shout-hint" }, "palms in · ↑"),
    );
    const clipRow = h("div", { class: "clip", role: "group", "aria-label": "Lots per trade" });
    for (let size = 1; size <= MAX_CLIP; size++) {
      const button = h("button", { type: "button", class: "clip-button", onclick: () => this.setClip(size) }, `${size}`);
      this.clipButtons.push(button);
      clipRow.append(button);
    }
    clipRow.prepend(h("span", { class: "clip-label" }, "Lots"));
    this.meterFill = h("div", { class: "meter-fill" });
    this.meterLabel = h("span", { class: "meter-label" }, "Flat");
    this.pnl = h("span", { class: "me-pnl" }, "$0");
    this.rank = h("span", { class: "me-rank" }, "");
    this.latency = h("a", { class: "latency", target: "_blank", rel: "noopener" }, "");
    this.el = h(
      "section",
      { class: "controls", "aria-label": "Your trades" },
      h(
        "div",
        { class: "me" },
        h("div", { class: "me-book" }, this.pnl, h("div", { class: "me-sub" }, this.rank, this.latency)),
        h("div", { class: "meter", title: `Position limit ${MAX_POSITION} lots each way` }, h("div", { class: "meter-track" }, h("div", { class: "meter-mid" }), this.meterFill), this.meterLabel),
      ),
      h("div", { class: "shouts" }, this.sell, clipRow, this.buy),
    );
    this.setClip(1);
    window.addEventListener("keydown", (event) => this.key(event));
  }

  private key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if (["arrowup", "w", "k"].includes(key)) this.fire(SIDE_BUY, event);
    else if (["arrowdown", "s", "j"].includes(key)) this.fire(SIDE_SELL, event);
    else if (["1", "2", "3"].includes(key)) this.setClip(Number(key));
  }

  bindSwipe(surface: HTMLElement | SVGElement): void {
    let startY = 0;
    let startX = 0;
    surface.addEventListener("touchstart", (event) => {
      const touch = (event as TouchEvent).touches[0];
      startY = touch.clientY;
      startX = touch.clientX;
    }, { passive: true });
    surface.addEventListener("touchend", (event) => {
      const touch = (event as TouchEvent).changedTouches[0];
      const dy = touch.clientY - startY;
      if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(touch.clientX - startX)) return;
      this.fire(dy < 0 ? SIDE_BUY : SIDE_SELL);
    });
  }

  private setClip(size: number): void {
    this.clip = size;
    this.clipButtons.forEach((button, i) => button.classList.toggle("is-on", i + 1 === size));
  }

  private fire(side: number, event?: Event): void {
    if (!this.enabled) return;
    event?.preventDefault();
    const button = side === SIDE_BUY ? this.buy : this.sell;
    button.classList.remove("pressed");
    void button.offsetWidth;
    button.classList.add("pressed");
    navigator.vibrate?.(12);
    this.onTrade(side, this.clip);
  }

  buttonFor(side: number): HTMLButtonElement {
    return side === SIDE_BUY ? this.buy : this.sell;
  }

  showFill(result: SendResult): void {
    if (result.error || !result.signature) return;
    this.latency.textContent = `filled in ${result.ms} ms`;
    this.latency.href = explorerTx(result.signature, "rollup");
    this.latency.classList.remove("lit");
    void this.latency.offsetWidth;
    this.latency.classList.add("lit");
  }

  update(view: PitView): void {
    const me = view.me;
    this.enabled = view.phase === "live" && !!me;
    this.el.classList.toggle("is-off", !this.enabled);
    this.buy.disabled = !this.enabled;
    this.sell.disabled = !this.enabled;
    const position = me?.position ?? 0;
    const share = Math.abs(position) / MAX_POSITION;
    this.meterFill.style.width = `${share * 50}%`;
    this.meterFill.style.left = position >= 0 ? "50%" : `${50 - share * 50}%`;
    this.meterFill.className = `meter-fill ${position > 0 ? "long" : position < 0 ? "short" : ""}`;
    this.meterLabel.textContent = position === 0 ? "Flat" : `${position > 0 ? "Long" : "Short"} ${Math.abs(position)}`;
    this.pnl.textContent = formatMoney(me?.pnl ?? 0);
    this.pnl.className = `me-pnl ${me && me.pnl > 0 ? "up" : me && me.pnl < 0 ? "down" : ""}`;
    this.rank.textContent = me ? `Rank ${me.rank} of ${view.traders.length}` : "Watching";
  }
}
