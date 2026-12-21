import { createPrivateKey, sign } from "node:crypto";

const ROLLUP_RPC = "https://devnet-eu.magicblock.app";
const PROGRAM_ID = "455xA2qHVf2NQEuTikXKeRCPcRaNJq4Ykub8VtF5Z69S";
const SEASON = "DjFFzEUJotHfLEhBC5C5eyonjsKUfgWq5sCNEmhXqJn3";
const MAGIC_PROGRAM = "Magic11111111111111111111111111111111111111";
const MAGIC_CONTEXT = "MagicContext1111111111111111111111111111111";
const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";
const TABLES = {
  1: "8eKpdTPdvQ1Kmfx7zDJHKxCMRQ3gGbt77NXdT3t9pibT",
  2: "GKUvrhb7UiXnqpqBQEu3PrVYjzikpFHwEWbrPgWsSduN",
  3: "J2LmfmtgXNPYACtjVknGaLWmcWrT8d4TgbbyDhuieP9w",
  4: "DVsu96S9NP5B7UsYGYR24xgkBxwepvHaFw152qaMSwHU",
};
const CLOSE_AND_RECORD = [94, 224, 245, 11, 79, 150, 148, 58];
const STATUS_LIVE = 1;
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");

const toBase58 = (bytes) => {
  let value = BigInt(`0x${Buffer.from(bytes).toString("hex") || "0"}`);
  let out = "";
  while (value > 0n) {
    out = ALPHABET[Number(value % 58n)] + out;
    value /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    out = `1${out}`;
  }
  return out;
};

const fromBase58 = (text) => {
  let value = 0n;
  for (const char of text) value = value * 58n + BigInt(ALPHABET.indexOf(char));
  const hex = value.toString(16);
  const body = value === 0n ? Buffer.alloc(0) : Buffer.from(hex.padStart(hex.length + (hex.length % 2), "0"), "hex");
  const zeros = text.match(/^1*/)[0].length;
  const out = Buffer.concat([Buffer.alloc(zeros), body]);
  return out.length === 32 ? out : Buffer.concat([Buffer.alloc(32 - out.length), out]);
};

const compact = (n) => {
  const out = [];
  let rest = n;
  for (;;) {
    let byte = rest & 0x7f;
    rest >>= 7;
    if (rest === 0) {
      out.push(byte);
      return out;
    }
    out.push(byte | 0x80);
  }
};

const rpc = async (method, params) => {
  const response = await fetch(ROLLUP_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await response.json();
  if (body.error) throw new Error(body.error.message ?? JSON.stringify(body.error));
  return body.result;
};

let bell = null;

const bellKey = () => {
  if (bell) return bell;
  const secret = process.env.PIT_BELL_KEY;
  if (!secret) return null;
  const bytes = Buffer.from(JSON.parse(secret));
  bell = {
    publicKey: bytes.subarray(32, 64),
    privateKey: createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, bytes.subarray(0, 32)]), format: "der", type: "pkcs8" }),
  };
  return bell;
};

const closeAndRecordTx = (signer, table, blockhash) => {
  const keys = [signer.publicKey, fromBase58(table), fromBase58(MAGIC_CONTEXT), fromBase58(SEASON), fromBase58(MAGIC_PROGRAM), fromBase58(COMPUTE_BUDGET), fromBase58(PROGRAM_ID)];
  const units = 300_000 + Math.floor(Math.random() * 10_000);
  const budget = Buffer.alloc(5);
  budget.writeUInt8(2, 0);
  budget.writeUInt32LE(units, 1);
  const message = Buffer.from([
    1, 0, 4,
    ...compact(keys.length),
    ...Buffer.concat(keys),
    ...fromBase58(blockhash),
    ...compact(2),
    5, ...compact(0), ...compact(budget.length), ...budget,
    6, ...compact(5), 0, 1, 3, 4, 2, ...compact(CLOSE_AND_RECORD.length), ...CLOSE_AND_RECORD,
  ]);
  const signature = sign(null, message, signer.privateKey);
  return { signature: toBase58(signature), wire: Buffer.concat([Buffer.from(compact(1)), signature, message]) };
};

const waitForStatus = async (signature) => {
  for (let i = 0; i < 20; i++) {
    const result = await rpc("getSignatureStatuses", [[signature]]);
    const status = result?.value?.[0];
    if (status) return status;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return null;
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const id = Number(req.query?.table);
  const table = TABLES[id];
  if (!table) {
    res.status(400).json({ error: "Unknown table" });
    return;
  }
  const signer = bellKey();
  if (!signer) {
    res.status(503).json({ error: "Bell is not configured" });
    return;
  }
  try {
    const account = await rpc("getAccountInfo", [table, { encoding: "base64", commitment: "processed" }]);
    if (!account?.value) {
      res.status(404).json({ error: "Table not found on the rollup" });
      return;
    }
    const data = Buffer.from(account.value.data[0], "base64");
    const endTs = Number(data.readBigInt64LE(49));
    if (data[10] !== STATUS_LIVE || Date.now() / 1000 < endTs) {
      res.status(409).json({ error: "The bell is not due" });
      return;
    }
    const latest = await rpc("getLatestBlockhash", [{ commitment: "processed" }]);
    const tx = closeAndRecordTx(signer, table, latest.value.blockhash);
    await rpc("sendTransaction", [tx.wire.toString("base64"), { encoding: "base64", skipPreflight: true }]);
    const status = await waitForStatus(tx.signature);
    if (status?.err) {
      res.status(409).json({ signature: tx.signature, error: JSON.stringify(status.err) });
      return;
    }
    res.status(200).json({ signature: tx.signature });
  } catch (error) {
    res.status(502).json({ error: String(error).slice(0, 200) });
  }
}
