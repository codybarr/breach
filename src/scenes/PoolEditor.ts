import * as THREE from 'three';
import { sfx } from '../audio/sfx';
import { INDEX_CARDS } from '../engine/cards';
import { POOL_NAME_MAX, POOL_SIZE, cleanPoolName, decodeShare, encodeShare, poolKingdom, shareTokenFrom, type SharedPool } from '../engine/pools';
import { compact, promptText, touch } from '../mobile';
import { CardView } from '../render/cardView';
import type { CardInspector, InspectAction } from '../render/inspector';
import type { Stage } from '../render/stage';
import { Button, COLOR, Label, TITLE_FONT } from '../render/ui';
import { ALL_POOL_NAME, PRESETS, pools, type Pool } from '../pools';

const PROGRAMS = INDEX_CARDS.filter((d) => d.kind === 'program');

const L = compact
  ? {
    perPage: 14, cols: 7, s: 1.1, hoverS: 1.1,
    x: (col: number) => 155 + col * 215, y: (row: number) => 590 - row * 245,
    pick: { y: 775, h: 80, arrowW: 140, nameW: 760, gap: 470, size: 40 },
    status: { y: 200, w: 1500, h: 32, size: 22 },
    bar: { y: 125, w: 166, h: 90, font: 22, x: (i: number) => 100 + i * 175 },
  }
  : {
    perPage: 21, cols: 7, s: 0.82, hoverS: 1.5,
    x: (col: number) => 800 + (col - 3) * 150, y: (row: number) => 640 - row * 180,
    pick: { y: 790, h: 46, arrowW: 60, nameW: 420, gap: 260, size: 30 },
    status: { y: 150, w: 1300, h: 24, size: 15 },
    bar: { y: 70, w: 150, h: 46, font: undefined, x: (i: number) => 152 + i * 162 },
  };
const PAGES = Math.ceil(PROGRAMS.length / L.perPage);
const NOT_IN_POOL = 0.32;

/** The page a share link opens: same origin, so it works on LAN hosts and the hosted site alike. */
export function shareUrl(p: Pool): string | null {
  const cards = poolKingdom(p.cards);
  return cards ? `${location.origin}/share/${encodeShare({ name: p.name, cards })}` : null;
}

/**
 * Build and pick card pools. Paging through pools also selects them:
 * whichever playable pool (or ALL) is on screen is the one matches use.
 * Order: ALL, the read-only presets, then the player's own.
 */
export class PoolEditor {
  root = new THREE.Group();
  private list: Pool[] = [];
  /** Index into entries(): 0 = ALL. */
  private at = 0;
  private page = 0;
  private cards: CardView[] = [];
  private name: Label;
  private status: Label;
  private arrows: Button[] = [];
  private bar: Button[] = [];
  private copyBtn: Button;
  private renameBtn: Button;
  private deleteBtn: Button;
  private shareBtn: Button;
  private armedDelete = 0;
  private flashMsg = '';
  private flashColor: string = COLOR.red;
  private flashLife = 0;

  /** `onImport` previews a pasted pool (the share screen), then comes back here. */
  constructor(private stage: Stage, private inspector: CardInspector, private onBack: () => void, private onImport: (p: SharedPool) => void) {
    if (!compact) {
      const head = new Label(800, 50, 'CARD POOLS', { size: 46, font: TITLE_FONT, align: 'center', color: COLOR.green, glow: 14 });
      head.at(800, 858, 10);
      this.root.add(head.mesh);
    }
    const P = L.pick;
    this.name = new Label(P.nameW, P.h, '', { size: P.size, font: TITLE_FONT, align: 'center', color: COLOR.green, glow: 10 });
    this.name.at(800, P.y, 10);
    this.root.add(this.name.mesh);
    for (const dir of [-1, 1]) {
      const b = new Button(P.arrowW, P.h, { label: dir < 0 ? '<' : '>', color: COLOR.cyan, fontSize: compact ? 40 : undefined });
      b.onClick = () => this.stepPool(dir);
      b.at(800 + dir * P.gap, P.y, 20);
      this.arrows.push(b);
      this.root.add(b.mesh);
    }

    this.status = new Label(L.status.w, L.status.h, '', { size: L.status.size, align: 'center', color: COLOR.mid, glow: 0 });
    this.status.at(800, L.status.y, 10);
    this.root.add(this.status.mesh);

    const mk = (label: string, fn: () => void) => {
      const b = new Button(L.bar.w, L.bar.h, { label, color: COLOR.cyan, fontSize: L.bar.font });
      b.onClick = fn;
      b.at(L.bar.x(this.bar.length), L.bar.y, 20);
      this.bar.push(b);
      this.root.add(b.mesh);
      return b;
    };
    mk('< PAGE', () => this.stepPage(-1));
    mk('PAGE >', () => this.stepPage(1));
    mk('NEW', () => this.newPool());
    this.copyBtn = mk('COPY', () => this.copy());
    mk('IMPORT', () => this.import());
    this.renameBtn = mk('RENAME', () => this.rename());
    this.deleteBtn = mk('DELETE', () => this.remove());
    this.shareBtn = mk('SHARE', () => void this.share());
    mk('BACK', () => this.onBack());

    for (let i = 0; i < L.perPage; i++) {
      const v = new CardView('megabyte');
      v.face.userData.onClick = () => this.toggle(i);
      v.face.userData.onHover = (on: boolean) => {
        if (touch) return;
        const p = this.slotPos(i);
        v.place(p.x, p.y + (on ? 20 : 0), on ? 50 : 10, on ? L.hoverS : L.s);
        if (on) sfx.hover();
      };
      this.cards.push(v);
      this.root.add(v.group);
    }
  }

