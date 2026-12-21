import { JACKETS, explorerAddress, explorerTx } from "../config";
import { seasonAddress } from "../chain/instructions";
import { PitView, formatMoney } from "../game/view";
import { h } from "./dom";
import { confetti } from "./effects";
import { RoundCard, postOnX, shareCard } from "./share";

type Actions = { ringBell: () => void; lobby: () => void };

export class Results {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private shownRound = -1;
  private celebratedRound = -1;
  private commit: { signature: string; viaAction: boolean } | null = null;
  private lastView: PitView | null = null;

  constructor(
    private readonly actions: Actions,
    private readonly pitName: string,
  ) {
    this.body = h("div", { class: "results-card" });
    this.el = h("div", { class: "results", hidden: true, role: "dialog", "aria-modal": "true", "aria-label": "Round result" }, this.body);
  }

  setCommit(signature: string, viaAction: boolean): void {
    this.commit = { signature, viaAction };
    if (this.lastView && !this.el.hidden) this.render(this.lastView);
  }

  update(view: PitView): void {
    this.lastView = view;
    const fresh = Date.now() / 1000 - view.table.endTs < 75;
    const show = view.phase === "closed" && (fresh || (view.me?.trades ?? 0) > 0);
    this.el.hidden = !show;
    if (!show) {
      if (view.phase === "live") this.commit = null;
      return;
    }
    if (this.shownRound === view.table.round) return;
    this.shownRound = view.table.round;
    this.render(view);
  }

  private card(view: PitView): RoundCard | null {
    const me = view.me;
    if (!me || me.trades === 0) return null;
    return {
      name: me.name,
      pnl: me.pnl,
      rank: me.rank,
      traders: view.traders.filter((trader) => trader.trades > 0).length,
      pit: this.pitName,
      round: view.table.round,
      jacket: me.jacket,
      fills: me.trades,
    };
  }

  private render(view: PitView): void {
    const traders = view.traders.filter((trader) => trader.trades > 0);
    const winner = traders[0];
    const title = winner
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
    const card = this.card(view);
    const seasonLink = (label: string) =>
      h("a", { href: explorerAddress(seasonAddress.toBase58(), "base"), target: "_blank", rel: "noopener" }, label);
    const commitLink = (label: string) =>
      this.commit ? h("a", { href: explorerTx(this.commit.signature, "rollup"), target: "_blank", rel: "noopener" }, label) : null;
    const settled = this.commit?.viaAction
      ? h(
          "p",
          { class: "results-proof action" },
          h("strong", {}, "Settled on Solana by a Magic Action. "),
          "The closing bell committed the table, and the rollup ran an instruction on Solana that wrote this round into the ",
          seasonLink("season hall of fame"),
          ". ",
          commitLink("Bell transaction"),
        )
      : h(
          "p",
          { class: "results-proof" },
          "Books are marked to the last price on the rollup and committed to Solana. ",
          seasonLink("Season hall of fame on Solana"),
          this.commit ? " · " : null,
          commitLink("Commit transaction"),
        );
    const parts: (Node | null)[] = [
      h("p", { class: "results-kicker" }, "Closing bell"),
      h("h2", { class: "results-title" }, title),
      h("ol", { class: "result-list" }, ...rows),
      card
        ? h(
            "div",
            { class: "share-row" },
            h("button", { type: "button", class: "button-share", onclick: () => void shareCard(card) }, "Share my result card"),
            h("button", { type: "button", class: "button-quiet", onclick: () => postOnX(card) }, "Post on X"),
          )
        : null,
      hall.length ? h("div", { class: "hall" }, h("h3", {}, "Best rounds at this table"), h("ol", {}, ...hall)) : null,
      settled,
      h(
        "div",
        { class: "results-actions" },
        h("button", { type: "button", class: "button-primary", onclick: () => this.actions.ringBell() }, "Ring the bell again"),
        h("button", { type: "button", class: "button-quiet", onclick: () => this.actions.lobby() }, "Back to the lobby"),
      ),
    ];
    this.body.replaceChildren(...parts.filter((part): part is Node => part !== null));
    if (winner && this.celebratedRound !== view.table.round) {
      this.celebratedRound = view.table.round;
      confetti(this.el, winner.isMe ? 80 : 46);
    }
  }
}
