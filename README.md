# Trading Pit

An open-outcry futures pit that runs on a MagicBlock Ephemeral Rollup.

Up to eight traders stand in one pit and trade one pork bellies contract for ninety seconds.
You shout BUY or SELL with a tap, and your order moves the shared price for everyone.
Every shout is a real transaction. Market news is drawn by a verifiable random function and hits the whole room at once.
At the closing bell the program marks every book to the last price, crowns the winner and commits the table to Solana.

**Play:** https://trading-pit-game.vercel.app

![A live round on desktop: price board, news flash drawn by VRF, the octagon pit and the tape](docs/pit-desktop.png)

<img src="docs/pit-phone.png" alt="The same round on a phone" width="320">

## How to play

1. Pick a name and a jacket color, then pick a pit.
2. Ring the opening bell. Alone? Press *Call the locals* and three house traders join you.
3. Tap **Buy** or **Sell** (or press ↑ / ↓, or swipe up / down on the pit). Choose 1, 2 or 3 lots per shout.
4. Every lot you buy pushes the price up 0.18%, every lot you sell pushes it down. You fill at the price after your own push, so you cannot pump a profit alone. You profit when the room or the news moves the price your way.
5. Every 15 seconds a headline hits the wire. It can move the price from 1.5% to 25%.
6. Position limit is 10 lots long or short. When the clock runs out your book is marked to the last price. Best P&L wins the round and goes to the table's hall of fame.

No wallet and no SOL needed. Your browser keeps a session key with an empty balance, because transactions on the rollup are free.

## Why an Ephemeral Rollup

A pit only feels like a pit when the price reacts the instant someone shouts. On Solana devnet a round with eight people tapping would mean hundreds of paid transactions and a second of wait for each one.

| What happens | Where | Cost to the player |
|---|---|---|
| Table accounts are created and delegated once | Solana devnet | none, paid once by the operator |
| Join, trade, ring the bell, close the round | Ephemeral Rollup | free, lands in milliseconds |
| News randomness | MagicBlock VRF on the rollup | free |
| Table state with results and hall of fame | committed back to Solana every 30 s and at every closing bell | none |

Every client subscribes to the table account over a websocket, so all traders see each fill and each news shock at the same moment.

## On-chain

| | Address |
|---|---|
| Program | [`455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S`](https://explorer.solana.com/address/455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S?cluster=devnet) |
| North pit (table 1) | [`8eKpdTPdvQ1Kmfx7zDJHKxCMRQ3gGbt77NXdT3t9pibT`](https://explorer.solana.com/address/8eKpdTPdvQ1Kmfx7zDJHKxCMRQ3gGbt77NXdT3t9pibT?cluster=devnet) |
| South pit (table 2) | [`GKUvrhb7UiXnqpqBQEu3PrVYjzikpFHwEWbrPgWsSduN`](https://explorer.solana.com/address/GKUvrhb7UiXnqpqBQEu3PrVYjzikpFHwEWbrPgWsSduN?cluster=devnet) |
| Night pit (table 3) | [`J2LmfmtgXNPYACtjVknGaLWmcWrT8d4TgbbyDhuieP9w`](https://explorer.solana.com/address/J2LmfmtgXNPYACtjVknGaLWmcWrT8d4TgbbyDhuieP9w?cluster=devnet) |
| Rookie pit (table 4) | [`DVsu96S9NP5B7UsYGYR24xgkBxwepvHaFw152qaMSwHU`](https://explorer.solana.com/address/DVsu96S9NP5B7UsYGYR24xgkBxwepvHaFw152qaMSwHU?cluster=devnet) |
| Rollup validator | `MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e` (devnet-eu.magicblock.app) |

## Architecture

```mermaid
sequenceDiagram
    participant S as Solana devnet
    participant R as Ephemeral Rollup
    participant V as VRF oracle
    participant T as Trader browser

    S-->>R: tables delegated once
    T->>R: join, start_round
    loop 90 seconds
        T->>R: trade(side, lots)
        R-->>T: table update over websocket
        T->>R: request_news every 15 s
        R->>V: randomness request
        V->>R: news_callback(randomness)
    end
    T->>R: close_round, commit_table
    R->>S: results committed
```

The program is written with Anchor and the MagicBlock `ephemeral-rollups-sdk`:

- `lib.rs` routes instructions, `market.rs` holds the pure game rules, `news.rs` turns VRF randomness into a headline.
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
node scripts/setup-tables.mjs ~/.config/solana/id.json
```

Then put your program id in `programs/trading-pit/src/lib.rs`, `app/src/config.ts` and `scripts/setup-tables.mjs`.

Toolchain used: Rust 1.97, Solana CLI 4.4, Anchor 1.0.2, ephemeral-rollups-sdk 0.16.2, Node 22.

## Built for

MagicBlock Solana Blitz v11, *Play the Market: Entertainment Finance*, December 2026.
