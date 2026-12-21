import { Keypair } from "@solana/web3.js";

const read = (slot: string): Keypair | null => {
  try {
    const raw = localStorage.getItem(slot);
    return raw ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw))) : null;
  } catch {
    return null;
  }
};

const write = (slot: string, keypair: Keypair) => {
  try {
    localStorage.setItem(slot, JSON.stringify(Array.from(keypair.secretKey)));
  } catch {
    return;
  }
};

export const sessionKey = (slot = "pit.session"): Keypair => {
  const existing = read(slot);
  if (existing) return existing;
  const fresh = Keypair.generate();
  write(slot, fresh);
  return fresh;
};

export const botKey = (index: number): Keypair => sessionKey(`pit.local.${index}`);
