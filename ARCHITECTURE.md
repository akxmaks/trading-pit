# Trading Pit — Architecture

Trading Pit is an open-outcry futures pit that runs on a MagicBlock Ephemeral Rollup.
Up to eight traders stand in the same pit, shout BUY or SELL with a tap, and move one shared price.
Every tap is a real transaction on the rollup. Market news is drawn by a verifiable random function.
After each round the table is committed back to Solana.

## Tree

```
trading-pit/
├── ARCHITECTURE.md                 this map
├── README.md                       what it is, how to play, how to run
├── package.json                    npm workspace and root scripts
├── vercel.json                     static build settings
├── api/
│   └── bell.js                     Vercel function that rings the closing bell with the bell key
├── Anchor.toml                     program id and cluster
├── Cargo.toml                      Rust workspace
├── Cargo.lock                      pinned crate versions
├── programs/trading-pit/
│   ├── Cargo.toml                  anchor-lang 1.0.2, ephemeral-rollups-sdk 0.16.2
│   └── src/
│       ├── lib.rs                  instruction entry points, thin
│       ├── state.rs                Table, Seat, Tick, HallEntry and game constants
│       ├── contexts.rs             account validation for every instruction
│       ├── market.rs               fills, price impact, equity, ranking, hall of fame
│       ├── news.rs                 news impacts and the pick from VRF randomness
│       └── errors.rs               PitError codes
├── docs/
│   ├── pit-desktop.png             screenshot for the README
│   ├── pit-phone.png               screenshot for the README
│   └── results-phone.png           screenshot for the README
├── scripts/
│   └── setup-tables.mjs            create the season, fund the bell escrow, create and delegate tables
└── app/
    ├── index.html                  single page shell
    ├── package.json                vite, typescript, @solana/web3.js
    ├── tsconfig.json
    ├── vite.config.ts
    ├── public/favicon.svg
    └── src/
        ├── main.ts                 boot, switches lobby and pit screens
        ├── config.ts               program id, endpoints, table ids, timings
        ├── chain/
        │   ├── codec.ts            byte layout of Table and instruction data
        │   ├── instructions.ts     builders for every program instruction
        │   ├── rollup.ts           rollup and base connections, send, confirm, latency
        │   └── burner.ts           local session key kept in the browser
        ├── game/
        │   ├── view.ts             Table to screen model: equity, ranks, clock
        │   ├── session.ts          one trader at one table: join, trade, crank news and close
        │   ├── bots.ts             house traders that fill an empty pit
        │   ├── profile.ts          name and jacket kept in the browser
        │   └── headlines.ts        headline text for every news id
        ├── ui/
        │   ├── dom.ts              tiny element helpers
        │   ├── lobby.ts            table list and name picker
        │   ├── pit-screen.ts       puts the pit screen together and wires it to the session
        │   ├── pit.ts              octagon pit with trader jackets
        │   ├── board.ts            price board and live chart
        │   ├── controls.ts         buy and sell by tap, key and swipe
        │   ├── tape.ts             ticker tape of fills and news
        │   ├── results.ts          round result and hall of fame
        │   ├── ticker.ts           scrolling ticker of fills, news and prices
        │   ├── hall.ts             season hall of fame read from Solana devnet
        │   ├── share.ts            result card image and share to X
        │   ├── effects.ts          flying tickets, screen quake, bell stamps, confetti
        │   └── sound.ts            bell, fills and news chime made with Web Audio
        └── styles/
            ├── base.css            tokens, type, layout
            └── pit.css             pit, board, controls
```

## Layers

```
ui  ──▶  game  ──▶  chain  ──▶  Solana / Ephemeral Rollup
 │         │
 └─────────┴──▶ config
```

- `chain` knows bytes, keys and RPC. It knows nothing about screens.
- `game` turns chain data into a view model and decides when to crank news and close rounds.
- `ui` only renders the view model and calls `game/session`.
- Nothing imports upward. `config` is imported by everyone and imports nothing.

On the program side `lib.rs` only routes. Rules live in `market.rs` and `news.rs`, which are pure functions over `Table`.

## Where each instruction runs

