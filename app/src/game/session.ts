import { Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { sessionKey } from "../chain/burner";
import { STATUS_LIVE, Table, Tick, decodeTable } from "../chain/codec";
import {
  closeRoundIx,
  commitTableIx,
  joinIx,
  leaveIx,
  requestNewsIx,
  startRoundIx,
  tableAddress,
  tradeIx,
} from "../chain/instructions";
import { SendResult, ringClosingBell, rollup } from "../chain/rollup";
import { PitView, toView } from "./view";

type Events = {
  view: (view: PitView) => void;
  ticks: (ticks: Tick[], table: Table) => void;
  fill: (result: SendResult, side: number, size: number) => void;
  status: (message: string, tone: "info" | "error") => void;
  commit: (signature: string, viaAction: boolean) => void;
};

type Listeners = { [K in keyof Events]: Events[K][] };

export class PitSession {
  readonly key: Keypair = sessionKey();
  readonly address: PublicKey;
  table: Table | null = null;
  private lastSeq = 0;
  private locals = new Set<string>();
  private listeners: Listeners = { view: [], ticks: [], fill: [], status: [], commit: [] };
  private unwatch: (() => void) | null = null;
  private timers: number[] = [];
  private jitter = Math.random() * 1.4;
  private newsTry = { ts: 0, at: 0 };
  private closeTry = { round: 0, at: 0 };

  constructor(readonly tableId: number) {
    this.address = tableAddress(tableId);
  }

  get me(): string {
    return this.key.publicKey.toBase58();
  }

  on<K extends keyof Events>(event: K, listener: Events[K]): void {
    this.listeners[event].push(listener);
  }

  private emit<K extends keyof Events>(event: K, ...args: Parameters<Events[K]>): void {
    for (const listener of this.listeners[event]) (listener as (...a: Parameters<Events[K]>) => void)(...args);
  }

  async open(): Promise<void> {
    await rollup.warm();
    await this.refresh();
    this.unwatch = rollup.watch(this.address, (data) => this.ingest(data));
    this.timers.push(window.setInterval(() => this.heartbeat(), 250));
    this.timers.push(window.setInterval(() => void this.refresh(), 4000));
  }

  close(): void {
    this.unwatch?.();
    this.timers.forEach((timer) => window.clearInterval(timer));
    this.timers = [];
  }

  setLocals(keys: string[]): void {
    this.locals = new Set(keys);
    this.render();
  }

  view(): PitView | null {
    return this.table ? toView(this.table, rollup.now(), this.me, this.locals) : null;
  }

  private async refresh(): Promise<void> {
    try {
      const data = await rollup.read(this.address);
      if (data) this.ingest(data);
    } catch {
      this.emit("status", "Lost the rollup for a moment, retrying", "error");
    }
  }

  private ingest(data: Uint8Array): void {
    const table = decodeTable(data);
    const previous = this.table;
    if (previous && table.round === previous.round && table.tradeSeq < previous.tradeSeq) return;
    this.table = table;
    if (previous) {
      const fresh = table.tape.filter((tick) => tick.seq > this.lastSeq);
      if (fresh.length) this.emit("ticks", fresh, table);
    }
    this.lastSeq = Math.max(this.lastSeq, table.tradeSeq);
    this.render();
  }

  private render(): void {
    const view = this.view();
    if (view) this.emit("view", view);
  }

  private heartbeat(): void {
    this.render();
    void this.crank();
  }

  private async crank(): Promise<void> {
    const table = this.table;
    if (!table || table.status !== STATUS_LIVE) return;
    const now = rollup.now();
    const clock = performance.now();
    const newsDue = now < table.endTs && now >= table.nextNewsTs + this.jitter;
    const newsTried = this.newsTry.ts === table.nextNewsTs && clock - this.newsTry.at < 2500;
    if (newsDue && !newsTried) {
      this.newsTry = { ts: table.nextNewsTs, at: clock };
      await rollup.send(this.key, [requestNewsIx(this.key.publicKey, this.address, Math.floor(Math.random() * 256))]);
    }
    const bellDue = now >= table.endTs + this.jitter;
    const closeTried = this.closeTry.round === table.round && clock - this.closeTry.at < 2500;
    if (bellDue && !closeTried) {
      this.closeTry = { round: table.round, at: clock };
      const rung = await ringClosingBell(this.tableId);
      if (rung) {
        this.emit("commit", rung, true);
        await this.refresh();
        return;
      }
      if (this.table?.status !== STATUS_LIVE) return;
      const closed = await rollup.send(this.key, [closeRoundIx(this.key.publicKey, this.address)]);
      if (closed.error) return;
      await this.refresh();
      const committed = await rollup.send(this.key, [commitTableIx(this.key.publicKey, this.address)]);
      if (!committed.error) this.emit("commit", committed.signature, false);
    }
  }

  private async act(label: string, instructions: TransactionInstruction[]): Promise<SendResult> {
    const result = await rollup.send(this.key, instructions);
    if (result.error) this.emit("status", `${label}: ${result.error}`, "error");
    return result;
  }

  async join(name: string, jacket: number): Promise<SendResult> {
    const result = await this.act("Could not take a seat", [joinIx(this.key.publicKey, this.address, name, jacket)]);
    if (!result.error) this.emit("status", `You are in the pit as ${name}`, "info");
    await this.refresh();
    return result;
  }

  async leave(): Promise<SendResult> {
    return this.act("Could not leave", [leaveIx(this.key.publicKey, this.address)]);
  }

  async ringBell(): Promise<SendResult> {
    const result = await this.act("Could not ring the bell", [startRoundIx(this.key.publicKey, this.address)]);
    await this.refresh();
    return result;
  }

  async trade(side: number, size: number): Promise<SendResult> {
    const result = await rollup.send(this.key, [tradeIx(this.key.publicKey, this.address, side, size)]);
    this.emit("fill", result, side, size);
    if (result.error) this.emit("status", result.error, "error");
    return result;
  }
}
