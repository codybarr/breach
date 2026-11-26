/**
 * Regenerates the Open Graph art in public/og/ by rendering og.html in
 * headless Chromium with the game's own card renderer.
 *   bun run og
 * Re-run after changing a preset or the card art; the output is committed
 * so builds and the servers never need a browser.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { OG_ASSETS } from '../src/og/layout';

const ROOT = join(import.meta.dir, '..');
const OUT = join(ROOT, 'public');

const server = await createServer({ root: ROOT, server: { port: 5188, strictPort: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls!.local[0];
const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`${url}og.html`);
  await page.waitForFunction(() => 'og' in window);
  await page.evaluate(() => (window as any).og.ready());

  const save = async (path: string, dataUrl: string) => {
    await writeFile(join(OUT, path), Buffer.from(dataUrl.split(',')[1], 'base64'));
  };

  await rm(join(OUT, 'og'), { recursive: true, force: true });
  await mkdir(join(OUT, 'og', 'presets'), { recursive: true });
  await save(OG_ASSETS.main, await page.evaluate(() => (window as any).og.main()));
  await save(OG_ASSETS.share, await page.evaluate(() => (window as any).og.share()));
  const presets: string[] = await page.evaluate(() => (window as any).og.presets);
  for (const id of presets) await save(OG_ASSETS.preset(id), await page.evaluate((id) => (window as any).og.preset(id), id));
  console.log(`wrote og art: main, share, ${presets.length} presets → public/og/`);
} finally {
  await browser.close();
  await server.close();
}
