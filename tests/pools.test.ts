import { describe, expect, it } from 'vitest';
import { Lobby, type Conn } from '../server/lobby';
import { CARDS, KINGDOM_POOL } from '../src/engine/cards';
import { Game } from '../src/engine/game';
import { POOL_SIZE, PRESET_POOLS, SHARE_CODES, cleanPoolName, decodeShare, encodeShare, poolKingdom, shareTokenFrom } from '../src/engine/pools';
import type { MatchStart, ServerMsg } from '../src/net/protocol';

const TEN = KINGDOM_POOL.slice(-POOL_SIZE);

class Tab implements Conn {
  inbox: ServerMsg[] = [];
  send(m: ServerMsg) { this.inbox.push(m); }
  last<T extends ServerMsg['t']>(t: T) {
    return [...this.inbox].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;
  }
}

describe('custom card pools', () => {
  it('accepts exactly 10 distinct programs, sorted like the supply', () => {
    const k = poolKingdom([...TEN].reverse())!;
    expect(k).toHaveLength(POOL_SIZE);
    expect(new Set(k)).toEqual(new Set(TEN));
    expect(poolKingdom(new Game({ kingdom: k }).kingdom)).toEqual(k);
  });

  it('rejects short, duplicated, or non-program pools', () => {
    expect(poolKingdom(TEN.slice(1))).toBeNull();
    expect(poolKingdom([...TEN.slice(1), TEN[1]])).toBeNull();
    expect(poolKingdom([...TEN.slice(1), 'megabyte'])).toBeNull();
    expect(poolKingdom('nope')).toBeNull();
  });

  it('cleans pool names', () => {
    expect(cleanPoolName('  my  <b>pool</b> ')).toBe('MY BPOOLB');
    expect(cleanPoolName('')).toBe('POOL');
  });

  it("a LAN match plays the host's pool on the relay and both clients", () => {
    const lobby = new Lobby();
    const host = new Tab(), guest = new Tab();
    for (const c of [host, guest]) { lobby.connect(c); lobby.message(c, { t: 'list' }); }
    lobby.message(host, { t: 'host', name: 'neo', pool: { name: 'combo', cards: TEN } });
    const room = guest.last('rooms')!.rooms[0];
    expect(room.pool).toBe('COMBO');
    lobby.message(guest, { t: 'join', room: room.id, name: 'trin' });
    const starts = [host.last('start')!, guest.last('start')!] as MatchStart[];
    for (const s of starts) {
      expect(new Set(s.kingdom)).toEqual(new Set(TEN));
      expect(new Game({ seed: s.seed, names: s.names, kingdom: s.kingdom }).kingdom).toEqual(s.kingdom);
    }
  });

  it('refuses to host with an invalid pool, and omits the pool for ALL', () => {
    const lobby = new Lobby();
    const host = new Tab(), guest = new Tab();
    for (const c of [host, guest]) { lobby.connect(c); lobby.message(c, { t: 'list' }); }
    lobby.message(host, { t: 'host', name: 'neo', pool: { name: 'bad', cards: TEN.slice(2) } });
    expect(host.last('error')?.msg).toBe('invalid card pool');
    expect(lobby.roomCount).toBe(0);

    lobby.message(host, { t: 'host', name: 'neo' });
    const room = guest.last('rooms')!.rooms[0];
    expect(room.pool).toBeUndefined();
    lobby.message(guest, { t: 'join', room: room.id, name: 'trin' });
    expect(guest.last('start')!.kingdom).toBeUndefined();
  });

  it('presets are valid, distinct pools', () => {
    expect(new Set(PRESET_POOLS.map((p) => p.id)).size).toBe(PRESET_POOLS.length);
    for (const p of PRESET_POOLS) {
      expect(poolKingdom(p.cards), p.name).not.toBeNull();
      expect(cleanPoolName(p.name)).toBe(p.name);
      expect(p.cards.filter((id) => CARDS[id].exploit).length, p.name).toBeGreaterThanOrEqual(2);
    }
  });

  it('share tokens round-trip and are URL-safe', () => {
    for (const p of [...PRESET_POOLS, { name: 'odd name_-1', cards: TEN }]) {
      const token = encodeShare(p);
      expect(token).toMatch(/^[A-Za-z0-9_~-]+$/);
      expect(token.length).toBeLessThanOrEqual(1 + 20 + 14);
      const back = decodeShare(token)!;
      expect(back.name).toBe(cleanPoolName(p.name));
      expect(back.cards).toEqual(poolKingdom(p.cards));
    }
  });

  it('rejects damaged or invalid share tokens', () => {
    const good = encodeShare({ name: 'X', cards: TEN });
    expect(decodeShare('')).toBeNull();
    expect(decodeShare('9' + good.slice(1))).toBeNull();
    expect(decodeShare(good.slice(0, -6))).toBeNull();
    expect(decodeShare('1!!!')).toBeNull();
    expect(decodeShare(encodeShare({ name: 'X', cards: TEN.slice(1) }))).toBeNull();
  });

  it('every program has a permanent share code', () => {
    // Append-only: these first 53 must never move. Add new cards after them.
    const frozen = 'fork overclock scriptkiddie firewall garbagecollector defrag packetsniffer trojan ddos botnet serverrack l2cache cryptominer backdoor patch antivirus phishing rootkit zeroday honeypot compiler recursion encryption helloworld loadbalancer gitstash intern rubberduck bugbounty cronjob backup raidarray exitscam container cloudcompute sudo orchestrator bruteforce worm sqlinjection keylogger bufferoverflow logicbomb socialengineering ransomware mitm twofactor captcha vpn watchdog airgap tripwire sandbox'.split(' ');
    expect(SHARE_CODES.slice(0, frozen.length)).toEqual(frozen);
    expect(new Set(SHARE_CODES).size).toBe(SHARE_CODES.length);
    for (const id of KINGDOM_POOL) expect(SHARE_CODES, `${id} needs a share code`).toContain(id);
  });

  it('finds the token in a pasted link, path, or bare token', () => {
    const t = encodeShare({ name: 'my pool', cards: TEN });
    for (const text of [`https://breach.codybarr.dev/share/${t}`, ` http://192.168.1.4:8080/share/${t}?x=1 `, `/share/${t}`, t]) {
      expect(shareTokenFrom(text)).toBe(t);
    }
    expect(decodeShare(shareTokenFrom(`look: https://x.dev/share/${t}`))!.name).toBe('MY POOL');
  });
});
