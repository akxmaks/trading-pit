import { PublicKey } from "@solana/web3.js";

export const STATUS_LOBBY = 0;
export const STATUS_LIVE = 1;
export const STATUS_CLOSED = 2;
export const SIDE_BUY = 1;
export const SIDE_SELL = 2;
export const SIDE_NEWS = 3;
export const NO_SEAT = 255;

const NAME_LEN = 16;
const SEAT_SIZE = 78;
const TICK_SIZE = 12;
const HALL_SIZE = 28;
const SEATS_AT = 133;
const TAPE_AT = SEATS_AT + SEAT_SIZE * 8;
const HISTORY_AT = TAPE_AT + TICK_SIZE * 24;
const HALL_AT = HISTORY_AT + 4 * 96;

export type Seat = {
  index: number;
  player: string;
  name: string;
  cash: number;
  position: number;
  trades: number;
  jacket: number;
  lastSide: number;
  lastActive: number;
  finalPnl: number;
};

export type Tick = { seat: number; side: number; size: number; news: number; price: number; seq: number };
export type HallEntry = { name: string; pnl: number; round: number };

export type Table = {
  tableId: number;
  status: number;
  seatCount: number;
  newsPending: boolean;
  lastNews: number;
  winnerSeat: number;
  round: number;
  newsSeq: number;
  tradeSeq: number;
  roundsPlayed: number;
  totalTrades: number;
  startTs: number;
  endTs: number;
  nextNewsTs: number;
  price: number;
  openPrice: number;
  high: number;
  low: number;
  lastNewsBps: number;
  authority: string;
  seats: Seat[];
  tape: Tick[];
  history: number[];
  hall: HallEntry[];
};

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

export const encodeName = (name: string): Uint8Array => {
  const out = new Uint8Array(NAME_LEN);
  out.set(textEncoder.encode(name.trim()).subarray(0, NAME_LEN));
  return out;
};

const decodeName = (bytes: Uint8Array): string => {
  const end = bytes.indexOf(0);
  return textDecoder.decode(end === -1 ? bytes : bytes.subarray(0, end));
};

const EMPTY_KEY = PublicKey.default.toBase58();

export const decodeTable = (data: Uint8Array): Table => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u8 = (at: number) => view.getUint8(at);
  const u32 = (at: number) => view.getUint32(at, true);
  const i64 = (at: number) => Number(view.getBigInt64(at, true));
  const key = (at: number) => new PublicKey(data.subarray(at, at + 32)).toBase58();

  const seats: Seat[] = [];
  for (let index = 0; index < 8; index++) {
    const at = SEATS_AT + index * SEAT_SIZE;
    const player = key(at);
    if (player === EMPTY_KEY) continue;
    seats.push({
      index,
      player,
      name: decodeName(data.subarray(at + 32, at + 48)),
      cash: i64(at + 48),
      position: view.getInt16(at + 56, true),
      trades: view.getUint16(at + 58, true),
      jacket: u8(at + 60),
      lastSide: u8(at + 61),
      lastActive: i64(at + 62),
      finalPnl: i64(at + 70),
    });
  }

  const tape: Tick[] = [];
  for (let i = 0; i < 24; i++) {
    const at = TAPE_AT + i * TICK_SIZE;
    const seq = u32(at + 8);
    if (seq === 0) continue;
    tape.push({ seat: u8(at), side: u8(at + 1), size: u8(at + 2), news: u8(at + 3), price: u32(at + 4), seq });
  }
  tape.sort((a, b) => a.seq - b.seq);

  const head = u8(15);
  const length = u8(16);
  const history: number[] = [];
  for (let i = 0; i < length; i++) {
    const slot = (head - length + i + 96) % 96;
    history.push(u32(HISTORY_AT + slot * 4));
  }

  const hall: HallEntry[] = [];
  for (let i = 0; i < 5; i++) {
    const at = HALL_AT + i * HALL_SIZE;
    const round = u32(at + 24);
    if (round === 0) continue;
    hall.push({ name: decodeName(data.subarray(at, at + 16)), pnl: i64(at + 16), round });
  }

  return {
    tableId: u8(8),
    status: u8(10),
    seatCount: u8(11),
    newsPending: u8(12) === 1,
    lastNews: u8(13),
    winnerSeat: u8(14),
    round: u32(17),
    newsSeq: u32(21),
    tradeSeq: u32(25),
    roundsPlayed: u32(29),
    totalTrades: Number(view.getBigUint64(33, true)),
    startTs: i64(41),
    endTs: i64(49),
    nextNewsTs: i64(57),
    price: i64(65),
    openPrice: i64(73),
    high: i64(81),
    low: i64(89),
    lastNewsBps: view.getInt32(97, true),
    authority: key(101),
    seats,
    tape,
    history,
    hall,
  };
};

export type Champion = { name: string; pnl: number; tableId: number; round: number; ts: number };

export type Season = { rounds: number; fills: number; lastTs: number; champions: Champion[] };

const CHAMPIONS_AT = 61;
const CHAMPION_SIZE = 37;

export const decodeSeason = (data: Uint8Array): Season => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const champions: Champion[] = [];
  for (let i = 0; i < 10; i++) {
    const at = CHAMPIONS_AT + i * CHAMPION_SIZE;
    if (at + CHAMPION_SIZE > data.length) break;
    const round = view.getUint32(at + 25, true);
    if (round === 0) continue;
    champions.push({
      name: decodeName(data.subarray(at, at + 16)),
      pnl: Number(view.getBigInt64(at + 16, true)),
      tableId: view.getUint8(at + 24),
      round,
      ts: Number(view.getBigInt64(at + 29, true)),
    });
  }
  return {
    rounds: view.getUint32(9, true),
    fills: Number(view.getBigUint64(13, true)),
    lastTs: Number(view.getBigInt64(21, true)),
    champions,
  };
};
