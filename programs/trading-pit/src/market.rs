use anchor_lang::prelude::*;

use crate::errors::PitError;
use crate::state::*;

pub fn shift_price(price: i64, bps: i64) -> i64 {
    (price + price * bps / 10_000).clamp(MIN_PRICE, MAX_PRICE)
}

pub fn equity(seat: &Seat, price: i64) -> i64 {
    seat.cash + seat.position as i64 * price * LOT_UNITS
}

pub fn reset_board(table: &mut Table) {
    table.status = STATUS_LOBBY;
    table.price = START_PRICE;
    table.open_price = START_PRICE;
    table.high = START_PRICE;
    table.low = START_PRICE;
    table.winner_seat = NO_SEAT;
    table.news_pending = 0;
    table.last_news_bps = 0;
    table.history = [0; HISTORY_LEN];
    table.history_head = 0;
    table.history_len = 0;
    table.tape = [Tick::default(); TAPE_LEN];
    record_price(table);
}

pub fn record_price(table: &mut Table) {
    let head = table.history_head as usize;
    table.history[head] = table.price as u32;
    table.history_head = ((head + 1) % HISTORY_LEN) as u8;
    if (table.history_len as usize) < HISTORY_LEN {
        table.history_len += 1;
    }
    table.high = table.high.max(table.price);
    table.low = table.low.min(table.price);
}

pub fn push_tick(table: &mut Table, seat: u8, side: u8, size: u8, news: u8) {
    table.trade_seq = table.trade_seq.wrapping_add(1);
    let slot = table.trade_seq as usize % TAPE_LEN;
    table.tape[slot] = Tick {
        seat,
        side,
        size,
        news,
        price: table.price as u32,
        seq: table.trade_seq,
    };
}

pub fn seat_player(
    table: &mut Table,
    player: Pubkey,
    name: [u8; NAME_LEN],
    jacket: u8,
    now: i64,
) -> Result<()> {
    if let Some(index) = table.seat_of(&player) {
        let seat = &mut table.seats[index];
        seat.name = name;
        seat.jacket = jacket % MAX_SEATS as u8;
        seat.last_active = now;
        return Ok(());
    }
    let empty = table.seats.iter().position(|seat| seat.is_empty());
    let idle = table.seats.iter().position(|seat| {
        now - seat.last_active > IDLE_SEAT_SECS && (table.status != STATUS_LIVE || seat.trades == 0)
    });
    let index = empty.or(idle).ok_or(PitError::TableFull)?;
    if empty.is_some() {
        table.seat_count += 1;
    }
    table.seats[index] = Seat {
        player,
        name,
        jacket: jacket % MAX_SEATS as u8,
        last_active: now,
        ..Seat::default()
    };
    Ok(())
}

pub fn free_seat(table: &mut Table, player: &Pubkey) -> Result<()> {
    let index = table.seat_of(player).ok_or(PitError::NotSeated)?;
    table.seats[index] = Seat::default();
    table.seat_count = table.seat_count.saturating_sub(1);
    Ok(())
}

pub fn start_round(table: &mut Table, now: i64) {
    table.round += 1;
    reset_board(table);
    table.status = STATUS_LIVE;
    table.start_ts = now;
    table.end_ts = now + ROUND_SECS;
    table.next_news_ts = now + FIRST_NEWS_SECS;
    let mut taken = 0u8;
    for seat in table.seats.iter_mut() {
        if seat.is_empty() {
            continue;
        }
        if now - seat.last_active > IDLE_SEAT_SECS {
            *seat = Seat::default();
            continue;
        }
        seat.cash = 0;
        seat.position = 0;
        seat.trades = 0;
        seat.last_side = 0;
        seat.final_pnl = 0;
        taken += 1;
    }
    table.seat_count = taken;
}

pub fn fill(table: &mut Table, index: usize, side: u8, size: u8, now: i64) -> Result<()> {
    require!(side == SIDE_BUY || side == SIDE_SELL, PitError::BadSide);
    require!((1..=MAX_CLIP).contains(&size), PitError::BadSize);
    let direction: i64 = if side == SIDE_BUY { 1 } else { -1 };
    let next_position = table.seats[index].position as i64 + direction * size as i64;
    require!(next_position.abs() <= MAX_POSITION as i64, PitError::PositionLimit);
    let price = shift_price(table.price, direction * IMPACT_BPS_PER_LOT * size as i64);
    table.price = price;
    let seat = &mut table.seats[index];
    seat.cash -= direction * price * LOT_UNITS * size as i64;
    seat.position = next_position as i16;
    seat.trades = seat.trades.saturating_add(1);
    seat.last_side = side;
    seat.last_active = now;
    table.total_trades += 1;
    record_price(table);
    push_tick(table, index as u8, side, size, 0);
    Ok(())
}

pub fn apply_news(table: &mut Table, id: u8, bps: i32) {
    table.price = shift_price(table.price, bps as i64);
    table.last_news = id;
    table.last_news_bps = bps;
    table.news_seq += 1;
    table.news_pending = 0;
    record_price(table);
    push_tick(table, NO_SEAT, SIDE_NEWS, 0, id);
}

pub fn close_round(table: &mut Table) {
    let price = table.price;
    let mut winner = NO_SEAT;
    let mut best = i64::MIN;
    for (index, seat) in table.seats.iter_mut().enumerate() {
        if seat.is_empty() {
            continue;
        }
        seat.final_pnl = equity(seat, price);
        if seat.trades > 0 && seat.final_pnl > best {
            best = seat.final_pnl;
            winner = index as u8;
        }
    }
    table.winner_seat = winner;
    table.status = STATUS_CLOSED;
    table.rounds_played += 1;
    let round = table.round;
    let seats = table.seats;
    for seat in seats.iter() {
        if !seat.is_empty() && seat.trades > 0 && seat.final_pnl > 0 {
            enter_hall(table, seat.name, seat.final_pnl, round);
        }
    }
}

pub fn enter_hall(table: &mut Table, name: [u8; NAME_LEN], pnl: i64, round: u32) {
    let slot = table
        .hall
        .iter()
        .position(|entry| entry.round == 0 || pnl > entry.pnl);
    if let Some(slot) = slot {
        for i in (slot + 1..HALL_LEN).rev() {
            table.hall[i] = table.hall[i - 1];
        }
        table.hall[slot] = HallEntry { name, pnl, round };
    }
}

pub fn record_season(season: &mut Season, table: &Table, now: i64) -> bool {
    let slot = table.table_id as usize % SEASON_TABLES;
    if table.status != STATUS_CLOSED || table.round <= season.last_round[slot] {
        return false;
    }
    season.last_round[slot] = table.round;
    season.rounds += 1;
    season.fills += table.seats.iter().map(|seat| seat.trades as u64).sum::<u64>();
    season.last_ts = now;
    let winner = table.winner_seat as usize;
    if winner >= MAX_SEATS {
        return true;
    }
    let seat = table.seats[winner];
    if seat.is_empty() || seat.final_pnl <= 0 {
        return true;
    }
    let entry = Champion {
        name: seat.name,
        pnl: seat.final_pnl,
        table_id: table.table_id,
        round: table.round,
        ts: now,
    };
    if let Some(slot) = season.champions.iter().position(|c| c.round == 0 || entry.pnl > c.pnl) {
        for i in (slot + 1..SEASON_LEN).rev() {
            season.champions[i] = season.champions[i - 1];
        }
        season.champions[slot] = entry;
    }
    true
}
