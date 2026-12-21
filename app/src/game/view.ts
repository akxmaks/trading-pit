import { LOT_UNITS, START_PRICE } from "../config";
import { STATUS_CLOSED, STATUS_LIVE, Seat, Table } from "../chain/codec";

export type Phase = "lobby" | "live" | "bell" | "closed";

export type Trader = Seat & { pnl: number; rank: number; isMe: boolean; isLocal: boolean };

export type PitView = {
  table: Table;
  phase: Phase;
  secondsLeft: number;
  newsIn: number;
  changePct: number;
  traders: Trader[];
  me: Trader | null;
};

export const equity = (seat: Seat, price: number): number => seat.cash + seat.position * price * LOT_UNITS;

export const phaseOf = (table: Table, now: number): Phase => {
  if (table.status === STATUS_LIVE) return now < table.endTs ? "live" : "bell";
  if (table.status === STATUS_CLOSED) return "closed";
  return "lobby";
};

export const toView = (table: Table, now: number, me: string, locals: Set<string>): PitView => {
  const phase = phaseOf(table, now);
  const traders = table.seats
    .map((seat) => ({
      ...seat,
      pnl: phase === "closed" ? seat.finalPnl : equity(seat, table.price),
      rank: 0,
      isMe: seat.player === me,
      isLocal: locals.has(seat.player),
    }))
    .sort((a, b) => b.pnl - a.pnl || a.index - b.index);
  traders.forEach((trader, i) => (trader.rank = i + 1));
  const open = table.openPrice || START_PRICE;
  return {
    table,
    phase,
    secondsLeft: Math.max(0, Math.ceil(table.endTs - now)),
    newsIn: Math.max(0, Math.ceil(table.nextNewsTs - now)),
    changePct: ((table.price - open) / open) * 100,
    traders,
    me: traders.find((trader) => trader.isMe) ?? null,
  };
};

export const formatPrice = (cents: number): string => (cents / 100).toFixed(2);

export const formatMoney = (cents: number): string => {
  const dollars = Math.round(cents / 100);
  const sign = dollars > 0 ? "+" : dollars < 0 ? "−" : "";
  return `${sign}$${Math.abs(dollars).toLocaleString("en-US")}`;
};

export const formatClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const formatPct = (pct: number): string => `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}%`;
