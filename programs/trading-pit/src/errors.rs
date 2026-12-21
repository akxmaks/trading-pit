use anchor_lang::prelude::*;

#[error_code]
pub enum PitError {
    #[msg("The round is not live")]
    NotLive,
    #[msg("The bell has rung, the round is over")]
    RoundOver,
    #[msg("A round is already running")]
    RoundRunning,
    #[msg("The round is still running")]
    BellNotRung,
    #[msg("You do not have a seat at this table")]
    NotSeated,
    #[msg("Every seat at this table is taken")]
    TableFull,
    #[msg("Side must be buy or sell")]
    BadSide,
    #[msg("Clip size must be 1 to 3 lots")]
    BadSize,
    #[msg("That trade breaks the position limit")]
    PositionLimit,
    #[msg("News is not due yet")]
    NewsNotDue,
    #[msg("Only the table authority can do this")]
    Unauthorized,
}
