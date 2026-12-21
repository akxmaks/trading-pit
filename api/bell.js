import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

const PROGRAM_ID = new PublicKey("455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S");
const ROLLUP_RPC = "https://devnet-eu.magicblock.app";
const MAGIC_PROGRAM = new PublicKey("Magic11111111111111111111111111111111111111");
const MAGIC_CONTEXT = new PublicKey("MagicContext1111111111111111111111111111111");
const CLOSE_AND_RECORD = [94, 224, 245, 11, 79, 150, 148, 58];
const STATUS_LIVE = 1;

const season = PublicKey.findProgramAddressSync([Buffer.from("season")], PROGRAM_ID)[0];
const tableAddress = (id) => PublicKey.findProgramAddressSync([Buffer.from("pit-table"), Buffer.from([id])], PROGRAM_ID)[0];

let bell = null;

const bellKey = () => {
  if (bell) return bell;
  const secret = process.env.PIT_BELL_KEY;
  if (!secret) return null;
  bell = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
  return bell;
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const id = Number(req.query?.table);
  if (!Number.isInteger(id) || id < 1 || id > 8) {
    res.status(400).json({ error: "Unknown table" });
    return;
  }
  const signer = bellKey();
  if (!signer) {
    res.status(503).json({ error: "Bell is not configured" });
    return;
  }
  const connection = new Connection(ROLLUP_RPC, "processed");
  const table = tableAddress(id);
  const info = await connection.getAccountInfo(table, "processed");
  if (!info) {
    res.status(404).json({ error: "Table not found on the rollup" });
    return;
  }
  const data = info.data;
  const endTs = Number(data.readBigInt64LE(49));
  if (data[10] !== STATUS_LIVE || Date.now() / 1000 < endTs) {
    res.status(409).json({ error: "The bell is not due" });
    return;
  }
  const instruction = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: signer.publicKey, isSigner: true, isWritable: true },
      { pubkey: table, isSigner: false, isWritable: true },
      { pubkey: season, isSigner: false, isWritable: false },
      { pubkey: MAGIC_PROGRAM, isSigner: false, isWritable: false },
      { pubkey: MAGIC_CONTEXT, isSigner: false, isWritable: true },
    ],
    data: Buffer.from(CLOSE_AND_RECORD),
  });
  const latest = await connection.getLatestBlockhash("processed");
  const tx = new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 300_000 + Math.floor(Math.random() * 10_000) }),
    instruction,
  );
  tx.recentBlockhash = latest.blockhash;
  tx.feePayer = signer.publicKey;
  tx.sign(signer);
  try {
    const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    const result = await connection.confirmTransaction(
      { signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
      "processed",
    );
    if (result.value.err) {
      res.status(409).json({ signature, error: JSON.stringify(result.value.err) });
      return;
    }
    res.status(200).json({ signature });
  } catch (error) {
    res.status(502).json({ error: String(error).slice(0, 200) });
  }
}
