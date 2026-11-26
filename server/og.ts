/**
 * Link previews for share pages, shared by the Bun LAN server and the
 * Cloudflare Worker. Crawlers (iMessage, X, Discord...) don't run the game's
 * JavaScript, so /share/{token} gets index.html with its meta tags rewritten
 * for that pool. Images are static files drawn ahead of time by `bun run og`:
 * presets get their own, every other pool a generic one. Nothing is rendered
 * per request, so this stays well inside the Workers free plan's CPU limit.
 */
import { CARDS } from '../src/engine/cards';
import { PRESET_POOLS, decodeShare, encodeShare, type SharedPool } from '../src/engine/pools';
import { OG_ASSETS, OG_H, OG_W } from '../src/og/layout';

/** Tokens that get a preset's own image: the preset exactly as shipped, name included. */
const PRESET_IMAGES = new Map(PRESET_POOLS.map((p) => [encodeShare(p), OG_ASSETS.preset(p.id)]));

// ───────────────────────── meta tags ─────────────────────────

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function shareMeta(pool: SharedPool, token: string, origin: string): { title: string; description: string; image: string; url: string } {
  const names = pool.cards.map((id) => CARDS[id].name);
  return {
    title: `${pool.name} · BREACH.EXE card pool`,
    description: `${names.join(', ')}. Tap to preview this pool and save it.`,
    image: `${origin}/${PRESET_IMAGES.get(encodeShare(pool)) ?? OG_ASSETS.share}`,
    url: `${origin}/share/${token}`,
  };
}

/**
 * index.html with its default preview tags (between the og:start / og:end
 * markers) swapped for this pool's. Unknown tokens keep the defaults.
 */
export function sharePageHtml(indexHtml: string, token: string, origin: string): string {
  const pool = decodeShare(token);
  if (!pool) return indexHtml;
  const m = shareMeta(pool, token, origin);
  const tags = [
    `<meta name="description" content="${esc(m.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="BREACH.EXE" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    `<meta property="og:image" content="${esc(m.image)}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${OG_W}" />`,
    `<meta property="og:image:height" content="${OG_H}" />`,
    `<meta property="og:image:alt" content="${esc(`BREACH.EXE shared card pool: ${pool.name}`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ');
  return indexHtml
    .replace(/<!-- og:start -->[\s\S]*?<!-- og:end -->/, `<!-- og:start -->\n    ${tags}\n    <!-- og:end -->`)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`);
}

/** `/share/{token}` → token, else null. */
export function sharePageToken(pathname: string): string | null {
  const m = pathname.match(/^\/share\/([^/]+)\/?$/);
  return m ? m[1] : null;
}
