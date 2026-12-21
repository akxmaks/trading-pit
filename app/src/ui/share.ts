import { APP_URL, JACKETS } from "../config";
import { formatMoney } from "../game/view";

export type RoundCard = {
  name: string;
  pnl: number;
  rank: number;
  traders: number;
  pit: string;
  round: number;
  jacket: number;
  fills: number;
};

const WIDTH = 1200;
const HEIGHT = 630;

const octagon = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = Math.PI / 8 + (i * Math.PI) / 4;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
};

const ledText = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string) => {
  const off = document.createElement("canvas");
  off.width = WIDTH;
  off.height = size + 40;
  const octx = off.getContext("2d") as CanvasRenderingContext2D;
  octx.font = `900 ${size}px "Big Shoulders Display", Impact, sans-serif`;
  octx.textBaseline = "top";
  octx.fillStyle = "#fff";
  octx.fillText(text, 0, 10);
  const dot = document.createElement("canvas");
  dot.width = 6;
  dot.height = 6;
  const dctx = dot.getContext("2d") as CanvasRenderingContext2D;
  dctx.fillStyle = color;
  dctx.beginPath();
  dctx.arc(3, 3, 2.4, 0, Math.PI * 2);
  dctx.fill();
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = octx.createPattern(dot, "repeat") as CanvasPattern;
  octx.fillRect(0, 0, off.width, off.height);
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.drawImage(off, x, y - 10);
  ctx.restore();
};

