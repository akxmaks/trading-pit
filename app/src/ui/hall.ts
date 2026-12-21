import { TABLE_NAMES, explorerAddress } from "../config";
import { decodeSeason } from "../chain/codec";
import { seasonAddress } from "../chain/instructions";
import { rollup } from "../chain/rollup";
import { formatMoney } from "../game/view";
import { h } from "./dom";

const ago = (ts: number): string => {
  const seconds = Math.max(0, Math.round(Date.now() / 1000 - ts));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
  return `${Math.round(seconds / 86400)} d ago`;
};

export class SeasonBoard {
  readonly el: HTMLElement;
  private list: HTMLElement;
  private rounds: HTMLElement;
  private fills: HTMLElement;
  private timer = 0;

  constructor() {
    this.list = h("ol", { class: "season-list" }, h("li", { class: "season-empty" }, "Reading Solana devnet…"));
    this.rounds = h("strong", {}, "—");
    this.fills = h("strong", {}, "—");
    this.el = h(
      "section",
      { class: "season" },
      h(
        "div",
        { class: "season-head" },
        h("h2", {}, "Hall of fame on Solana"),
        h(
          "p",
          {},
          "Every closing bell runs a MagicBlock Magic Action. The rollup commits the table and calls the program on Solana devnet, which writes the round here. This list is read straight from the chain.",
        ),
        h(
          "dl",
          { class: "floor-stats" },
          h("div", {}, h("dt", {}, "Rounds written to Solana"), h("dd", {}, this.rounds)),
          h("div", {}, h("dt", {}, "Fills in those rounds"), h("dd", {}, this.fills)),
        ),
        h("a", { href: explorerAddress(seasonAddress.toBase58(), "base"), target: "_blank", rel: "noopener" }, "Season account on Solana Explorer"),
      ),
      this.list,
    );
    void this.refresh();
    this.timer = window.setInterval(() => void this.refresh(), 12_000);
  }

  private async refresh(): Promise<void> {
    try {
      const data = await rollup.readBase(seasonAddress);
      if (!data) return;
      const season = decodeSeason(data);
      this.rounds.textContent = season.rounds.toLocaleString("en-US");
      this.fills.textContent = season.fills.toLocaleString("en-US");
      if (!season.champions.length) {
        this.list.replaceChildren(h("li", { class: "season-empty" }, "No champion yet. Win a round in profit and your name goes on-chain first."));
        return;
      }
      this.list.replaceChildren(
        ...season.champions.map((champion, i) =>
          h(
            "li",
            { class: `season-row${i === 0 ? " is-top" : ""}` },
            h("span", { class: "season-rank" }, `${i + 1}`),
            h("span", { class: "season-name" }, champion.name, h("small", {}, `${TABLE_NAMES[champion.tableId] ?? `Pit ${champion.tableId}`}, round ${champion.round}, ${ago(champion.ts)}`)),
            h("span", { class: "season-pnl" }, formatMoney(champion.pnl)),
          ),
        ),
      );
    } catch {
      return;
    }
  }

  stop(): void {
    window.clearInterval(this.timer);
  }
}
