import { CONTRACT, JACKETS, PROGRAM_ID, TABLE_IDS, TABLE_NAMES, explorerAddress } from "../config";
import { SIDE_BUY, SIDE_SELL, STATUS_LIVE, Table, decodeTable } from "../chain/codec";
import { tableAddress } from "../chain/instructions";
import { rollup } from "../chain/rollup";
import { loadProfile, saveProfile } from "../game/profile";
import { PitView, Trader, formatClock, formatPct, formatPrice, phaseOf } from "../game/view";
import { h } from "./dom";
import { PitFloor } from "./pit";
import { SeasonBoard } from "./hall";
import { Ticker } from "./ticker";

const DEMO_NAMES = ["Big Al", "Rosie", "Lefty", "Moose", "Mags", "Duke"];

const demoView = (): PitView => {
  const traders: Trader[] = DEMO_NAMES.map((name, i) => ({
    index: [0, 1, 2, 3, 5, 6][i],
    player: `demo${i}`,
    name,
    cash: 0,
    position: 0,
    trades: 1,
    jacket: [5, 7, 6, 3, 1, 2][i],
    lastSide: 0,
    lastActive: 0,
    finalPnl: 0,
    pnl: [124000, 38000, -9000, 56000, -41000, 12000][i],
    rank: i + 1,
    isMe: false,
    isLocal: false,
  }));
  const table = { price: 10_412, history: [], tape: [], seats: traders, round: 1 } as unknown as Table;
  return { table, phase: "live", secondsLeft: 61, newsIn: 7, changePct: 4.12, traders, me: null };
};

