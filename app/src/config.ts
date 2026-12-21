import { PublicKey } from "@solana/web3.js";

export const PROGRAM_ID = new PublicKey("455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S");
export const ROLLUP_RPC = "https://devnet-eu.magicblock.app";
export const ROLLUP_WS = "wss://devnet-eu.magicblock.app";
export const BASE_RPC = "https://api.devnet.solana.com";

export const VRF_PROGRAM = new PublicKey("Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz");
export const VRF_QUEUE = new PublicKey("5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc");
export const SLOT_HASHES = new PublicKey("SysvarS1otHashes111111111111111111111111111");
export const MAGIC_PROGRAM = new PublicKey("Magic11111111111111111111111111111111111111");
export const MAGIC_CONTEXT = new PublicKey("MagicContext1111111111111111111111111111111");

export const TABLE_IDS = [1, 2, 3, 4];
export const TABLE_NAMES: Record<number, string> = {
  1: "North pit",
  2: "South pit",
  3: "Night pit",
  4: "Rookie pit",
};

export const APP_URL = "https://trading-pit-game.vercel.app";

export const CONTRACT = "Pork bellies";
export const CONTRACT_CODE = "PB H27";

export const MAX_SEATS = 8;
export const ROUND_SECS = 90;
export const NEWS_EVERY_SECS = 15;
export const MAX_POSITION = 10;
export const MAX_CLIP = 3;
export const LOT_UNITS = 100;
export const START_PRICE = 10_000;

export const JACKETS = [
  { name: "Red", color: "#d7263d", ink: "#fff" },
  { name: "Gold", color: "#f4c430", ink: "#1b1b1b" },
  { name: "Royal", color: "#2563eb", ink: "#fff" },
  { name: "Kelly", color: "#16a34a", ink: "#fff" },
  { name: "Plum", color: "#8b5cf6", ink: "#fff" },
  { name: "Tangerine", color: "#f97316", ink: "#1b1b1b" },
  { name: "Teal", color: "#0ea5b7", ink: "#fff" },
  { name: "Pink", color: "#ec4899", ink: "#fff" },
];

export const explorerTx = (signature: string, layer: "rollup" | "base") =>
  layer === "rollup"
    ? `https://explorer.solana.com/tx/${signature}?cluster=custom&customUrl=${encodeURIComponent(ROLLUP_RPC)}`
    : `https://explorer.solana.com/tx/${signature}?cluster=devnet`;

export const explorerAddress = (address: string, layer: "rollup" | "base") =>
  layer === "rollup"
    ? `https://explorer.solana.com/address/${address}?cluster=custom&customUrl=${encodeURIComponent(ROLLUP_RPC)}`
    : `https://explorer.solana.com/address/${address}?cluster=devnet`;
