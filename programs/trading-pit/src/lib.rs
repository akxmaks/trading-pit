use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::ephemeral;
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::{CallHandler, MagicIntentBundleBuilder};
use ephemeral_rollups_sdk::vrf::instructions::{
    create_request_scoped_randomness_ix, RequestRandomnessParams,
};
use ephemeral_rollups_sdk::vrf::types::SerializableAccountMeta;
use ephemeral_rollups_sdk::{ActionArgs, ShortAccountMeta};

pub mod contexts;
pub mod errors;
pub mod market;
pub mod news;
pub mod state;

pub use contexts::*;
use errors::PitError;
use state::*;

declare_id!("455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S");

fn now() -> Result<i64> {
    Ok(Clock::get()?.unix_timestamp)
}

#[ephemeral]
#[program]
pub mod trading_pit {
    use super::*;

    pub fn create_table(ctx: Context<CreateTable>, table_id: u8) -> Result<()> {
        let table = &mut ctx.accounts.table;
        table.table_id = table_id;
        table.bump = ctx.bumps.table;
        table.authority = ctx.accounts.authority.key();
        market::reset_board(table);
        Ok(())
    }

    pub fn delegate_table(ctx: Context<DelegateTable>, table_id: u8) -> Result<()> {
        {
            let data = ctx.accounts.table.try_borrow_data()?;
            let table = Table::try_deserialize(&mut &data[..])?;
            require_keys_eq!(table.authority, ctx.accounts.authority.key(), PitError::Unauthorized);
        }
        ctx.accounts.delegate_table(
            &ctx.accounts.authority,
            &[TABLE_SEED, &[table_id]],
            DelegateConfig {
                commit_frequency_ms: COMMIT_EVERY_MS,
                validator: ctx.remaining_accounts.first().map(|account| account.key()),
            },
        )?;
        Ok(())
    }

    pub fn join(ctx: Context<Seated>, name: [u8; NAME_LEN], jacket: u8) -> Result<()> {
        let player = ctx.accounts.player.key();
        market::seat_player(&mut ctx.accounts.table, player, name, jacket, now()?)
    }

    pub fn leave(ctx: Context<Seated>) -> Result<()> {
        let player = ctx.accounts.player.key();
        market::free_seat(&mut ctx.accounts.table, &player)
    }

    pub fn start_round(ctx: Context<Seated>) -> Result<()> {
        let now = now()?;
        let player = ctx.accounts.player.key();
        let table = &mut ctx.accounts.table;
        let seat = table.seat_of(&player).ok_or(PitError::NotSeated)?;
        if table.status == STATUS_LIVE {
            require!(now >= table.end_ts, PitError::RoundRunning);
            market::close_round(table);
        }
        table.seats[seat].last_active = now;
        market::start_round(table, now);
        Ok(())
    }

    pub fn trade(ctx: Context<Seated>, side: u8, size: u8) -> Result<()> {
        let now = now()?;
        let player = ctx.accounts.player.key();
        let table = &mut ctx.accounts.table;
        require!(table.status == STATUS_LIVE, PitError::NotLive);
        require!(now < table.end_ts, PitError::RoundOver);
        let seat = table.seat_of(&player).ok_or(PitError::NotSeated)?;
        market::fill(table, seat, side, size, now)
    }

    pub fn request_news(ctx: Context<RequestNews>, client_seed: u8) -> Result<()> {
        let now = now()?;
        let table_key = ctx.accounts.table.key();
        let table = &mut ctx.accounts.table;
        require!(table.is_live(now), PitError::NotLive);
        require!(now >= table.next_news_ts, PitError::NewsNotDue);
        table.next_news_ts = now + NEWS_EVERY_SECS;
        table.news_pending = 1;
        let seed = news::news_seed(&table_key.to_bytes(), client_seed, table.news_seq, now);
        let ix = create_request_scoped_randomness_ix(RequestRandomnessParams {
            payer: ctx.accounts.payer.key(),
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: ID,
            callback_discriminator: instruction::NewsCallback::DISCRIMINATOR.to_vec(),
            caller_seed: seed,
            accounts_metas: Some(vec![SerializableAccountMeta {
                pubkey: table_key,
                is_signer: false,
                is_writable: true,
            }]),
            ..Default::default()
        });
        ctx.accounts.ask_oracle(&ix)
    }

    pub fn news_callback(ctx: Context<NewsCallback>, randomness: [u8; 32]) -> Result<()> {
        let now = now()?;
        let table = &mut ctx.accounts.table;
        if !table.is_live(now) {
            table.news_pending = 0;
            return Ok(());
        }
        let (id, bps) = news::pick_headline(&randomness);
        market::apply_news(table, id, bps);
        Ok(())
    }

    pub fn close_round(ctx: Context<Crank>) -> Result<()> {
        let now = now()?;
        let table = &mut ctx.accounts.table;
        require!(table.status == STATUS_LIVE, PitError::NotLive);
        require!(now >= table.end_ts, PitError::BellNotRung);
        market::close_round(table);
        Ok(())
    }

    pub fn create_season(ctx: Context<CreateSeason>) -> Result<()> {
        ctx.accounts.season.bump = ctx.bumps.season;
        Ok(())
    }

    pub fn close_and_record(ctx: Context<CloseAndRecord>) -> Result<()> {
        let now = now()?;
        {
            let table = &mut ctx.accounts.table;
            require!(table.status == STATUS_LIVE, PitError::NotLive);
            require!(now >= table.end_ts, PitError::BellNotRung);
            market::close_round(table);
        }
        ctx.accounts.table.exit(&crate::ID)?;
        let action = CallHandler {
            destination_program: crate::ID,
            accounts: vec![
                ShortAccountMeta {
                    pubkey: ctx.accounts.season.key().to_bytes().into(),
                    is_writable: true,
                },
                ShortAccountMeta {
                    pubkey: ctx.accounts.table.key().to_bytes().into(),
                    is_writable: false,
                },
            ],
            args: ActionArgs::new(anchor_lang::InstructionData::data(&crate::instruction::RecordRound {})),
            escrow_authority: ctx.accounts.payer.to_account_info(),
            compute_units: 200_000,
        };
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit(&[ctx.accounts.table.to_account_info()])
        .add_post_commit_actions([action])
        .build_and_invoke()?;
        Ok(())
    }

    pub fn record_round(ctx: Context<RecordRound>) -> Result<()> {
        let table = {
            let data = ctx.accounts.table.try_borrow_data()?;
            Table::try_deserialize_unchecked(&mut &data[..])?
        };
        let expected = Pubkey::create_program_address(&[TABLE_SEED, &[table.table_id], &[table.bump]], &crate::ID)
            .map_err(|_| error!(PitError::Unauthorized))?;
        require_keys_eq!(expected, ctx.accounts.table.key(), PitError::Unauthorized);
        market::record_season(&mut ctx.accounts.season, &table, now()?);
        Ok(())
    }

    pub fn commit_table(ctx: Context<CommitTable>) -> Result<()> {
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit(&[ctx.accounts.table.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    pub fn undelegate_table(ctx: Context<UndelegateTable>) -> Result<()> {
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.table.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
}
