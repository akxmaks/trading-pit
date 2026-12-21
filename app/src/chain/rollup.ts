import {
  AccountInfo,
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { Buffer } from "buffer/";
import { BASE_RPC, ROLLUP_RPC, ROLLUP_WS } from "../config";

export type SendResult = { signature: string; ms: number; error?: string };

const PROGRAM_ERRORS = [
  "The round is not live",
  "The bell has rung",
  "A round is already running",
  "The round is still running",
  "You do not have a seat here",
  "Every seat is taken",
  "Side must be buy or sell",
  "Clip size must be 1 to 3 lots",
  "Position limit is 10 lots",
  "News is not due yet",
  "Only the table owner can do this",
];

const describeError = (error: unknown): string => {
  const text = typeof error === "string" ? error : JSON.stringify(error);
  const custom = text.match(/"Custom":(\d+)/);
  if (custom) {
    const code = Number(custom[1]) - 6000;
    return PROGRAM_ERRORS[code] ?? `Program error ${custom[1]}`;
  }
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
};

export class Rollup {
  readonly connection = new Connection(ROLLUP_RPC, { commitment: "processed", wsEndpoint: ROLLUP_WS });
  readonly base = new Connection(BASE_RPC, "confirmed");
  private blockhash: { value: string; lastValid: number } | null = null;
  private clockOffsetMs = 0;
  private timer: number | undefined;

  async warm(): Promise<void> {
    await Promise.all([this.refreshBlockhash(), this.syncClock()]);
    if (this.timer === undefined) {
      this.timer = window.setInterval(() => void this.refreshBlockhash(), 12_000);
    }
  }

  now(): number {
    return (Date.now() + this.clockOffsetMs) / 1000;
  }

  private async refreshBlockhash(): Promise<void> {
    try {
      const latest = await this.connection.getLatestBlockhash("processed");
      this.blockhash = { value: latest.blockhash, lastValid: latest.lastValidBlockHeight };
    } catch {
      return;
    }
  }

  private async syncClock(): Promise<void> {
    try {
      const slot = await this.connection.getSlot("processed");
      const seconds = await this.connection.getBlockTime(slot);
      if (seconds === null) return;
      const offset = seconds * 1000 - Date.now();
      this.clockOffsetMs = Math.abs(offset) > 1500 ? offset : 0;
    } catch {
      return;
    }
  }

  async send(signer: Keypair, instructions: TransactionInstruction[]): Promise<SendResult> {
    if (!this.blockhash) await this.refreshBlockhash();
    const blockhash = this.blockhash;
    if (!blockhash) return { signature: "", ms: 0, error: "Rollup is not reachable" };
    const tx = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 + Math.floor(Math.random() * 20_000) }),
      ...instructions,
    );
    tx.recentBlockhash = blockhash.value;
    tx.feePayer = signer.publicKey;
    tx.sign(signer);
    const started = performance.now();
    let signature = "";
    try {
      signature = await this.connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
      const result = await this.connection.confirmTransaction(
        { signature, blockhash: blockhash.value, lastValidBlockHeight: blockhash.lastValid },
        "processed",
      );
      const ms = Math.round(performance.now() - started);
      return result.value.err ? { signature, ms, error: describeError(result.value.err) } : { signature, ms };
    } catch (error) {
      return { signature, ms: Math.round(performance.now() - started), error: describeError(String(error)) };
    }
  }

  watch(address: PublicKey, onData: (data: Uint8Array) => void): () => void {
    const id = this.connection.onAccountChange(
      address,
      (info: AccountInfo<Buffer>) => onData(new Uint8Array(info.data)),
      { commitment: "processed" },
    );
    return () => void this.connection.removeAccountChangeListener(id).catch(() => undefined);
  }

  async read(address: PublicKey): Promise<Uint8Array | null> {
    const info = await this.connection.getAccountInfo(address, "processed");
    return info ? new Uint8Array(info.data) : null;
  }

  async readMany(addresses: PublicKey[]): Promise<(Uint8Array | null)[]> {
    const infos = await this.connection.getMultipleAccountsInfo(addresses, "processed");
    return infos.map((info) => (info ? new Uint8Array(info.data) : null));
  }

  async readBase(address: PublicKey): Promise<Uint8Array | null> {
    const info = await this.base.getAccountInfo(address, "confirmed");
    return info ? new Uint8Array(info.data) : null;
  }

  async lastBaseCommit(address: PublicKey): Promise<string | null> {
    try {
      const signatures = await this.base.getSignaturesForAddress(address, { limit: 1 });
      return signatures[0]?.signature ?? null;
    } catch {
      return null;
    }
  }
}

export const ringClosingBell = async (tableId: number): Promise<string | null> => {
  try {
    const response = await fetch(`/api/bell?table=${tableId}`, { method: "POST" });
    if (!response.ok) return null;
    const body = (await response.json()) as { signature?: string };
    return body.signature ?? null;
  } catch {
    return null;
  }
};

export const rollup = new Rollup();
