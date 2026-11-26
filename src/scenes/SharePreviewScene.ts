import * as THREE from 'three';
import { sfx } from '../audio/sfx';
import type { SharedPool } from '../engine/pools';
import { compact, installed, ios, promptText, touch } from '../mobile';
import { CardView } from '../render/cardView';
import { CardInspector } from '../render/inspector';
import { VH, type SceneLike, type Stage } from '../render/stage';
import { Button, COLOR, Label, TITLE_FONT } from '../render/ui';
import { pools } from '../pools';

const L = compact
  ? {
    fitHeight: 760, s: 1.12, hoverS: 1.12,
    x: (col: number) => 800 + (col - 2) * 225, y: (row: number) => 575 - row * 248,
    name: { y: 790, size: 60 }, sub: { y: 735, size: 22 },
    btn: { y: 138, w: 520, h: 92, font: 32, gap: 300 },
  }
  : {
    fitHeight: VH, s: 1, hoverS: 1.6,
    x: (col: number) => 800 + (col - 2) * 175, y: (row: number) => 565 - row * 230,
    name: { y: 760, size: 64 }, sub: { y: 700, size: 16 },
    btn: { y: 120, w: 340, h: 56, font: undefined, gap: 200 },
  };

/** What /share/{token} opens: a look at someone's pool, with the option to keep it. */
export class SharePreviewScene implements SceneLike {
  root = new THREE.Group();
  fitHeight = L.fitHeight;
  private cards: CardView[] = [];
  private buttons: Button[] = [];
  private inspector: CardInspector;
  private focus = 0;

  /**
   * `shared` is null when the link didn't decode. `onDone(saved)` leaves the preview.
   * `link` is the share URL when this was opened from one (not pasted into IMPORT).
   */
  constructor(private stage: Stage, private shared: SharedPool | null, private onDone: (saved: boolean) => void, private link?: string) {
    stage.bg.setIntensity(0.8);
    this.inspector = new CardInspector(stage);

    if (!compact) {
      const head = new Label(900, 50, '// INCOMING CARD POOL //', { size: 22, align: 'center', color: COLOR.cyan, glow: 8 });
      head.at(800, 840, 10);
      this.root.add(head.mesh);
    }
    const name = new Label(1000, L.name.size * 1.2, shared ? shared.name : 'CORRUPT LINK', {
      size: L.name.size, font: TITLE_FONT, align: 'center', color: shared ? COLOR.green : COLOR.red, glow: 18,
    });
    name.at(800, L.name.y, 10);
    const existing = shared && pools.findShared(shared);
    // iOS opens links in Safari, whose storage the home-screen app can't see: point them at IMPORT.
    const appHint = !!shared && !!link && ios && !installed;
    const subText = !shared
      ? 'this share link is damaged or out of date'
      : appHint ? 'using the home-screen app? COPY LINK, then open BREACH: CARD POOLS > IMPORT'
      : existing ? `you already have these 10 programs as ${existing.name}` : 'someone shared 10 programs with you';
    const sub = new Label(1200, L.sub.size * 1.6, subText, { size: L.sub.size, align: 'center', color: COLOR.mid, glow: 0 });
    sub.at(800, L.sub.y, 10);
    this.root.add(name.mesh, sub.mesh);

    (shared?.cards ?? []).forEach((id, i) => {
      const v = new CardView(id);
      const pos = { x: L.x(i % 5), y: L.y(Math.floor(i / 5)) };
      v.setFaceUp(true);
      v.face.userData.preview = id;
      v.face.userData.onHover = (on: boolean) => {
        if (touch) return;
        v.place(pos.x, pos.y + (on ? 20 : 0), on ? 50 : 10, on ? L.hoverS : L.s);
        if (on) sfx.hover();
      };
      v.place(pos.x, pos.y, 10, L.s);
      v.snap();
      this.cards.push(v);
      this.root.add(v.group);
    });

    const mk = (label: string, color: string, x: number, fn: () => void, w = L.btn.w) => {
      const b = new Button(w, L.btn.h, { label, color, fontSize: L.btn.font });
      b.onClick = fn;
      b.at(x, L.btn.y, 20);
      this.buttons.push(b);
      this.root.add(b.mesh);
    };
    if (shared && appHint) {
      const step = L.btn.gap * 1.6, w = Math.min(L.btn.w, step - 30);
      mk(existing ? 'USE IT' : 'SAVE HERE', COLOR.green, 800 - step, () => this.save(), w);
      mk('COPY LINK', COLOR.amber, 800, () => void this.copyLink(), w);
      mk('NO THANKS', COLOR.cyan, 800 + step, () => this.onDone(false), w);
    } else if (shared) {
      mk(existing ? 'USE IT' : 'SAVE TO MY POOLS', COLOR.green, 800 - L.btn.gap, () => this.save());
      mk('NO THANKS', COLOR.cyan, 800 + L.btn.gap, () => this.onDone(false));
    } else {
      mk('MAIN MENU', COLOR.cyan, 800, () => this.onDone(false));
    }
    this.root.add(this.inspector.root);
    this.setFocus(0);
  }

  private save() {
    if (!this.shared) return;
    pools.importShared(this.shared);
    sfx.boot();
    this.stage.pulseGlitch(0.6);
    this.onDone(true);
  }

  private async copyLink() {
    if (!this.link) return;
    try {
      await navigator.clipboard.writeText(this.link);
      sfx.coin();
      this.buttons[1].set({ label: 'COPIED', color: COLOR.green });
    } catch {
      promptText({ title: 'SHARE LINK', value: this.link, maxLength: this.link.length, clean: (s) => s, onDone: () => {} });
    }
  }

  private setFocus(i: number) {
    this.focus = (i + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((b) => b.set({ label: b.opts.label.replace(/^> /, '') }));
    if (!touch) {
      const b = this.buttons[this.focus];
      b.set({ label: `> ${b.opts.label}` });
    }
  }

  hitTargets(): THREE.Object3D[] {
    const faces = this.cards.map((c) => c.face);
    return this.inspector.open ? [...this.inspector.hitTargets(), ...faces] : [...this.buttons.map((b) => b.mesh), ...faces];
  }

  onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      this.setFocus(this.focus + (e.key === 'ArrowLeft' ? -1 : 1));
      sfx.hover();
    } else if (e.key === 'Enter' || e.key === ' ') {
      sfx.click();
      this.buttons[this.focus].onClick();
    } else if (e.key === 'Escape') this.onDone(false);
  }

  update(dt: number, t: number) {
    for (const c of this.cards) c.update(dt, t);
    this.inspector.update(dt, t, null);
  }
}
