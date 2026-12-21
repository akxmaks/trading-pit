use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, vrf, vrf_callback};
use ephemeral_rollups_sdk::vrf::compat::Instruction;

use crate::errors::PitError;
use crate::state::*;

#[derive(Accounts)]
#[instruction(table_id: u8)]
pub struct CreateTable<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + Table::INIT_SPACE,
        seeds = [TABLE_SEED, &[table_id]],
        bump
    )]
    pub table: Box<Account<'info, Table>>,
    pub system_program: Program<'info, System>,
}

#[delegate]
#[derive(Accounts)]
#[instruction(table_id: u8)]
pub struct DelegateTable<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, del, seeds = [TABLE_SEED, &[table_id]], bump)]
    pub table: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Seated<'info> {
    pub player: Signer<'info>,
    #[account(mut)]
    pub table: Box<Account<'info, Table>>,
}

#[derive(Accounts)]
pub struct Crank<'info> {
    pub caller: Signer<'info>,
    #[account(mut)]
    pub table: Box<Account<'info, Table>>,
}

#[vrf]
#[derive(Accounts)]
pub struct RequestNews<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub table: Box<Account<'info, Table>>,
    #[account(mut)]
    pub oracle_queue: UncheckedAccount<'info>,
}

impl<'info> RequestNews<'info> {
    pub fn ask_oracle(&self, ix: &Instruction) -> Result<()> {
        self.invoke_signed_vrf(&self.payer.to_account_info(), ix)?;
        Ok(())
    }
}

#[vrf_callback]
#[derive(Accounts)]
pub struct NewsCallback<'info> {
    #[account(mut)]
    pub table: Box<Account<'info, Table>>,
}

#[commit]
#[derive(Accounts)]
pub struct CommitTable<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub table: Box<Account<'info, Table>>,
}

#[commit]
#[derive(Accounts)]
pub struct UndelegateTable<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, constraint = table.authority == payer.key() @ PitError::Unauthorized)]
    pub table: Box<Account<'info, Table>>,
}

#[derive(Accounts)]
pub struct CreateSeason<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 8 + Season::INIT_SPACE, seeds = [SEASON_SEED], bump)]
    pub season: Box<Account<'info, Season>>,
    pub system_program: Program<'info, System>,
}

#[commit]
#[derive(Accounts)]
pub struct CloseAndRecord<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub table: Box<Account<'info, Table>>,
    #[account(seeds = [SEASON_SEED], bump)]
    pub season: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct RecordRound<'info> {
    #[account(mut, seeds = [SEASON_SEED], bump = season.bump)]
    pub season: Box<Account<'info, Season>>,
    pub table: UncheckedAccount<'info>,
    #[account(address = crate::ID)]
    pub source_program: UncheckedAccount<'info>,
    pub escrow_auth: UncheckedAccount<'info>,
    pub escrow: UncheckedAccount<'info>,
}
