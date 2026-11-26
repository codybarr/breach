/// <reference types="bun" />
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sharePageHtml, sharePageToken } from '../server/og';
import { KINGDOM_POOL } from '../src/engine/cards';
import { PRESET_POOLS, encodeShare } from '../src/engine/pools';
import { OG_ASSETS } from '../src/og/layout';

const ROOT = decodeURIComponent(new URL('..', import.meta.url).pathname);
const INDEX = readFileSync(join(ROOT, 'index.html'), 'utf8');
const ORIGIN = 'https://example.test';
const image = (html: string) => html.match(/property="og:image" content="([^"]+)"/)?.[1];

describe('link previews', () => {
  it('has the pre-rendered images (run `bun run og` after changing presets)', () => {
    for (const p of [OG_ASSETS.main, OG_ASSETS.share, ...PRESET_POOLS.map((x) => OG_ASSETS.preset(x.id))]) {
      expect(existsSync(join(ROOT, 'public', p)), p).toBe(true);
    }
  });

  it('points the site-wide tags at the main image', () => {
    expect(image(INDEX)).toMatch(new RegExp(`/${OG_ASSETS.main}$`));
  });

  it('gives a preset link its own image', () => {
    const p = PRESET_POOLS[0];
    const html = sharePageHtml(INDEX, encodeShare(p), ORIGIN);
    expect(image(html)).toBe(`${ORIGIN}/${OG_ASSETS.preset(p.id)}`);
    expect(html).toContain('<title>FIRST BOOT · BREACH.EXE card pool</title>');
    expect(html).toContain('Script Kiddie');
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
  });

  it('gives custom pools (and renamed presets) the generic image', () => {
    const custom = encodeShare({ name: 'mine', cards: KINGDOM_POOL.slice(0, 10) });
    expect(image(sharePageHtml(INDEX, custom, ORIGIN))).toBe(`${ORIGIN}/${OG_ASSETS.share}`);
    const renamed = encodeShare({ ...PRESET_POOLS[1], name: 'NOT GREY' });
    expect(image(sharePageHtml(INDEX, renamed, ORIGIN))).toBe(`${ORIGIN}/${OG_ASSETS.share}`);
  });

  it('leaves bad links with the default tags', () => {
    expect(sharePageHtml(INDEX, 'nope', ORIGIN)).toBe(INDEX);
  });

  it('parses share routes', () => {
    expect(sharePageToken('/share/2AAAB')).toBe('2AAAB');
    expect(sharePageToken('/share/2AAAB/')).toBe('2AAAB');
    expect(sharePageToken('/sharex/1')).toBeNull();
  });
});