  private entries(): (Pool | null)[] {
    return [null, ...PRESETS, ...this.list];
  }

  private get pool(): Pool | null {
    return this.entries()[this.at] ?? null;
  }

  private get editable(): Pool | null {
    const p = this.pool;
    return p && !p.preset ? p : null;
  }

  /** Refresh from storage and draw; call each time the screen opens. */
  show() {
    this.list = pools.list();
    const id = pools.activeId;
    this.at = Math.max(0, this.entries().findIndex((p) => p?.id === id));
    this.armedDelete = 0;
    this.flashLife = 0;
    this.layout();
  }

  private slotPos(i: number) {
    return { x: L.x(i % L.cols), y: L.y(Math.floor(i / L.cols)) };
  }

  private stepPool(dir: number) {
    const n = this.entries().length;
    this.at = (this.at + dir + n) % n;
    this.armedDelete = 0;
    this.flashLife = 0;
    this.select();
    sfx.click();
    this.layout();
  }

  private stepPage(dir: number) {
    this.page = (this.page + dir + PAGES) % PAGES;
    this.layout();
  }

  /** The pool on screen becomes the active one, if it can be played. */
  private select() {
    const p = this.pool;
    if (!p) pools.activeId = null;
    else if (poolKingdom(p.cards)) pools.activeId = p.id;
  }

  private save() {
    pools.save(this.list);
    this.select();
  }

  private toggle(slot: number) {
    const d = PROGRAMS[this.page * L.perPage + slot];
    if (!d || !this.pool) return;
    const p = this.editable;
    if (!p) {
      this.flash('presets are read-only — COPY it to make your own');
      return;
    }
    const i = p.cards.indexOf(d.id);
    if (i >= 0) p.cards.splice(i, 1);
    else if (p.cards.length >= POOL_SIZE) {
      this.flash('pool is full — remove a program first');
      sfx.block();
      return;
    } else p.cards.push(d.id);
    sfx.click();
    this.save();
    this.layout();
  }

  private add(name: string, cards: string[]) {
    const p = pools.create(this.list, name);
    p.cards = [...cards];
    this.at = this.entries().indexOf(p);
    this.save();
    sfx.click();
    this.layout();
    this.rename();
  }

  private newPool() {
    this.add(`POOL ${this.list.length + 1}`, []);
  }

  private copy() {
    const p = this.pool;
    if (p) this.add(`${p.name.slice(0, POOL_NAME_MAX - 2)} 2`, p.cards);
  }

  /** Paste a share link: the way in for the iOS home-screen app, which can't open links itself. */
  private import() {
    promptText({
      title: 'PASTE A SHARE LINK',
      value: '',
      maxLength: 400,
      clean: (s) => s,
      onDone: (text) => {
        if (!text.trim()) return;
        const shared = decodeShare(shareTokenFrom(text));
        if (shared) this.onImport(shared);
        else this.flash("that isn't a card pool link");
      },
    });
  }

  private rename() {
    const p = this.editable;
    if (!p) return;
    promptText({
      title: 'POOL NAME',
      value: p.name,
      maxLength: POOL_NAME_MAX,
      clean: (s) => s.toUpperCase().replace(/[^A-Z0-9 _-]/g, ''),
      onDone: (v) => {
        if (v.trim()) p.name = cleanPoolName(v);
        this.save();
        this.layout();
      },
    });
  }