const trader = (ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, color: string, badge: string) => {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 31, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(13, 2);
  ctx.lineTo(23, -20);
  ctx.stroke();
  ctx.fillStyle = "#e8b994";
  ctx.beginPath();
  ctx.arc(24, -24, 4.8, 0, Math.PI * 2);
  ctx.fill();
  const jacket = ctx.createLinearGradient(0, -3, 8, 30);
  jacket.addColorStop(0, color);
  jacket.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-21, 30);
  ctx.quadraticCurveTo(-23, 4, -12, -3);
  ctx.lineTo(12, -3);
  ctx.quadraticCurveTo(23, 4, 21, 30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = jacket;
  ctx.fill();
  ctx.fillStyle = "#f4f1ea";
  ctx.beginPath();
  ctx.moveTo(-7, -3);
  ctx.lineTo(0, 12);
  ctx.lineTo(7, -3);
  ctx.fill();
  ctx.fillStyle = "#1f2a44";
  ctx.fillRect(-1.8, -1, 3.6, 11);
  ctx.fillStyle = "#f3ecdc";
  ctx.fillRect(-18.5, 7, 15, 9.5);
  ctx.fillStyle = "#1d2433";
  ctx.font = "800 7px Archivo, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(badge, -11, 14.3);
  ctx.fillStyle = "#e8b994";
  ctx.beginPath();
  ctx.arc(0, -14, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b2118";
  ctx.beginPath();
  ctx.moveTo(-10.5, -15);
  ctx.quadraticCurveTo(-11, -27, 0, -27.5);
  ctx.quadraticCurveTo(11, -27, 10.5, -15);
  ctx.quadraticCurveTo(6, -21, 0, -21);
  ctx.quadraticCurveTo(-6, -21, -10.5, -15);
  ctx.fill();
  ctx.fillStyle = "#1b1b1b";
  ctx.beginPath();
  ctx.arc(-3.6, -14.5, 1.2, 0, Math.PI * 2);
  ctx.arc(3.6, -14.5, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5b1f17";
  ctx.beginPath();
  ctx.ellipse(0, -8, 2.8, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

export const renderCard = async (card: RoundCard): Promise<Blob> => {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.fillStyle = "#14213d";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#172848";
  for (let y = 0; y < HEIGHT; y += 56) {
    for (let x = (y / 56) % 2 ? 0 : 28; x < WIDTH; x += 56) ctx.fillRect(x, y, 28, 28);
  }
  const glow = ctx.createRadialGradient(900, 300, 40, 900, 300, 380);
  glow.addColorStop(0, "rgba(255,226,170,0.18)");
  glow.addColorStop(1, "rgba(255,226,170,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  octagon(ctx, 900, 315, 250);
  ctx.fillStyle = "#a8703a";
  ctx.fill();
  octagon(ctx, 900, 315, 236);
  ctx.fillStyle = "#1e3a70";
  ctx.fill();
  octagon(ctx, 900, 315, 170);
  ctx.fillStyle = "#18305e";
  ctx.fill();
  octagon(ctx, 900, 315, 104);
  ctx.fillStyle = "#0d1a33";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,178,30,0.45)";
  ctx.lineWidth = 3;
  ctx.stroke();

  const tickets = ["#f3ecdc", "#ffe58a", "#ffc3cf", "#c7ebc8", "#cfe0ff"];
  for (let i = 0; i < 34; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = 110 + Math.random() * 110;
    ctx.save();
    ctx.translate(900 + r * Math.cos(angle), 315 + r * Math.sin(angle));
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = tickets[i % tickets.length];
    ctx.fillRect(-9, -6, 18, 12);
    ctx.restore();
  }
  const color = JACKETS[card.jacket % JACKETS.length].color;
  const badge = card.name.split(/\s+/).map((p) => p[0] ?? "").join("").slice(0, 3).toUpperCase();
  trader(ctx, 900, 330, 4.2, color, badge);

  const up = card.pnl >= 0;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffb21e";
  ctx.font = '900 64px "Big Shoulders Display", Impact, sans-serif';
  ctx.fillText("Trading Pit", 64, 110);
  ctx.fillStyle = "#e9edf5";
  ctx.font = '800 40px "Big Shoulders Display", Impact, sans-serif';
  ctx.fillText(`${card.name} ${up ? "made" : "lost"}`, 64, 196);
  ledText(ctx, formatMoney(card.pnl), 58, 212, 150, up ? "#4dff9a" : "#ff5a5a");
  ctx.fillStyle = "#e9edf5";
  ctx.font = '800 40px "Big Shoulders Display", Impact, sans-serif';
  ctx.fillText("in ninety seconds of open outcry", 64, 420);
  ctx.fillStyle = "#9aa7bf";
  ctx.font = "600 26px Archivo, sans-serif";
  ctx.fillText(`Rank ${card.rank} of ${card.traders}  ·  ${card.pit}, round ${card.round}  ·  ${card.fills} fills`, 64, 470);
  ctx.fillStyle = "#e9edf5";
  ctx.font = "600 24px Archivo, sans-serif";
  ctx.fillText("Every shout was a transaction on a MagicBlock Ephemeral Rollup.", 64, 556);
  ctx.fillStyle = "#ffb21e";
  ctx.font = "700 24px Archivo, sans-serif";
  ctx.fillText(APP_URL.replace("https://", ""), 64, 592);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No card"))), "image/png"));
};

export const shareText = (card: RoundCard): string =>
  card.pnl >= 0
    ? `I just made ${formatMoney(card.pnl)} in 90 seconds in the Trading Pit 🔔 Rank ${card.rank} of ${card.traders}. Every shout was a transaction on @magicblock's Ephemeral Rollup. Beat me:`
    : `Got carried out of the Trading Pit with ${formatMoney(card.pnl)} 📉 Every shout was a transaction on @magicblock's Ephemeral Rollup. Think you can do better?`;

export const postOnX = (card: RoundCard): void => {
  const url = `https://x.com/intent/post?text=${encodeURIComponent(shareText(card))}&url=${encodeURIComponent(APP_URL)}`;
  window.open(url, "_blank", "noopener");
};

export const shareCard = async (card: RoundCard): Promise<void> => {
  const blob = await renderCard(card);
  const file = new File([blob], "trading-pit-round.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${shareText(card)} ${APP_URL}` });
      return;
    } catch {
      return;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 4000);
};
