import { JACKETS, explorerAddress, explorerTx } from "../config";
import { PitView, formatMoney } from "../game/view";
import { h } from "./dom";
import { confetti } from "./effects";

type Actions = { ringBell: () => void; lobby: () => void };

export class Results {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private shownRound = -1;
  private commitSignature = "";

  constructor(private readonly actions: Actions) {
    this.body = h("div", { class: "results-card" });
    this.el = h("div", { class: "results", hidden: true, role: "dialog", "aria-modal": "true", "aria-label": "Round result" }, this.body);
  }

  setCommit(signature: string): void {
    this.commitSignature = signature;
    this.shownRound = -1;
  }

  update(view: PitView, tableAddress: string): void {
    const fresh = Date.now() / 1000 - view.table.endTs < 75;
    const show = view.phase === "closed" && (fresh || (view.me?.trades ?? 0) > 0);
    this.el.hidden = !show;
    if (!show || this.shownRound === view.table.round) return;
    this.shownRound = view.table.round;
    const traders = view.traders.filter((trader) => trader.trades > 0);
    const winner = traders[0];
    const headline = winner
      ? `${winner.isMe ? "You take" : `${winner.name} takes`} round ${view.table.round}, ${formatMoney(winner.pnl)}`
      : `Round ${view.table.round} closed with no trades`;
    const rows = view.traders.map((trader) =>
      h(
        "li",
        { class: `result-row${trader.isMe ? " is-me" : ""}${trader.rank <= 3 && trader.trades > 0 ? ` medal-${trader.rank}` : ""}` },
        h("span", { class: "result-rank" }, `${trader.rank}`),
        h("span", { class: "result-jacket", style: `background:${JACKETS[trader.jacket % JACKETS.length].color}` }),
        h("span", { class: "result-name" }, trader.isMe ? `${trader.name} (you)` : trader.name),
        h("span", { class: "result-trades" }, `${trader.trades} fills`),
        h("span", { class: `result-pnl ${trader.pnl > 0 ? "up" : trader.pnl < 0 ? "down" : ""}` }, formatMoney(trader.pnl)),
      ),
    );
    const hall = view.table.hall.map((entry, i) =>
      h("li", { class: "hall-row" }, h("span", {}, `${i + 1}. ${entry.name}`), h("span", {}, `round ${entry.round}`), h("span", { class: "up" }, formatMoney(entry.pnl))),
    );
    const proof = this.commitSignature
      ? h("a", { href: explorerTx(this.commitSignature, "rollup"), target: "_blank", rel: "noopener" }, "Commit transaction")
      : null;
    const parts: (Node | null)[] = [
      h("p", { class: "results-kicker" }, "Closing bell"),
      h("h2", { class: "results-title" }, headline),
      h("ol", { class: "result-list" }, ...rows),
      hall.length ? h("div", { class: "hall" }, h("h3", {}, "Best rounds at this table"), h("ol", {}, ...hall)) : null,
      h(
        "p",
        { class: "results-proof" },
        "Books are marked to the last price on the rollup and committed to Solana. ",
        h("a", { href: explorerAddress(tableAddress, "base"), target: "_blank", rel: "noopener" }, "Table on Solana devnet"),
        proof ? " · " : null,
        proof,
      ),
      h(
        "div",
        { class: "results-actions" },
        h("button", { type: "button", class: "button-primary", onclick: () => this.actions.ringBell() }, "Ring the bell again"),
        h("button", { type: "button", class: "button-quiet", onclick: () => this.actions.lobby() }, "Back to the lobby"),
      ),
    ];
    this.body.replaceChildren(...parts.filter((part): part is Node => part !== null));
    if (winner) confetti(this.el, winner.isMe ? 80 : 46);
  }
}
