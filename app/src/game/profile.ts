import { JACKETS } from "../config";

export type Profile = { name: string; jacket: number };

const KEY = "pit.profile";

const CALLS = ["Ace", "Duke", "Kid", "Red", "Slim", "Tex", "Vinnie", "Mags", "Sully", "Bucky"];

export const loadProfile = (): Profile => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Profile | null;
    if (saved && typeof saved.name === "string" && saved.name.trim()) return saved;
  } catch {
    return fresh();
  }
  return fresh();
};

const fresh = (): Profile => ({
  name: `${CALLS[Math.floor(Math.random() * CALLS.length)]} ${Math.floor(10 + Math.random() * 89)}`,
  jacket: Math.floor(Math.random() * JACKETS.length),
});

export const saveProfile = (profile: Profile): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name: profile.name.trim().slice(0, 16), jacket: profile.jacket }));
  } catch {
    return;
  }
};
