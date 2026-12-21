import { AccountMeta, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer/";
import { MAGIC_CONTEXT, MAGIC_PROGRAM, PROGRAM_ID, SLOT_HASHES, VRF_PROGRAM, VRF_QUEUE } from "../config";
import { encodeName } from "./codec";

const DISCRIMINATORS = {
  join: [206, 55, 2, 106, 113, 220, 17, 163],
  leave: [59, 234, 148, 108, 107, 149, 173, 112],
  startRound: [144, 144, 43, 7, 193, 42, 217, 215],
  trade: [178, 144, 26, 216, 241, 187, 206, 130],
  requestNews: [174, 88, 233, 70, 79, 175, 209, 94],
  closeRound: [149, 14, 81, 88, 230, 226, 234, 37],
  commitTable: [136, 45, 98, 44, 165, 128, 228, 243],
} as const;

export const tableAddress = (tableId: number): PublicKey =>
  PublicKey.findProgramAddressSync([Buffer.from("pit-table"), Buffer.from([tableId])], PROGRAM_ID)[0];

export const seasonAddress = PublicKey.findProgramAddressSync([Buffer.from("season")], PROGRAM_ID)[0];

const vrfIdentity = PublicKey.findProgramAddressSync([Buffer.from("identity")], PROGRAM_ID)[0];

const build = (
  name: keyof typeof DISCRIMINATORS,
  signer: PublicKey,
  table: PublicKey,
  args: number[] = [],
  extra: AccountMeta[] = [],
  signerWritable = false,
) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: signer, isSigner: true, isWritable: signerWritable },
      { pubkey: table, isSigner: false, isWritable: true },
      ...extra,
    ],
    data: Buffer.from([...DISCRIMINATORS[name], ...args]),
  });

export const joinIx = (player: PublicKey, table: PublicKey, name: string, jacket: number) =>
  build("join", player, table, [...encodeName(name), jacket]);

export const leaveIx = (player: PublicKey, table: PublicKey) => build("leave", player, table);

export const startRoundIx = (player: PublicKey, table: PublicKey) => build("startRound", player, table);

export const tradeIx = (player: PublicKey, table: PublicKey, side: number, size: number) =>
  build("trade", player, table, [side, size]);

export const requestNewsIx = (payer: PublicKey, table: PublicKey, seed: number) =>
  build(
    "requestNews",
    payer,
    table,
    [seed & 0xff],
    [
      { pubkey: VRF_QUEUE, isSigner: false, isWritable: true },
      { pubkey: vrfIdentity, isSigner: false, isWritable: false },
      { pubkey: VRF_PROGRAM, isSigner: false, isWritable: false },
      { pubkey: SLOT_HASHES, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    true,
  );

export const closeRoundIx = (caller: PublicKey, table: PublicKey) => build("closeRound", caller, table);

export const commitTableIx = (payer: PublicKey, table: PublicKey) =>
  build(
    "commitTable",
    payer,
    table,
    [],
    [
      { pubkey: MAGIC_PROGRAM, isSigner: false, isWritable: false },
      { pubkey: MAGIC_CONTEXT, isSigner: false, isWritable: true },
    ],
    true,
  );
