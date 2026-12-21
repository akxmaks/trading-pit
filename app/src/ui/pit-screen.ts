import { CONTRACT_CODE, TABLE_NAMES } from "../config";
import { SIDE_BUY, SIDE_NEWS, STATUS_CLOSED, STATUS_LIVE } from "../chain/codec";
import { Locals } from "../game/bots";
import { headline } from "../game/headlines";
import { loadProfile } from "../game/profile";
import { PitSession } from "../game/session";
import { PitView, formatClock, formatPrice } from "../game/view";
import { Board } from "./board";
import { Controls } from "./controls";
import { ICONS, h, icon } from "./dom";
import { flyTicket, quake, stamp } from "./effects";
import { PitFloor } from "./pit";
import { Results } from "./results";
import { sound } from "./sound";
import { Tape } from "./tape";
import { Ticker } from "./ticker";

export const mountPit = (root: HTMLElement, tableId: number): { dispose(): void } => {
  const session = new PitSession(tableId);
  const locals = new Locals(session);
  const profile = loadProfile();
  const board = new Board();
  const floor = new PitFloor();
  const tape = new Tape();
  const controls = new Controls((side, size) => void session.trade(side, size));
  const results = new Results({ ringBell: () => void ringBell(), lobby: () => (location.hash = "") }, TABLE_NAMES[tableId] ?? `Pit ${tableId}`);
  const ticker = new Ticker("Recent fills and news");
  ticker.replace([
    { label: CONTRACT_CODE, value: "pork bellies, March", tone: "plain" },
    { label: TABLE_NAMES[tableId] ?? `Pit ${tableId}`, value: "open outcry on the rollup", tone: "plain" },
    { label: "News", value: "drawn by VRF every 15 s", tone: "news" },
  ]);
  controls.bindSwipe(floor.el);

  const clock = h("strong", { class: "bar-clock" }, "--:--");
  const roundLabel = h("span", { class: "bar-round" }, "");
  const newsLabel = h("span", { class: "bar-news" }, "");
  const status = h("p", { class: "status-line", role: "status", "aria-live": "polite" }, "Connecting to the rollup");
  const flashText = h("strong", { class: "flash-text" }, "");
  const flashImpact = h("span", { class: "flash-impact" }, "");
  const flash = h("div", { class: "flash", hidden: true, role: "alert" }, h("span", { class: "flash-tag" }, "Flash"), flashText, flashImpact, h("span", { class: "flash-proof" }, "Drawn by VRF on the rollup"));
  const soundButton = h("button", { type: "button", class: "icon-button", "aria-label": "Sound", onclick: () => paintSound(sound.toggle()) });
  const paintSound = (muted: boolean) => soundButton.replaceChildren(icon(muted ? ICONS.mute : ICONS.sound, 20));
  paintSound(sound.muted);
  const crewButton = h("button", { type: "button", class: "chip-button", onclick: () => void toggleCrew() }, icon(ICONS.crew, 18), h("span", {}, "Call the locals"));
  const stageTitle = h("p", { class: "stage-title" }, "");
  const stageButton = h("button", { type: "button", class: "button-primary stage-button" }, "");
  const stage = h("div", { class: "stage", hidden: true }, stageTitle, stageButton);

  let flashTimer = 0;
  let lastRound = -1;
  let lastStatus = -1;
  let joining = false;

  const ringBell = async () => {
    stageButton.disabled = true;
    await session.ringBell();
    stageButton.disabled = false;
  };

  const takeSeat = async () => {
    if (joining) return;
    joining = true;
    stageButton.disabled = true;
    await session.join(profile.name, profile.jacket);
    stageButton.disabled = false;
    joining = false;
  };

  const toggleCrew = async () => {
    if (locals.running) {
      locals.dismiss();
      crewButton.classList.remove("is-on");
      crewButton.lastElementChild!.textContent = "Call the locals";
      return;
    }
    const joined = await locals.call(3);
    if (!joined) {
      status.textContent = "The locals are already on the floor, or the pit is full";
      return;
    }
    crewButton.classList.add("is-on");
    crewButton.lastElementChild!.textContent = "Locals trading";
  };

  const showFlash = (newsId: number) => {
    const item = headline(newsId);
    quake(screen, item.bps >= 0, Math.abs(item.bps) >= 1000);
    flashText.textContent = item.text;
    flashImpact.textContent = `${item.bps >= 0 ? "+" : "−"}${Math.abs(item.bps / 100).toFixed(1)}%`;
    flash.className = `flash ${item.bps >= 0 ? "up" : "down"}`;
    flash.hidden = false;
    sound.flash();
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => (flash.hidden = true), 5000);
  };

  const paintStage = (view: PitView) => {
    const seated = !!view.me;
    if (!seated && view.table.seatCount >= 8) {
      stage.hidden = true;
      status.textContent = "Every seat is taken. You are watching from the rail.";
      return;
    }
    stageButton.hidden = false;
    if (!seated) {
      stage.hidden = false;
      stageTitle.textContent = view.phase === "live" ? "A round is on. Step in and trade." : "Step into the pit to trade.";
      stageButton.textContent = `Take a seat as ${profile.name}`;
      stageButton.onclick = () => void takeSeat();
      return;
    }
    if (view.phase === "lobby" || view.phase === "closed") {
      stage.hidden = false;
      stageTitle.textContent = view.traders.length > 1 ? `${view.traders.length} traders on the floor` : "You are alone. Call the locals or invite a friend.";
      stageButton.textContent = "Ring the opening bell";
      stageButton.onclick = () => void ringBell();
      return;
    }
    if (view.phase === "bell") {
      stage.hidden = false;
      stageTitle.textContent = "Closing bell. Marking the books.";
      stageButton.hidden = true;
      return;
    }
    stage.hidden = true;
  };

  session.on("view", (view) => {
    board.update(view);
    floor.update(view);
    controls.update(view);
    results.update(view);
    paintStage(view);
    clock.textContent = view.phase === "live" ? formatClock(view.secondsLeft) : view.phase === "closed" ? "Closed" : view.phase === "bell" ? "Bell" : "1:30";
    clock.classList.toggle("urgent", view.phase === "live" && view.secondsLeft <= 10);
    roundLabel.textContent = view.table.round ? `Round ${view.table.round}` : "First round";
    newsLabel.textContent = view.phase === "live" ? (view.table.newsPending || view.newsIn === 0 ? "News on the wire" : `News in ${view.newsIn}s`) : "";
    if (view.table.round !== lastRound || view.table.status !== lastStatus) {
      if (lastStatus !== -1 && view.table.status === STATUS_LIVE && view.table.round !== lastRound) {
        sound.bell();
        stamp("Market open", "open");
        tape.reset();
        status.textContent = "Opening bell. Shout your trades.";
        root.classList.remove("bell-flash");
        void root.offsetWidth;
        root.classList.add("bell-flash");
      }
      if (lastStatus === STATUS_LIVE && view.table.status === STATUS_CLOSED) {
        sound.bell();
        stamp("Closing bell", "close");
      }
      lastRound = view.table.round;
      lastStatus = view.table.status;
    }
  });

  session.on("ticks", (ticks, table) => {
    tape.push(ticks, table);
    ticker.push(
      ticks.map((tick) => {
        if (tick.side === SIDE_NEWS) {
          const item = headline(tick.news);
          return { label: "Wire", value: `${item.text} ${item.bps >= 0 ? "+" : "−"}${Math.abs(item.bps / 100).toFixed(1)}%`, tone: "news" as const };
        }
        const name = table.seats.find((seat) => seat.index === tick.seat)?.name ?? "Trader";
        return { label: name, value: `${tick.size} @ ${formatPrice(tick.price)}`, tone: tick.side === SIDE_BUY ? ("up" as const) : ("down" as const) };
      }),
    );
    for (const tick of ticks) {
      floor.shout(tick);
      if (tick.side === SIDE_NEWS) showFlash(tick.news);
    }
    const mine = ticks.some((tick) => table.seats.find((seat) => seat.index === tick.seat)?.player === session.me);
    if (!mine && ticks.some((tick) => tick.side !== SIDE_NEWS)) sound.crowd();
  });

  session.on("fill", (result, side) => {
    if (!result.error) {
      flyTicket(controls.buttonFor(side), floor.myFigure(), side === SIDE_BUY);
      controls.showFill(result);
      sound.fill(side === SIDE_BUY);
    }
  });

  session.on("status", (message, tone) => {
    status.textContent = message;
    status.className = `status-line ${tone}`;
  });

  session.on("commit", (signature, viaAction) => results.setCommit(signature, viaAction));

  board.el.append(flash);
  const screen = h("div", { class: "pit-screen" });
  root.replaceChildren(screen);
  screen.append(
    h(
      "header",
      { class: "pit-bar" },
      h("a", { class: "icon-button", href: "#", "aria-label": "Back to the lobby" }, icon(ICONS.back, 20)),
      h("div", { class: "bar-title" }, h("strong", {}, TABLE_NAMES[tableId] ?? `Pit ${tableId}`), roundLabel),
      h("div", { class: "bar-time" }, clock, newsLabel),
      crewButton,
      soundButton,
    ),
    ticker.el,
    h(
      "div",
      { class: "pit-grid" },
      h("div", { class: "area-board" }, board.el),
      h("div", { class: "area-floor" }, h("div", { class: "floor-wrap" }, floor.el, stage), controls.el, status),
      h("div", { class: "area-tape" }, tape.el),
    ),
    results.el,
  );

  void session.open().then(async () => {
    status.textContent = "Connected to the rollup";
    const table = session.table;
    const seated = table?.seats.some((seat) => seat.player === session.me);
    if (table && !seated && table.seatCount < 8) await takeSeat();
  });

  const leaveFloor = () => {
    locals.dismiss();
    if (session.view()?.me) void session.leave();
  };
  window.addEventListener("pagehide", leaveFloor);

  return {
    dispose() {
      window.removeEventListener("pagehide", leaveFloor);
      leaveFloor();
      session.close();
      ticker.stop();
      window.clearTimeout(flashTimer);
    },
  };
};
