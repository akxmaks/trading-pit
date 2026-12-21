use anchor_lang::prelude::*;

pub const TABLE_SEED: &[u8] = b"pit-table";
pub const SEASON_SEED: &[u8] = b"season";
pub const SEASON_LEN: usize = 10;
pub const SEASON_TABLES: usize = 8;
pub const MAX_SEATS: usize = 8;
pub const TAPE_LEN: usize = 24;
pub const HISTORY_LEN: usize = 96;
pub const HALL_LEN: usize = 5;
pub const NAME_LEN: usize = 16;

pub const ROUND_SECS: i64 = 90;
pub const FIRST_NEWS_SECS: i64 = 8;
pub const NEWS_EVERY_SECS: i64 = 15;
pub const IDLE_SEAT_SECS: i64 = 120;
pub const COMMIT_EVERY_MS: u32 = 30_000;

pub const START_PRICE: i64 = 10_000;
pub const MIN_PRICE: i64 = 100;
pub const MAX_PRICE: i64 = 4_000_000;
pub const LOT_UNITS: i64 = 100;
pub const MAX_POSITION: i16 = 10;
pub const MAX_CLIP: u8 = 3;
pub const IMPACT_BPS_PER_LOT: i64 = 18;

pub const STATUS_LOBBY: u8 = 0;
pub const STATUS_LIVE: u8 = 1;
pub const STATUS_CLOSED: u8 = 2;

pub const SIDE_BUY: u8 = 1;
pub const SIDE_SELL: u8 = 2;
pub const SIDE_NEWS: u8 = 3;

pub const NO_SEAT: u8 = 255;

#[account]
#[derive(InitSpace)]
pub struct Table {
    pub table_id: u8,
    pub bump: u8,
    pub status: u8,
    pub seat_count: u8,
    pub news_pending: u8,
    pub last_news: u8,
    pub winner_seat: u8,
    pub history_head: u8,
    pub history_len: u8,
    pub round: u32,
    pub news_seq: u32,
    pub trade_seq: u32,
    pub rounds_played: u32,
    pub total_trades: u64,
    pub start_ts: i64,
    pub end_ts: i64,
    pub next_news_ts: i64,
    pub price: i64,
    pub open_price: i64,
    pub high: i64,
    pub low: i64,
    pub last_news_bps: i32,
    pub authority: Pubkey,
    pub seats: [Seat; MAX_SEATS],
    pub tape: [Tick; TAPE_LEN],
    pub history: [u32; HISTORY_LEN],
    pub hall: [HallEntry; HALL_LEN],
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Default, PartialEq, Eq)]
pub struct Seat {
    pub player: Pubkey,
    pub name: [u8; NAME_LEN],
    pub cash: i64,
    pub position: i16,
    pub trades: u16,
    pub jacket: u8,
    pub last_side: u8,
    pub last_active: i64,
    pub final_pnl: i64,
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Default, PartialEq, Eq)]
pub struct Tick {
    pub seat: u8,
    pub side: u8,
    pub size: u8,
    pub news: u8,
    pub price: u32,
    pub seq: u32,
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Default, PartialEq, Eq)]
pub struct HallEntry {
    pub name: [u8; NAME_LEN],
    pub pnl: i64,
    pub round: u32,
}

#[account]
#[derive(InitSpace)]
pub struct Season {
    pub bump: u8,
    pub rounds: u32,
    pub fills: u64,
    pub last_ts: i64,
    pub last_round: [u32; SEASON_TABLES],
    pub champions: [Champion; SEASON_LEN],
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Default, PartialEq, Eq)]
pub struct Champion {
    pub name: [u8; NAME_LEN],
    pub pnl: i64,
    pub table_id: u8,
    pub round: u32,
    pub ts: i64,
}

impl Seat {
    pub fn is_empty(&self) -> bool {
        self.player == Pubkey::default()
    }
}

impl Table {
    pub fn seat_of(&self, player: &Pubkey) -> Option<usize> {
        self.seats.iter().position(|seat| !seat.is_empty() && seat.player == *player)
    }

    pub fn is_live(&self, now: i64) -> bool {
        self.status == STATUS_LIVE && now < self.end_ts
    }
}
