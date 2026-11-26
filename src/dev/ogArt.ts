import { CARDS, cardColor } from '../engine/cards';
import { PRESET_POOLS, poolKingdom } from '../engine/pools';
import { backTexture, faceTexture } from '../render/cardArt';
import { COLOR, FONT, TITLE_FONT } from '../render/ui';
import { OG_CARD_H, OG_CARD_W, OG_H, OG_W, cardOrigin } from '../og/layout';

/**
 * Dev page (/og.html) that paints the Open Graph art with the game's own card
 * renderer. `bun run og` drives it headlessly and writes the JPEGs to public/og/.
 * Open it in a browser to eyeball the results.
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Seeded so regenerating the art doesn't churn every PNG. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Dark CRT backdrop: glow, grid, falling hex, scanlines, vignette. */
function backdrop(ctx: CanvasRenderingContext2D, glowX: number) {
  ctx.fillStyle = COLOR.bg;
  ctx.fillRect(0, 0, OG_W, OG_H);
  const g = ctx.createRadialGradient(glowX, OG_H * 0.45, 0, glowX, OG_H * 0.45, OG_W * 0.7);
  g.addColorStop(0, 'rgba(51,255,136,0.16)');
  g.addColorStop(1, 'rgba(51,255,136,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, OG_W, OG_H);

  ctx.strokeStyle = 'rgba(51,255,136,0.05)';
  ctx.lineWidth = 1;
  for (let x = 0.5; x < OG_W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, OG_H); ctx.stroke(); }
  for (let y = 0.5; y < OG_H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(OG_W, y); ctx.stroke(); }

  const r = rng(1337);
  ctx.font = `14px ${FONT}`;
  ctx.textBaseline = 'top';
  for (let col = 0; col < 34; col++) {
    const x = Math.floor(r() * OG_W / 16) * 16;
    const top = r() * OG_H - 200;
    const len = 6 + Math.floor(r() * 18);
    for (let i = 0; i < len; i++) {
      ctx.fillStyle = `rgba(51,255,136,${0.03 + 0.12 * (i / len)})`;
      ctx.fillText(Math.floor(r() * 16).toString(16).toUpperCase(), x, top + i * 16);
    }
  }

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < OG_H; y += 3) ctx.fillRect(0, y, OG_W, 1);
  const v = ctx.createRadialGradient(OG_W / 2, OG_H / 2, OG_H * 0.4, OG_W / 2, OG_H / 2, OG_W * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, OG_W, OG_H);
}

