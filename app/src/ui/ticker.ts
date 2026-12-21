import { h } from "./dom";

export type TickerItem = { label: string; value: string; tone: "up" | "down" | "news" | "plain" };

const SPEED = 46;

export class Ticker {
  readonly el: HTMLElement;
  private track: HTMLElement;
  private offset = 0;
  private last = 0;
  private frame = 0;
  private queue: TickerItem[] = [];

  constructor(label: string) {
    this.track = h("div", { class: "ticker-track" });
    this.el = h("div", { class: "ticker", role: "marquee", "aria-label": label }, this.track);
    this.frame = requestAnimationFrame((time) => this.step(time));
  }

  push(items: TickerItem[]): void {
    this.queue.unshift(...items);
    if (this.queue.length > 40) this.queue.length = 40;
    this.fill();
  }

  replace(items: TickerItem[]): void {
    this.queue = [...items];
    const visible = (this.el.clientWidth || 600) + this.offset;
    [...this.track.children].forEach((child) => {
      if ((child as HTMLElement).offsetLeft > visible) child.remove();
    });
    this.fill();
  }

  private node(item: TickerItem): HTMLElement {
    const arrow = item.tone === "up" ? "▲" : item.tone === "down" ? "▼" : item.tone === "news" ? "●" : "";
    return h("span", { class: `ticker-item ${item.tone}` }, h("b", {}, item.label), ` ${arrow} ${item.value}`);
  }

  private fill(): void {
    const width = this.el.clientWidth || 600;
    let guard = 0;
    while (this.queue.length && this.track.scrollWidth - this.offset < width * 2 && guard++ < 60) {
      const item = this.queue.shift() as TickerItem;
      this.track.append(this.node(item));
      this.queue.push(item);
    }
  }

  private step(time: number): void {
    const delta = this.last ? Math.min(time - this.last, 64) : 16;
    this.last = time;
    this.offset += (SPEED * delta) / 1000;
    const first = this.track.firstElementChild as HTMLElement | null;
    if (first && this.offset > first.offsetWidth) {
      this.offset -= first.offsetWidth;
      first.remove();
    }
    this.fill();
    this.track.style.transform = `translateX(${-this.offset}px)`;
    this.frame = requestAnimationFrame((next) => this.step(next));
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
  }
}