export const mountLobby = (root: HTMLElement): { dispose(): void } => {
  const profile = loadProfile();
  const floor = new PitFloor();
  floor.update(demoView());
  const demoTimer = window.setInterval(() => {
    const seat = [0, 1, 2, 3, 5, 6][Math.floor(Math.random() * 6)];
    floor.shout({ seat, side: Math.random() < 0.55 ? SIDE_BUY : SIDE_SELL, size: 1 + Math.floor(Math.random() * 3), news: 0, price: 0, seq: 0 });
  }, 650);

  const nameInput = h("input", { class: "name-input", value: profile.name, maxlength: 16, autocomplete: "off", spellcheck: "false", "aria-label": "Trader name" });
  nameInput.addEventListener("input", () => saveProfile({ ...profile, name: nameInput.value || profile.name }));
  const swatches = h("div", { class: "swatches", role: "radiogroup", "aria-label": "Jacket color" });
  const paintSwatches = () =>
    swatches.replaceChildren(
      ...JACKETS.map((jacket, i) =>
        h("button", {
          type: "button",
          class: `swatch${i === profile.jacket ? " is-on" : ""}`,
          style: `--jacket:${jacket.color}`,
          role: "radio",
          "aria-checked": i === profile.jacket ? "true" : "false",
          "aria-label": `${jacket.name} jacket`,
          onclick: () => {
            profile.jacket = i;
            saveProfile({ name: nameInput.value || profile.name, jacket: i });
            paintSwatches();
          },
        }),
      ),
    );
  paintSwatches();

  const tableList = h("ol", { class: "table-list" });
  const ticker = new Ticker("Prices on the floor");
  const seasonBoard = new SeasonBoard();
  ticker.replace([{ label: CONTRACT, value: "open outcry on a MagicBlock Ephemeral Rollup", tone: "plain" }]);
  const statFills = h("strong", {}, "—");
  const statRounds = h("strong", {}, "—");
  const statFloor = h("strong", {}, "—");
  const stats = h(
    "dl",
    { class: "floor-stats" },
    h("div", {}, h("dt", {}, "Fills on-chain"), h("dd", {}, statFills)),
    h("div", {}, h("dt", {}, "Rounds settled"), h("dd", {}, statRounds)),
    h("div", {}, h("dt", {}, "On the floor now"), h("dd", {}, statFloor)),
  );
  const enter = (id: number) => {
    saveProfile({ name: nameInput.value.trim() || profile.name, jacket: profile.jacket });
    location.hash = `#/pit/${id}`;
  };

  const row = (id: number, table: Table | null) => {
    const now = rollup.now();
    const phase = table ? phaseOf(table, now) : "lobby";
    const status = !table
      ? "Opening soon"
      : phase === "live"
        ? `Live, ${formatClock(Math.max(0, Math.ceil(table.endTs - now)))} left`
        : phase === "closed"
          ? `Round ${table.round} just closed`
          : phase === "bell"
            ? "Closing bell"
            : "Waiting for the bell";
    const change = table ? ((table.price - table.openPrice) / table.openPrice) * 100 : 0;
    return h(
      "li",
      { class: `table-row phase-${phase}` },
      h("div", { class: "table-name" }, h("strong", {}, TABLE_NAMES[id]), h("span", {}, status)),
      h(
        "div",
        { class: "table-crowd", "aria-label": `${table?.seatCount ?? 0} of 8 traders` },
        ...Array.from({ length: 8 }, (_, i) => {
          const seat = table?.seats[i];
          return h("span", { class: `dot${seat ? " taken" : ""}`, style: seat ? `--jacket:${JACKETS[seat.jacket % 8].color}` : undefined });
        }),
      ),
      h("div", { class: "table-price" }, h("strong", {}, table ? formatPrice(table.price) : "—"), h("span", { class: change > 0 ? "up" : change < 0 ? "down" : "" }, table ? formatPct(change) : "")),
      h("button", { type: "button", class: "button-primary", onclick: () => enter(id) }, table && table.status === STATUS_LIVE ? "Jump in" : "Enter"),
    );
  };

  const refresh = async () => {
    try {
      const datas = await rollup.readMany(TABLE_IDS.map(tableAddress));
      const tables = datas.map((data) => (data ? decodeTable(data) : null));
      tableList.replaceChildren(...TABLE_IDS.map((id, i) => row(id, tables[i])));
      const live = tables.filter((table): table is Table => table !== null);
      statFills.textContent = live.reduce((sum, table) => sum + table.totalTrades, 0).toLocaleString("en-US");
      statRounds.textContent = live.reduce((sum, table) => sum + table.roundsPlayed, 0).toLocaleString("en-US");
      statFloor.textContent = live.reduce((sum, table) => sum + table.seatCount, 0).toLocaleString("en-US");
      ticker.replace(
        TABLE_IDS.flatMap((id, i) => {
          const table = tables[i];
          if (!table) return [];
          const change = ((table.price - table.openPrice) / table.openPrice) * 100;
          return [{ label: TABLE_NAMES[id], value: `${formatPrice(table.price)} ${formatPct(change)}`, tone: change > 0 ? ("up" as const) : change < 0 ? ("down" as const) : ("plain" as const) }];
        }),
      );
    } catch {
      tableList.replaceChildren(h("li", { class: "table-row" }, "Cannot reach the rollup right now. Retrying."));
    }
  };
  tableList.replaceChildren(...TABLE_IDS.map((id) => row(id, null)));
  void rollup.warm().then(refresh);
  const refreshTimer = window.setInterval(() => void refresh(), 2500);

  root.replaceChildren(
    h(
      "main",
      { class: "lobby" },
      h(
        "header",
        { class: "hero" },
        h(
          "div",
          { class: "hero-copy" },
          h("h1", { class: "hero-title" }, "Trading Pit"),
          h(
            "p",
            { class: "hero-lead" },
            `Eight traders. One ${CONTRACT.toLowerCase()} contract. Ninety seconds. Shout buy or sell with a tap and push the price yourself. Every shout is a real transaction on a MagicBlock Ephemeral Rollup, and the market news is drawn by verifiable randomness.`,
          ),
          h(
            "div",
            { class: "badge-form" },
            h("label", { class: "field" }, h("span", {}, "Name on your badge"), nameInput),
            h("div", { class: "field" }, h("span", {}, "Jacket"), swatches),
          ),
        ),
        h("div", { class: "hero-pit" }, floor.el),
      ),
      ticker.el,
      h("section", { class: "tables" }, h("div", { class: "tables-head" }, h("h2", {}, "Pick a pit"), stats), tableList),
      seasonBoard.el,
      h(
        "section",
        { class: "how" },
        h("div", {}, h("h3", {}, "No wallet, no gas"), h("p", {}, "Your browser holds a session key with zero SOL. Trades run on the rollup, where transactions are free and land in tens of milliseconds.")),
        h("div", {}, h("h3", {}, "News you cannot rig"), h("p", {}, "Every fifteen seconds the pit asks MagicBlock's VRF oracle for randomness. The callback picks a headline and shocks the price for everyone at once.")),
        h("div", {}, h("h3", {}, "Settled by Magic Actions"), h("p", {}, "At the closing bell the program marks every book to the last price and commits the table. A Magic Action then runs on Solana devnet and writes the winner into the season hall of fame.")),
      ),
      h(
        "footer",
        { class: "lobby-foot" },
        h("a", { href: explorerAddress(PROGRAM_ID.toBase58(), "base"), target: "_blank", rel: "noopener" }, "Program on Solana devnet"),
        h("a", { href: "https://github.com/akxmaks/trading-pit", target: "_blank", rel: "noopener" }, "Source code"),
      ),
    ),
  );

  return {
    dispose() {
      window.clearInterval(demoTimer);
      window.clearInterval(refreshTimer);
      ticker.stop();
      seasonBoard.stop();
    },
  };
};
