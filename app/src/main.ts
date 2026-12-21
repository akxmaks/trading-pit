import { Buffer } from "buffer/";
import "./styles/base.css";
import "./styles/pit.css";
import { mountLobby } from "./ui/lobby";
import { mountPit } from "./ui/pit-screen";

(globalThis as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer;

const root = document.getElementById("app") as HTMLElement;
let current: { dispose(): void } | null = null;

const route = () => {
  current?.dispose();
  window.scrollTo(0, 0);
  const match = location.hash.match(/^#\/pit\/(\d+)/);
  current = match ? mountPit(root, Number(match[1])) : mountLobby(root);
};

window.addEventListener("hashchange", route);
route();
