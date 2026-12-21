import { Keypair } from "@solana/web3.js";
import { botKey } from "../chain/burner";
import { SIDE_BUY, SIDE_NEWS, SIDE_SELL, STATUS_LIVE, Table } from "../chain/codec";
import { joinIx, leaveIx, tradeIx } from "../chain/instructions";
import { rollup } from "../chain/rollup";
import { MAX_POSITION } from "../config";
import { PitSession } from "./session";

type Style = "momentum" | "fader" | "noise";

type Local = { key: Keypair; name: string; jacket: number; style: Style; timer: number | undefined };

const ROSTER: { name: string; jacket: number; style: Style }[] = [
  { name: "Big Al", jacket: 5, style: "momentum" },
  { name: "Rosie", jacket: 7, style: "fader" },
  { name: "Lefty", jacket: 6, style: "noise" },
  { name: "Moose", jacket: 3, style: "momentum" },
];

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

export class Locals {
  private crew: Local[] = [];
  running = false;

  constructor(private readonly session: PitSession) {}

  keys(): string[] {
    return this.crew.map((local) => local.key.publicKey.toBase58());
  }

  async call(count = 3): Promise<number> {
    if (this.running) return this.crew.length;
    const table = this.session.table;
    const mine = new Set(ROSTER.map((_, index) => botKey(index).publicKey.toBase58()));
    const onFloor = new Set(table?.seats.filter((seat) => !mine.has(seat.player)).map((seat) => seat.name) ?? []);
    const free = 8 - (table?.seatCount ?? 0);
    this.crew = ROSTER.map((member, index) => ({ ...member, key: botKey(index), timer: undefined }))
      .filter((local) => !onFloor.has(local.name))
      .slice(0, Math.min(count, Math.max(free, 0) + this.crew.length));
    if (!this.crew.length) return 0;
    this.running = true;
    this.session.setLocals(this.keys());
    await Promise.all(
      this.crew
        .filter((local) => !table?.seats.some((seat) => seat.player === local.key.publicKey.toBase58()))
        .map((local) => rollup.send(local.key, [joinIx(local.key.publicKey, this.session.address, local.name, local.jacket)])),
    );
    this.crew.forEach((local) => this.schedule(local));
    return this.crew.length;
  }

  dismiss(): void {
    if (!this.running) return;
    this.running = false;
    this.crew.forEach((local) => {
      window.clearTimeout(local.timer);
      void rollup.send(local.key, [leaveIx(local.key.publicKey, this.session.address)]);
    });
    this.crew = [];
    this.session.setLocals([]);
  }

  private schedule(local: Local): void {
    if (!this.running) return;
    const delay = 700 + Math.random() * 1900;
    local.timer = window.setTimeout(() => void this.act(local).finally(() => this.schedule(local)), delay);
  }

  private async act(local: Local): Promise<void> {
    const table = this.session.table;
    if (!table || table.status !== STATUS_LIVE || rollup.now() >= table.endTs) return;
    const seat = table.seats.find((candidate) => candidate.player === local.key.publicKey.toBase58());
    if (!seat) {
      await rollup.send(local.key, [joinIx(local.key.publicKey, this.session.address, local.name, local.jacket)]);
      return;
    }
    const side = this.decide(local.style, table, seat.position);
    if (!side) return;
    const size = pick([1, 1, 1, 2, 2, 3]);
    const next = seat.position + (side === SIDE_BUY ? size : -size);
    if (Math.abs(next) > MAX_POSITION) return;
    await rollup.send(local.key, [tradeIx(local.key.publicKey, this.session.address, side, size)]);
  }

  private decide(style: Style, table: Table, position: number): number | null {
    const recent = table.tape.slice(-4);
    const lastNews = [...recent].reverse().find((tick) => tick.side === SIDE_NEWS);
    const flow = recent.reduce((sum, tick) => sum + (tick.side === SIDE_BUY ? 1 : tick.side === SIDE_SELL ? -1 : 0), 0);
    const drift = table.price - (table.history[Math.max(0, table.history.length - 6)] ?? table.price);
    if (Math.abs(position) >= MAX_POSITION - 1 && Math.random() < 0.6) return position > 0 ? SIDE_SELL : SIDE_BUY;
    if (style === "momentum") {
      if (lastNews && Math.random() < 0.7) return table.lastNewsBps > 0 ? SIDE_BUY : SIDE_SELL;
      if (drift !== 0) return drift > 0 ? SIDE_BUY : SIDE_SELL;
      return flow >= 0 ? SIDE_BUY : SIDE_SELL;
    }
    if (style === "fader") {
      if (Math.abs(flow) >= 2) return flow > 0 ? SIDE_SELL : SIDE_BUY;
      return Math.random() < 0.35 ? null : drift > 0 ? SIDE_SELL : SIDE_BUY;
    }
    return Math.random() < 0.5 ? SIDE_BUY : SIDE_SELL;
  }
}