/** Chromatic-ghosted glowing title text, like the start screen's logo. */
function logo(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  ctx.save();
  ctx.font = `${size}px ${TITLE_FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.globalCompositeOperation = 'lighter';
  const off = Math.max(2, size / 40);
  for (const [c, dx] of [[COLOR.red, -off], [COLOR.cyan, off]] as const) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = c;
    ctx.fillText(text, x + dx, y);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = COLOR.green;
  ctx.shadowBlur = size / 5;
  ctx.fillStyle = COLOR.green;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = size / 12;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** A card face (or the back, for id null) with a coloured glow. */
function card(ctx: CanvasRenderingContext2D, id: string | null, x: number, y: number, w: number, h: number, glow: number) {
  const img = (id ? faceTexture(id) : backTexture()).image as HTMLCanvasElement;
  ctx.save();
  ctx.shadowColor = id ? cardColor(CARDS[id]) : COLOR.green;
  ctx.shadowBlur = glow;
  ctx.drawImage(img, x, y, w, h);
  ctx.shadowBlur = 0;
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

/** Glowing VT323 text, aligned as asked. */
function title(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, align: CanvasTextAlign) {
  ctx.save();
  ctx.font = `${size}px ${TITLE_FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOR.green;
  ctx.shadowColor = COLOR.green;
  ctx.shadowBlur = size / 4;
  ctx.fillText(s, x, y);
  ctx.shadowBlur = size / 14;
  ctx.fillText(s, x, y);
  ctx.restore();
}

const JPEG_Q = 0.9;

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, glow = 6) {
  ctx.save();
  ctx.font = `${size}px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillText(s, x, y);
  ctx.restore();
}

/** The site-wide preview: logo, pitch, and a fan of cards. */
function main(): string {
  const [c, ctx] = canvas(OG_W, OG_H);
  backdrop(ctx, OG_W * 0.72);

  const fan = ['firewall', 'worm', 'zeroday', 'botnet', 'honeypot'];
  const cw = 188, ch = cw * (OG_CARD_H / OG_CARD_W);
  fan.forEach((id, i) => {
    const k = i - (fan.length - 1) / 2;
    ctx.save();
    ctx.translate(872 + k * 84, 360 + Math.abs(k) * 22);
    ctx.rotate(k * 0.16);
    card(ctx, id, -cw / 2, -ch / 2, cw, ch, 26);
    ctx.restore();
  });

  logo(ctx, 'BREACH.EXE', 64, 250, 148);
  text(ctx, '// a deckbuilding intrusion //', 70, 302, 26, COLOR.cyan, 8);
  const lines = ['> 1v1 cyberpunk deckbuilder', '> solo vs AI, LAN, or online', '> free, right in your browser'];
  lines.forEach((l, i) => text(ctx, l, 70, 382 + i * 40, 24, COLOR.green, 4));
  text(ctx, 'breach.codybarr.dev█', 70, 566, 22, COLOR.mid, 0);
  // JPEG: a static file nobody decodes, and a fraction of the PNG's size.
  return c.toDataURL('image/jpeg', JPEG_Q);
}

/** Header shared by the share images: small logo and label, top left. */
function shareHeader(ctx: CanvasRenderingContext2D) {
  logo(ctx, 'BREACH.EXE', 46, 66, 50);
  text(ctx, '// SHARED CARD POOL', 49, 96, 16, COLOR.cyan, 6);
}

/** Any custom pool's preview: its title and card names come from the meta tags. */
function share(): string {
  const [c, ctx] = canvas(OG_W, OG_H);
  backdrop(ctx, OG_W / 2);
  shareHeader(ctx);
  const cw = 150, ch = cw * (OG_CARD_H / OG_CARD_W);
  for (let i = 0; i < 10; i++) {
    const k = i - 4.5;
    ctx.save();
    ctx.translate(600 + k * 70, 400 + k * k * 4);
    ctx.rotate(k * 0.07);
    card(ctx, null, -cw / 2, -ch / 2, cw, ch, 16);
    ctx.restore();
  }
  title(ctx, 'SOMEONE SHARED A CARD POOL', 600, 190, 76, 'center');
  text(ctx, 'ten programs, hand-picked · tap to preview and save', 600 - 290, 246, 22, COLOR.cyan, 6);
  return c.toDataURL('image/jpeg', JPEG_Q);
}

/** A preset's preview: its name and all ten cards. */
function preset(id: string): string {
  const p = PRESET_POOLS.find((x) => x.id === id)!;
  const [c, ctx] = canvas(OG_W, OG_H);
  backdrop(ctx, OG_W / 2);
  shareHeader(ctx);
  title(ctx, p.name, 1152, 64, 72, 'right');
  poolKingdom(p.cards)!.forEach((cardId, i) => {
    const o = cardOrigin(i);
    card(ctx, cardId, o.x, o.y, OG_CARD_W, OG_CARD_H, 12);
  });
  return c.toDataURL('image/jpeg', JPEG_Q);
}

async function ready() {
  await Promise.all([`32px ${TITLE_FONT}`, `16px ${FONT}`].map((f) => document.fonts.load(f)));
  await document.fonts.ready;
}

const api = { ready, main, share, preset, presets: PRESET_POOLS.map((p) => p.id) };
(window as unknown as { og: typeof api }).og = api;

// Visual check when opened directly.
void ready().then(() => {
  for (const src of [main(), share(), ...api.presets.map(preset)]) {
    const img = document.createElement('img');
    img.src = src;
    img.style.width = `${OG_W / 2}px`;
    img.style.margin = '6px';
    document.body.append(img);
  }
});
