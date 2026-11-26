/**
 * Open Graph art: drawn in a browser by src/dev/ogArt.ts (`bun run og`) and
 * committed under public/og/. The servers only pick which file a page's meta
 * tags point at (server/og.ts) — nothing is rendered per request, which keeps
 * the Cloudflare Worker inside the free plan's CPU limit.
 */

export const OG_W = 1200;
export const OG_H = 630;

/** Card size on a preset's share image. */
export const OG_CARD_W = 168;
export const OG_CARD_H = 235;

/** Top-left of card i (of 10) on a preset's share image: two rows of five. */
export function cardOrigin(i: number): { x: number; y: number } {
  const gap = 24;
  const left = (OG_W - (5 * OG_CARD_W + 4 * gap)) / 2;
  return { x: left + (i % 5) * (OG_CARD_W + gap), y: 122 + Math.floor(i / 5) * (OG_CARD_H + 14) };
}

/** "preset:chainreaction" → "chainreaction". */
export const presetSlug = (id: string) => id.replace(/^preset:/, '');

export const OG_ASSETS = {
  /** The site-wide preview. */
  main: 'og/og.jpg',
  /** Any shared pool that isn't a preset. */
  share: 'og/share.jpg',
  preset: (id: string) => `og/presets/${presetSlug(id)}.jpg`,
};
