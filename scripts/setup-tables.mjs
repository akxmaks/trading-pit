import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";

const PROGRAM_ID = new PublicKey("455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S");
const DELEGATION_PROGRAM = new PublicKey("DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh");
const VALIDATOR = new PublicKey(process.env.PIT_VALIDATOR ?? "MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e");
const BASE_RPC = process.env.PIT_BASE_RPC ?? "https://api.devnet.solana.com";
const TABLE_IDS = (process.env.PIT_TABLES ?? "1,2,3,4").split(",").map(Number);
const keyPath = process.argv[2];
const bellKey = process.argv[3];

if (!keyPath || !bellKey) {
  console.error("usage: node scripts/setup-tables.mjs <deployer-keypair.json> <bell-public-key>");
  process.exit(1);
}

const authority = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath, "utf8"))));
const connection = new Connection(BASE_RPC, "confirmed");

const discriminator = (name) => createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
const pda = (seeds, program) => PublicKey.findProgramAddressSync(seeds, program)[0];
const tablePda = (id) => pda([Buffer.from("pit-table"), Buffer.from([id])], PROGRAM_ID);
const seasonPda = pda([Buffer.from("season")], PROGRAM_ID);
const bell = new PublicKey(bellKey);
const ACTION_ESCROW_INDEX = 255;
const bellEscrow = pda([Buffer.from("balance"), bell.toBuffer(), Buffer.from([ACTION_ESCROW_INDEX])], DELEGATION_PROGRAM);
const ESCROW_TARGET = BigInt(process.env.PIT_ESCROW_LAMPORTS ?? "200000000");

const createSeasonIx = () =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: seasonPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: discriminator("create_season"),
  });

const topUpEscrowIx = (lamports) => {
  const data = Buffer.alloc(17);
  data.writeBigUInt64LE(9n, 0);
  data.writeBigUInt64LE(lamports, 8);
  data.writeUInt8(ACTION_ESCROW_INDEX, 16);
  return new TransactionInstruction({
    programId: DELEGATION_PROGRAM,
    keys: [
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: bell, isSigner: false, isWritable: false },
      { pubkey: bellEscrow, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
};

const createTableIx = (id) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: tablePda(id), isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([discriminator("create_table"), Buffer.from([id])]),
  });

const delegateTableIx = (id) => {
  const table = tablePda(id);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: pda([Buffer.from("buffer"), table.toBuffer()], PROGRAM_ID), isSigner: false, isWritable: true },
      { pubkey: pda([Buffer.from("delegation"), table.toBuffer()], DELEGATION_PROGRAM), isSigner: false, isWritable: true },
      { pubkey: pda([Buffer.from("delegation-metadata"), table.toBuffer()], DELEGATION_PROGRAM), isSigner: false, isWritable: true },
      { pubkey: table, isSigner: false, isWritable: true },
      { pubkey: PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: DELEGATION_PROGRAM, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: VALIDATOR, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([discriminator("delegate_table"), Buffer.from([id])]),
  });
};

{
  const tx = new Transaction();
  if (!(await connection.getAccountInfo(seasonPda))) tx.add(createSeasonIx());
  const escrow = await connection.getBalance(bellEscrow);
  if (BigInt(escrow) < ESCROW_TARGET / 2n) tx.add(topUpEscrowIx(ESCROW_TARGET - BigInt(escrow)));
  if (tx.instructions.length) {
    const signature = await sendAndConfirmTransaction(connection, tx, [authority], { commitment: "confirmed" });
    console.log(`season ${seasonPda.toBase58()} and bell escrow ${bellEscrow.toBase58()} ready ${signature}`);
  } else {
    console.log(`season ${seasonPda.toBase58()} ready, bell escrow holds ${escrow} lamports`);
  }
}

for (const id of TABLE_IDS) {
  const table = tablePda(id);
  const info = await connection.getAccountInfo(table);
  const tx = new Transaction();
  if (!info) tx.add(createTableIx(id));
  if (!info || info.owner.equals(PROGRAM_ID)) tx.add(delegateTableIx(id));
  if (tx.instructions.length === 0) {
    console.log(`table ${id} ${table.toBase58()} already delegated`);
    continue;
  }
  const signature = await sendAndConfirmTransaction(connection, tx, [authority], { commitment: "confirmed" });
  console.log(`table ${id} ${table.toBase58()} ready ${signature}`);
}
