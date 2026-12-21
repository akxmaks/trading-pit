import { SIDE_BUY, SIDE_NEWS, Table, Tick } from "../chain/codec";
import { headline } from "../game/headlines";
import { formatPrice } from "../game/view";
import { h } from "./dom";

const LIMIT = 14;

export class Tape {
  readonly el: HTMLElement;
  private list: HTMLElement;

  constructor() {
    this.list = h("ol", { class: "tape-list", "data-empty": "Fills and news print here as they happen." });
    this.el = h("section", { class: "tape", "aria-label": "Tape" }, h("h2", { class: "tape-title" }, "Tape"), this.list);
  }

  reset(): void {
    this.list.replaceChildren();
  }

  push(ticks: Tick[], table: Table): void {
    for (const tick of ticks) {
      const slip = tick.side === SIDE_NEWS ? this.news(tick) : this.fill(tick, table);
      this.list.prepend(slip);
    }
    while (this.list.children.length > LIMIT) this.list.lastElementChild?.remove();
  }

  private fill(tick: Tick, table: Table): HTMLElement {
    const seat = table.seats.find((candidate) => candidate.index === tick.seat);
    const buy = tick.side === SIDE_BUY;
    return h(
      "li",
      { class: `slip ${buy ? "slip-buy" : "slip-sell"}` },
      h("span", { class: "slip-who" }, seat?.name ?? "Trader"),
      h("span", { class: "slip-what" }, `${buy ? "bought" : "sold"} ${tick.size}`),
      h("span", { class: "slip-price" }, formatPrice(tick.price)),
    );
  }

  private news(tick: Tick): HTMLElement {
    const item = headline(tick.news);
    return h(
      "li",
      { class: `slip slip-news ${item.bps >= 0 ? "up" : "down"}` },
      h("span", { class: "slip-who" }, "Wire"),
      h("span", { class: "slip-what" }, item.text),
      h("span", { class: "slip-price" }, formatPrice(tick.price)),
    );
  }
}
