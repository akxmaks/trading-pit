# Trading Pit

An open-outcry futures pit that runs on a MagicBlock Ephemeral Rollup.

Up to eight traders stand in one pit and trade one pork bellies contract for ninety seconds.
You shout BUY or SELL with a tap, and your order moves the shared price for everyone.
Every shout is a real transaction. Market news is drawn by a verifiable random function and hits the whole room at once.
At the closing bell the program marks every book to the last price, commits the table to Solana and fires a **Magic Action** that writes the winner into a season hall of fame on Solana.

**Play:** https://trading-pit-game.vercel.app

![A live round on desktop: price board, news flash drawn by VRF, the octagon pit and the tape](docs/pit-desktop.png)

<img src="docs/pit-phone.png" alt="The same round on a phone" width="300"> <img src="docs/results-phone.png" alt="Closing bell: results settled on Solana by a Magic Action" width="300">

## How to play

1. Pick a name and a jacket color, then pick a pit.
2. Ring the opening bell. Alone? Press *Call the locals* and three house traders join you.
3. Tap **Buy** or **Sell** (or press ↑ / ↓, or swipe up / down on the pit). Choose 1, 2 or 3 lots per shout.
4. Every lot you buy pushes the price up 0.18%, every lot you sell pushes it down. You fill at the price after your own push, so you cannot pump a profit alone. You profit when the room or the news moves the price your way.
5. Every 15 seconds a headline hits the wire. It can move the price from 1.5% to 25%.
6. Position limit is 10 lots long or short. When the clock runs out your book is marked to the last price. Best P&L wins the round and goes to the table's hall of fame.

No wallet and no SOL needed. Your browser keeps a session key with an empty balance, because transactions on the rollup are free.

7. After the bell, share your result card. On a phone it opens the share sheet with the image, on desktop it saves the card and you can post it on X.

## Why an Ephemeral Rollup

A pit only feels like a pit when the price reacts the instant someone shouts. On Solana devnet a round with eight people tapping would mean hundreds of paid transactions and a second of wait for each one.

| What happens | Where | Cost to the player |
|---|---|---|
| Table accounts are created and delegated once | Solana devnet | none, paid once by the operator |
| Join, trade, ring the bell, close the round | Ephemeral Rollup | free, lands in milliseconds |
| News randomness | MagicBlock VRF on the rollup | free |
| Closing bell | rollup commits the table and schedules a Magic Action | none |
| Season hall of fame | the Magic Action runs `record_round` on Solana devnet | none, paid from the bell escrow |

Every client subscribes to the table account over a websocket, so all traders see each fill and each news shock at the same moment.

### Three MagicBlock primitives in one round

1. **Ephemeral Rollup.** Four pit tables are delegated once. Join, trade, ring the bell and request news all run on the rollup with zero-SOL session keys.
2. **VRF.** Every 15 seconds the pit requests randomness on the ephemeral queue. The scoped callback `news_callback` picks one of 16 headlines and shocks the price for the whole room.
3. **Magic Actions.** At the closing bell `close_and_record` marks the books, commits the table and attaches a post-commit action. After the commit lands, the rollup calls `record_round` on Solana. It reads the committed table, checks the PDA, counts each round once and writes the winner into the `Season` account. The lobby reads that account straight from devnet.

The bell is rung by a tiny Vercel function (`api/bell.js`) with its own key, because the action fees come from that key's escrow. If the function is down, any browser in the pit closes the round with `close_round` and `commit_table`, so a round never gets stuck.

## On-chain

| | Address |
|---|---|
| Program | [`455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S`](https://explorer.solana.com/address/455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S?cluster=devnet) |
| Season hall of fame, written by Magic Actions | [`DjFFzEUJotHfLEhBC5C5eyonjsKUfgWq5sCNEmhXqJn3`](https://explorer.solana.com/address/DjFFzEUJotHfLEhBC5C5eyonjsKUfgWq5sCNEmhXqJn3?cluster=devnet) |
| North pit (table 1) | [`8eKpdTPdvQ1Kmfx7zDJHKxCMRQ3gGbt77NXdT3t9pibT`](https://explorer.solana.com/address/8eKpdTPdvQ1Kmfx7zDJHKxCMRQ3gGbt77NXdT3t9pibT?cluster=devnet) |
| South pit (table 2) | [`GKUvrhb7UiXnqpqBQEu3PrVYjzikpFHwEWbrPgWsSduN`](https://explorer.solana.com/address/GKUvrhb7UiXnqpqBQEu3PrVYjzikpFHwEWbrPgWsSduN?cluster=devnet) |
| Night pit (table 3) | [`J2LmfmtgXNPYACtjVknGaLWmcWrT8d4TgbbyDhuieP9w`](https://explorer.solana.com/address/J2LmfmtgXNPYACtjVknGaLWmcWrT8d4TgbbyDhuieP9w?cluster=devnet) |
| Rookie pit (table 4) | [`DVsu96S9NP5B7UsYGYR24xgkBxwepvHaFw152qaMSwHU`](https://explorer.solana.com/address/DVsu96S9NP5B7UsYGYR24xgkBxwepvHaFw152qaMSwHU?cluster=devnet) |
| Rollup validator | `MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e` (devnet-eu.magicblock.app) |
| Bell key (action escrow authority) | `BPdgAk37iadZYR9X7G12NviDWDcRKkaQCo3NWWm8dsHe` |

## Architecture

```mermaid
sequenceDiagram
    participant S as Solana devnet
    participant R as Ephemeral Rollup
    participant V as VRF oracle
    participant T as Trader browser
    participant B as Bell function

    S-->>R: tables delegated once
    T->>R: join, start_round
    loop 90 seconds
        T->>R: trade(side, lots)
        R-->>T: table update over websocket
        T->>R: request_news every 15 s
        R->>V: randomness request
        V->>R: news_callback(randomness)
    end
    T->>B: closing bell
    B->>R: close_and_record
    R->>S: table committed
    R->>S: Magic Action record_round writes the season
```

The program is written with Anchor and the MagicBlock `ephemeral-rollups-sdk`:

- `lib.rs` routes instructions, `market.rs` holds the pure game rules, `news.rs` turns VRF randomness into a headline.
- `record_round` is the Magic Action handler. It is permissionless and idempotent, because it only copies what the committed table already says.
- The table is one account of about 1.6 KB: eight seats, the last 24 fills and headlines, 96 price points for the chart and a five-row hall of fame.

The web app is plain TypeScript with Vite and `@solana/web3.js`, no framework. Full map of files and layers: [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it yourself

```bash
npm install
npm run dev
```

The app talks to the program already deployed on devnet. To deploy your own copy:

```bash
npm run program:build
solana program deploy target/deploy/trading_pit.so
solana-keygen new -o bell.json
node scripts/setup-tables.mjs ~/.config/solana/id.json $(solana-keygen pubkey bell.json)
```

Then put your program id in `programs/trading-pit/src/lib.rs`, `app/src/config.ts`, `scripts/setup-tables.mjs` and `api/bell.js`, and set `PIT_BELL_KEY` to the contents of `bell.json` in your Vercel project.

Toolchain used: Rust 1.97, Solana CLI 4.4, Anchor 1.0.2, ephemeral-rollups-sdk 0.16.2, Node 22.

## Built for

MagicBlock Solana Blitz v11, *Play the Market: Entertainment Finance*, December 2026.
