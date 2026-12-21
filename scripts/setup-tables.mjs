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

if (!keyPath) {
  console.error("usage: node scripts/setup-tables.mjs <deployer-keypair.json>");
  process.exit(1);
}

const authority = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath, "utf8"))));
const connection = new Connection(BASE_RPC, "confirmed");

const discriminator = (name) => createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
const pda = (seeds, program) => PublicKey.findProgramAddressSync(seeds, program)[0];
const tablePda = (id) => pda([Buffer.from("pit-table"), Buffer.from([id])], PROGRAM_ID);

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
