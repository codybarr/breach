import { KINGDOM_POOL } from './engine/cards';
import { PRESET_POOLS, cleanPoolName, poolKingdom, type SharedPool } from './engine/pools';

const POOLS_KEY = 'breach.pools';
const ACTIVE_KEY = 'breach.pool';

/** A card pool. Player-made ones are only playable once they name exactly POOL_SIZE programs. */
export interface Pool {
  id: string;
  name: string;
  cards: string[];
  /** Built-in and read-only. */
  preset?: boolean;
  blurb?: string;
}

export const PRESETS: Pool[] = PRESET_POOLS.map((p) => ({ ...p, cards: [...p.cards], preset: true }));

/** What a match is dealt from: a custom pool's kingdom, or null for the built-in ALL (10 random). */
export interface PoolChoice {
  name: string;
  kingdom: string[] | null;
}

export const ALL_POOL_NAME = 'ALL';
export const ALL_CHOICE: PoolChoice = { name: ALL_POOL_NAME, kingdom: null };

const PROGRAMS = new Set(KINGDOM_POOL);

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
}

export const pools = {
  /** Saved custom pools, oldest first. Cards that no longer exist are dropped. */
  list(): Pool[] {
    const raw = read<unknown>(POOLS_KEY, []);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p): p is Pool => !!p && typeof p.id === 'string' && Array.isArray(p.cards))
      .map((p) => ({ id: p.id, name: cleanPoolName(p.name), cards: [...new Set(p.cards.map(String))].filter((c) => PROGRAMS.has(c)) }));
  },

  save(list: Pool[]) {
    write(POOLS_KEY, list);
  },

  create(list: Pool[], name: string): Pool {
    const p: Pool = { id: `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, name: cleanPoolName(name), cards: [] };
    list.push(p);
    this.save(list);
    return p;
  },

  /** Save a shared pool, or reuse the saved one with the same cards. Selects it either way. */
  importShared(shared: SharedPool): { pool: Pool; existed: boolean } {
    let pool = this.findShared(shared);
    const existed = !!pool;
    if (!pool) {
      const list = this.list();
      pool = this.create(list, shared.name);
      pool.cards = [...shared.cards];
      this.save(list);
    }
    this.activeId = pool.id;
    return { pool, existed };
  },

  /** The saved pool already holding exactly these cards, if any. */
  findShared(shared: SharedPool): Pool | undefined {
    return [...PRESETS, ...this.list()].find((p) => poolKingdom(p.cards)?.join() === shared.cards.join());
  },

  /** Id of the selected pool, or null for ALL. */
  get activeId(): string | null {
    const id = read<unknown>(ACTIVE_KEY, null);
    return typeof id === 'string' ? id : null;
  },
  set activeId(id: string | null) {
    write(ACTIVE_KEY, id);
  },

  /** The selected pool, falling back to ALL if it was deleted or is incomplete. */
  active(): PoolChoice {
    const id = this.activeId;
    const p = id ? [...PRESETS, ...this.list()].find((x) => x.id === id) : undefined;
    const kingdom = p ? poolKingdom(p.cards) : null;
    return p && kingdom ? { name: p.name, kingdom } : ALL_CHOICE;
  },

  /** Step the selection through the playable pools. */
  cycle(dir: number): PoolChoice {
    const ids: (string | null)[] = [null, ...[...PRESETS, ...this.list()].filter((p) => poolKingdom(p.cards)).map((p) => p.id)];
    const cur = Math.max(0, ids.indexOf(this.active().kingdom ? this.activeId : null));
    this.activeId = ids[(cur + dir + ids.length) % ids.length];
    return this.active();
  },
};