| Instruction       | Layer | Who signs          | What it does |
|-------------------|-------|--------------------|--------------|
| `create_table`    | Solana | deployer          | creates a table PDA `["pit-table", id]` |
| `delegate_table`  | Solana | deployer          | hands the table to the rollup validator, auto commit every 30 s |
| `join`            | Rollup | trader session key | takes a free seat, or a seat idle for 2 minutes, sets name and jacket |
| `leave`           | Rollup | trader             | frees the seat |
| `start_round`     | Rollup | any seated trader  | resets price and books, starts a 90 s round |
| `trade`           | Rollup | seated trader      | buys or sells 1 to 3 lots at the post-impact price |
| `request_news`    | Rollup | anyone             | asks the VRF oracle for randomness, at most every 15 s |
| `news_callback`   | Rollup | VRF oracle         | picks a headline and shocks the price |
| `create_season`   | Solana | deployer          | creates the season PDA `["season"]`, the hall of fame for all pits |
| `close_and_record`| Rollup | bell key (server) | closes the round, commits the table and schedules a Magic Action that calls `record_round` on Solana |
| `record_round`    | Solana | Magic Action      | reads the committed table and writes the round and its winner into the season |
| `close_round`     | Rollup | anyone after the bell | fallback close: marks every book, picks the winner, updates the table hall of fame |
| `commit_table`    | Rollup | anyone             | commits the table state to Solana right away |
| `undelegate_table`| Rollup | deployer           | commits and returns the table to Solana |

Traders never need SOL. Rollup transactions are free, so the session key is the fee payer with an empty balance.

## Main flow

```mermaid
sequenceDiagram
    participant D as Deployer
    participant S as Solana devnet
    participant R as Ephemeral Rollup
    participant V as VRF oracle
    participant T as Trader browser
    participant B as Bell function

    D->>S: create_table, delegate_table
    S-->>R: table is live on the rollup
    T->>R: join(name, jacket)
    T->>R: start_round
    loop 90 seconds
        T->>R: trade(side, lots)  ~30 ms
        R-->>T: account update over websocket
        T->>R: request_news (every 15 s)
        R->>V: randomness request
        V->>R: news_callback(randomness)
        R-->>T: headline and price shock
    end
    T->>B: /api/bell
    B->>R: close_and_record (bell key)
    R->>S: table committed
    R->>S: Magic Action record_round writes the season
```

## Data contracts

`Table` (one account per pit, about 1.6 KB):

| Field | Type | Meaning |
|-------|------|---------|
| `table_id`, `bump` | u8 | PDA seed and bump |
| `status` | u8 | 0 lobby, 1 live, 2 closed |
| `seat_count` | u8 | taken seats |
| `news_pending` | u8 | VRF request in flight |
| `last_news` | u8 | id of the last headline |
| `winner_seat` | u8 | 255 when none |
| `history_head`, `history_len` | u8 | ring buffer cursor for `history` |
| `round`, `news_seq`, `trade_seq`, `rounds_played` | u32 | counters |
| `total_trades` | u64 | all-time fills |
| `start_ts`, `end_ts`, `next_news_ts` | i64 | unix seconds |
| `price`, `open_price`, `high`, `low` | i64 | cents |
| `last_news_bps` | i32 | last shock in basis points |
| `authority` | Pubkey | deployer |
| `seats` | [Seat; 8] | trader books |
| `tape` | [Tick; 24] | last fills and news, ring by `seq` |
| `history` | [u32; 96] | price after each fill or news |
| `hall` | [HallEntry; 5] | best round P&L ever at this table |

`Seat`: `player` Pubkey, `name` [u8; 16], `cash` i64, `position` i16, `trades` u16, `jacket` u8, `last_side` u8, `last_active` i64, `final_pnl` i64.

`Tick`: `seat` u8, `side` u8 (1 buy, 2 sell, 3 news), `size` u8, `news` u8, `price` u32, `seq` u32.

`HallEntry`: `name` [u8; 16], `pnl` i64, `round` u32.

`Season` (one account on Solana, never delegated): `bump` u8, `rounds` u32, `fills` u64, `last_ts` i64, `last_round` [u32; 8] per table so each round is counted once, `champions` [Champion; 10].

`Champion`: `name` [u8; 16], `pnl` i64, `table_id` u8, `round` u32, `ts` i64.

Magic Action fees are paid from the bell key's escrow `["balance", bell, 255]` under the delegation program, funded once by the deployer. The bell key never leaves the Vercel environment. If the bell function is down, the browser closes the round itself with `close_round` and `commit_table`.

Money: prices are in cents, one lot is 100 units, so a 1% move on one lot at $100 is $100.
Equity is `cash + position × price × 100`. A fill happens at the price after its own impact, so a trader cannot profit from pushing the price alone.

## Conventions

- Rust: snake_case, one module per concern, errors only through `PitError`.
- TypeScript: camelCase functions, PascalCase types, one export focus per file.
- Endpoints, program id and table ids live only in `app/src/config.ts`.
- The browser keeps one session key in `localStorage`. It holds no funds.
- Errors from the rollup are shown in the status line of the pit, never as alerts.
- No secrets in the repo. The deployer key stays outside it.
