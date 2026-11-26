import { CARDS, KINGDOM_POOL } from './cards';

/** A custom pool names exactly this many programs: the whole kingdom for the match. */
export const POOL_SIZE = 10;
export const POOL_NAME_MAX = 14;

const PROGRAMS = new Set(KINGDOM_POOL);

/**
 * The kingdom a custom pool plays as: its programs sorted the way the supply
 * shows them. null unless it names exactly POOL_SIZE distinct known programs.
 * Shared by the client and the relay, which won't trust a host's list as-is.
 */
export function poolKingdom(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const ids = [...new Set(raw.map(String))];
  if (ids.length !== POOL_SIZE || raw.length !== POOL_SIZE || !ids.every((id) => PROGRAMS.has(id))) return null;
  return ids.sort((a, b) => CARDS[a].cost - CARDS[b].cost || a.localeCompare(b));
}

export function cleanPoolName(raw: unknown): string {
  const s = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, POOL_NAME_MAX);
  return s || 'POOL';
}

export interface SharedPool {
  name: string;
  cards: string[];
}

const SHARE_VERSION = '1';

/**
 * A pool as a URL-safe token for /share/{token}: a version digit, then
 * base64url of "NAME:id.id.id...". Card ids rather than indexes, so links
 * keep working as cards are added or reordered.
 */
export function encodeShare(p: SharedPool): string {
  const b64 = btoa(`${cleanPoolName(p.name)}:${p.cards.join('.')}`);
  return SHARE_VERSION + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The pool a share token names, or null if it's malformed or not a playable pool. */
export function decodeShare(token: string): SharedPool | null {
  if (!token.startsWith(SHARE_VERSION) || token.length > 400) return null;
  let raw: string;
  try {
    raw = atob(token.slice(1).replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return null;
  }
  const at = raw.indexOf(':');
  if (at < 0) return null;
  const cards = poolKingdom(raw.slice(at + 1).split('.'));
  return cards ? { name: cleanPoolName(raw.slice(0, at)), cards } : null;
}

export interface PresetPool extends SharedPool {
  id: string;
  blurb: string;
}

/** Built-in, read-only pools shown after ALL. Copy one to tweak it. */
export const PRESET_POOLS: PresetPool[] = [
  {
    id: 'preset:firstboot',
    name: 'FIRST BOOT',
    blurb: 'plain cards, few choices. learn the loop.',
    cards: ['scriptkiddie', 'firewall', 'compiler', 'fork', 'patch', 'phishing', 'backdoor', 'ddos', 'l2cache', 'serverrack'],
  },
  {
    id: 'preset:greyzone',
    name: 'GREY ZONE',
    blurb: 'a bit of everything: engine, armor, pressure.',
    cards: ['gitstash', 'intern', 'bruteforce', 'cronjob', 'vpn', 'defrag', 'encryption', 'packetsniffer', 'ransomware', 'orchestrator'],
  },
  {
    id: 'preset:chainreaction',
    name: 'CHAIN REACTION',
    blurb: 'recursion, swarms and daemons that bite back.',
    cards: ['loadbalancer', 'backup', 'worm', 'botnet', 'bufferoverflow', 'container', 'honeypot', 'recursion', 'cloudcompute', 'sandbox'],
  },
];