  /** First press arms, second press within a moment deletes. */
  private remove() {
    const p = this.editable;
    if (!p) return;
    if (this.armedDelete <= 0) {
      this.armedDelete = 2.5;
      this.layout();
      return;
    }
    this.armedDelete = 0;
    this.list.splice(this.list.indexOf(p), 1);
    pools.save(this.list);
    if (pools.activeId === p.id) pools.activeId = null;
    this.at = Math.min(this.at, this.entries().length - 1);
    this.select();
    this.stage.pulseGlitch(0.3);
    this.layout();
  }

  private async share() {
    const p = this.pool;
    const url = p && shareUrl(p);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      sfx.coin();
      this.flash(`link copied — ${url.replace(/^https?:\/\//, '').slice(0, 48)}…`, COLOR.green);
    } catch {
      // No clipboard (insecure origin like a LAN IP, or permission denied): show it to copy by hand.
      promptText({ title: 'SHARE LINK', value: url, maxLength: url.length, clean: (s) => s, onDone: () => {} });
    }
  }

  private flash(msg: string, color: string = COLOR.red) {
    this.flashMsg = msg;
    this.flashColor = color;
    this.flashLife = 2.5;
    this.layout();
  }

  private layout() {
    const p = this.pool;
    const picked = new Set(p?.cards ?? []);
    const ready = p ? !!poolKingdom(p.cards) : true;
    const mine = !!p && !p.preset;

    this.name.set(p ? p.name : ALL_POOL_NAME, { color: ready ? COLOR.green : COLOR.amber });
    this.copyBtn.set({ enabled: !!p });
    this.renameBtn.set({ enabled: mine });
    this.deleteBtn.set({ enabled: mine, label: this.armedDelete > 0 ? 'CONFIRM?' : 'DELETE', color: this.armedDelete > 0 ? COLOR.red : COLOR.cyan });
    this.shareBtn.set({ enabled: !!p && ready, color: COLOR.green });

    const start = this.page * L.perPage;
    this.cards.forEach((v, i) => {
      const d = PROGRAMS[start + i];
      v.group.visible = !!d;
      if (!d) return;
      v.setDef(d.id);
      v.setFaceUp(true);
      v.face.userData.preview = d.id;
      const inPool = !p || picked.has(d.id);
      v.target.opacity = inPool ? 1 : NOT_IN_POOL;
      v.glowColor = p && inPool ? COLOR.green : null;
      const pos = this.slotPos(i);
      v.place(pos.x, pos.y, 10, L.s);
    });

    const where = `${this.at + 1}/${this.entries().length} · page ${this.page + 1}/${PAGES}`;
    let msg: string;
    let color: string = COLOR.green;
    if (this.flashLife > 0) {
      msg = this.flashMsg;
      color = this.flashColor;
    } else if (!p) {
      msg = `ALL: each match deals ${POOL_SIZE} random programs · in play · ${where}`;
    } else if (p.preset) {
      msg = `preset: ${p.blurb} · in play · ${where}`;
    } else if (ready) {
      msg = `${POOL_SIZE}/${POOL_SIZE} programs · in play · ${where}`;
    } else {
      msg = `pick ${POOL_SIZE} programs (${picked.size}/${POOL_SIZE}) · ${touch ? 'tap a card twice' : 'click a card'} to add or remove · ${where}`;
      color = COLOR.amber;
    }
    this.status.set(msg, { color });
  }

  /** What the touch inspector's button does for the card it's showing. */
  private inspectAction(): InspectAction | null {
    const p = this.editable;
    const id: string | undefined = this.stage.inspectedObject?.userData.preview;
    if (!p || !id) return null;
    const slot = PROGRAMS.slice(this.page * L.perPage).findIndex((d) => d.id === id);
    if (slot < 0 || slot >= L.perPage) return null;
    const has = p.cards.includes(id);
    return { label: has ? 'REMOVE' : 'ADD TO POOL', enabled: has || p.cards.length < POOL_SIZE, run: () => this.toggle(slot) };
  }

  hitTargets(): THREE.Object3D[] {
    const faces = this.cards.filter((c) => c.group.visible).map((c) => c.face);
    if (this.inspector.open) return [...this.inspector.hitTargets(), ...faces];
    return [...this.arrows, ...this.bar].map((b) => b.mesh).concat(faces);
  }

  onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' || e.key === 'Backspace') this.onBack();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') this.stepPage(e.key === 'ArrowRight' ? 1 : -1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') this.stepPool(e.key === 'ArrowDown' ? 1 : -1);
  }

  update(dt: number, t: number) {
    if (this.armedDelete > 0 && (this.armedDelete -= dt) <= 0) this.layout();
    if (this.flashLife > 0 && (this.flashLife -= dt) <= 0) this.layout();
    for (const c of this.cards) c.update(dt, t);
    this.inspector.update(dt, t, this.inspectAction());
  }
}
