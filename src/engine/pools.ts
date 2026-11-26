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

/**
 * Permanent share code for each program: its index here. APPEND ONLY.
 * New programs go on the end; a removed program's slot stays as-is so its
 * code is never reused (a link naming it just stops decoding). Never
 * reorder: that would silently change what existing links mean.
 */
export const SHARE_CODES: readonly string[] = [
  'fork', 'overclock', 'scriptkiddie', 'firewall', 'garbagecollector', 'defrag', 'packetsniffer', 'trojan',
  'ddos', 'botnet', 'serverrack', 'l2cache', 'cryptominer', 'backdoor', 'patch', 'antivirus',
  'phishing', 'rootkit', 'zeroday', 'honeypot', 'compiler', 'recursion', 'encryption', 'helloworld',
  'loadbalancer', 'gitstash', 'intern', 'rubberduck', 'bugbounty', 'cronjob', 'backup', 'raidarray',
  'exitscam', 'container', 'cloudcompute', 'sudo', 'orchestrator', 'bruteforce', 'worm', 'sqlinjection',
  'keylogger', 'bufferoverflow', 'logicbomb', 'socialengineering', 'ransomware', 'mitm', 'twofactor', 'captcha',
  'vpn', 'watchdog', 'airgap', 'tripwire', 'sandbox',
];

const SHARE_VERSION = '2';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Each card is 2 base64url chars (12 bits), so up to 4096 codes. */
const CODE_LEN = 2;
const CARDS_LEN = POOL_SIZE * CODE_LEN;
const CODE_OF = new Map(SHARE_CODES.map((id, i) => [id, i]));

/**
 * A pool as a short URL-safe token for /share/{token}:
 * version digit + 10 sorted 2-char card codes + the name, spaces as '~'.
 * e.g. "2AAABACAD...MY~POOL" — about 35 chars at most.
 */
export function encodeShare(p: SharedPool): string {
  const codes = p.cards.map((id) => {
    const c = CODE_OF.get(id);
    if (c === undefined) throw new Error(`no share code for ${id}`);
    return c;
  }).sort((a, b) => a - b);
  const cards = codes.map((c) => B64[c >> 6] + B64[c & 63]).join('');
  return SHARE_VERSION + cards + cleanPoolName(p.name).replace(/ /g, '~');
}

/** The pool a share token names, or null if it's malformed or not a playable pool. */
export function decodeShare(token: string): SharedPool | null {
  if (token[0] !== SHARE_VERSION || token.length < 1 + CARDS_LEN || token.length > 1 + CARDS_LEN + POOL_NAME_MAX * 3) return null;
  const ids: string[] = [];
  for (let i = 1; i < 1 + CARDS_LEN; i += CODE_LEN) {
    const hi = B64.indexOf(token[i]), lo = B64.indexOf(token[i + 1]);
    if (hi < 0 || lo < 0) return null;
    const id = SHARE_CODES[(hi << 6) | lo];
    if (!id) return null;
    ids.push(id);
  }
  const cards = poolKingdom(ids);
  let name: string;
  try {
    name = decodeURIComponent(token.slice(1 + CARDS_LEN)).replace(/~/g, ' ');
  } catch {
    return null;
  }
  return cards ? { name: cleanPoolName(name), cards } : null;
}

/** Pull a share token out of whatever was pasted: a full link, a bare path, or the token itself. */
export function shareTokenFrom(text: string): string {
  const t = text.trim();
  const m = t.match(/\/share\/([^/?#\s]+)/);
  return m ? m[1] : t;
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
