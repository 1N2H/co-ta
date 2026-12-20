import { cloneState, colOf, lastRowFor, other, rankOf, rowOf, step, tileName, wallBetween } from './board';
import { surroundLevel } from './rules';
import type { GameState, Move, Piece, PieceType, Side } from './types';

export interface ApplyOptions {
  /** Advisor morph target when the move allows it. */
  morph?: PieceType;
}

export interface ApplyEvents {
  killed: number[];
  stunned: number[];
  captured: number[];
  destroyed: number[];
}

const STUN_PLIES = 3; // stunned during the next ply and the one after it

function kill(s: GameState, p: Piece, ev: ApplyEvents) {
  if (p.zone !== 'board' || p.pos === null) return;
  s.board[p.pos] = null;
  p.pos = null;
  p.zone = 'dead';
  p.diedAs = p.side;
  ev.killed.push(p.id);
}

function move(s: GameState, p: Piece, to: number) {
  if (p.pos !== null) s.board[p.pos] = null;
  p.pos = to;
  p.zone = 'board';
  s.board[to] = p.id;
  if (p.type === 'T' && rowOf(to) === lastRowFor(p.side)) p.veteran = true;
}

/** Collateral around a kill tile: soldiers die, commanders/officers are stunned. */
function collateral(s: GameState, landing: number, tiles: (number | null)[], attacker: Piece, ev: ApplyEvents) {
  for (const t of tiles) {
    if (t === null || wallBetween(landing, t)) continue;
    const id = s.board[t];
    if (id === null || id === attacker.id) continue;
    const q = s.pieces[id];
    if (rankOf(q.type) === 'soldier') kill(s, q, ev);
    else {
      q.stunUntil = Math.max(q.stunUntil, s.ply + STUN_PLIES);
      q.stunBy = attacker.side;
      ev.stunned.push(q.id);
    }
  }
}

function unitDir(from: number, to: number): [number, number] {
  const dc = Math.sign(colOf(to) - colOf(from));
  const dr = Math.sign(rowOf(to) - rowOf(from));
  return [dc, dr];
}

/** Rotate a unit direction by ±45°. */
function rot45(d: [number, number], sign: 1 | -1): [number, number] {
  const dirs: [number, number][] = [
    [0, 1],
    [1, 1],
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, -1],
    [-1, 0],
    [-1, 1],
  ];
  const i = dirs.findIndex(([a, b]) => a === d[0] && b === d[1]);
  return dirs[(i + sign + 8) % 8];
}

function gunCollateral(s: GameState, attacker: Piece, from: number, target: number, ev: ApplyEvents) {
  const d = unitDir(from, target);
  const tiles = [d, rot45(d, 1), rot45(d, -1)].map(([dc, dr]) => step(target, dc, dr));
  collateral(s, target, tiles, attacker, ev);
}

function kiteCollateral(s: GameState, attacker: Piece, from: number, target: number, ev: ApplyEvents) {
  const [dc, dr] = unitDir(from, target);
  collateral(s, target, [step(target, dc, dr), step(target, -dc, -dr)], attacker, ev);
}

export function resolveSurrounds(s: GameState, ev: ApplyEvents) {
  // Repeat until stable: a capture can complete a new formation.
  for (let guard = 0; guard < 10; guard++) {
    const hits: { p: Piece; lvl: 1 | 2 }[] = [];
    for (const p of s.pieces) {
      if (p.zone !== 'board') continue;
      const lvl = surroundLevel(s, p);
      if (lvl === 1 || lvl === 2) hits.push({ p, lvl });
    }
    if (hits.length === 0) return;
    for (const { p, lvl } of hits) {
      if (lvl === 1) {
        // A captured hidden Ranger stays hidden: its new owner knows, the
        // side that lost it does not (author-confirmed).
        p.side = other(p.side);
        p.veteran = false;
        ev.captured.push(p.id);
      } else {
        kill(s, p, ev);
        ev.destroyed.push(p.id);
      }
    }
  }
}

export function checkResult(s: GameState, mover: Side) {
  const lords = (side: Side) => s.pieces.filter((p) => p.type === 'L' && p.zone === 'board' && p.side === side).length;
  const mine = lords(mover);
  const theirs = lords(other(mover));
  if (theirs === 0 && mine === 0) s.result = { winner: mover, reason: 'lord-killed' };
  else if (theirs === 0) s.result = { winner: mover, reason: mine >= 2 ? 'lord-captured' : 'lord-killed' };
  else if (mine === 0) s.result = { winner: other(mover), reason: theirs >= 2 ? 'lord-captured' : 'lord-killed' };
}

export function applyMove(prev: GameState, m: Move, opts: ApplyOptions = {}): { state: GameState; events: ApplyEvents } {
  if (prev.pending) throw new Error('a sacrifice is in progress');
  const s = cloneState(prev);
  const ev: ApplyEvents = { killed: [], stunned: [], captured: [], destroyed: [] };
  const side = s.turn;

  if (m.kind === 'skip') {
    s.consecutiveSkips++;
    s.skipStreak![side]++;
  } else {
    s.consecutiveSkips = 0;
    s.skipStreak![side] = 0;
    const p = s.pieces[m.piece];

    if (m.kind === 'deploy') {
      move(s, p, m.to);
    } else if (m.kind === 'swap') {
      const q = s.pieces[m.swapWith!];
      const a = p.pos!;
      const b = q.pos!;
      s.board[a] = q.id;
      s.board[b] = p.id;
      p.pos = b;
      q.pos = a;
      s.lastSwapPly[side] = s.ply;
    } else if (m.kind === 'pigeon') {
      move(s, p, m.to);
      if (m.express) {
        const e = m.express;
        const ally = s.pieces[e.piece];
        for (const t of e.kills) {
          const v = s.board[t];
          if (v !== null) kill(s, s.pieces[v], ev);
        }
        move(s, ally, e.to);
        if (e.kills.length) {
          if (ally.type === 'G' && e.fire) gunCollateral(s, ally, e.from, e.to, ev);
          if (ally.type === 'K') kiteCollateral(s, ally, e.from, e.to, ev);
        }
      }
    } else {
      const from = p.pos!;
      for (const t of m.kills) {
        const v = s.board[t];
        if (v !== null) kill(s, s.pieces[v], ev);
      }
      move(s, p, m.to);
      if (m.kind === 'fire') gunCollateral(s, p, from, m.to, ev);
      if (p.type === 'K' && m.kills.length) kiteCollateral(s, p, from, m.to, ev);
      if (m.charge) s.charges[side] -= m.charge;
      if (m.reveal) p.revealed = true;
      // The Advisor may refuse to morph, but cannot morph into the Lord or itself.
      if (m.canMorph && opts.morph && opts.morph !== 'L' && opts.morph !== 'A') p.type = opts.morph;
    }
  }

  resolveSurrounds(s, ev);
  checkResult(s, side);
  if (!s.result && s.consecutiveSkips >= 4) s.result = { winner: null, reason: 'skips' };

  s.history.push({ ply: s.ply, side, move: m, morph: opts.morph, san: notate(prev, m, opts, ev) });
  s.ply++;
  s.turn = other(side);
  return { state: s, events: ev };
}

/**
 * A charge was called but the shout was not loud enough: the charges are lost,
 * the soldier gets no extra step, and the same player still has to move.
 */
export function forfeitCharges(prev: GameState, n: 1 | 3): GameState {
  const s = cloneState(prev);
  s.charges[s.turn] = Math.max(0, s.charges[s.turn] - n);
  return s;
}

export function resign(prev: GameState, side: Side): GameState {
  const s = cloneState(prev);
  s.result = { winner: other(side), reason: 'resign' };
  return s;
}

// ---------------------------------------------------------------------------
// Notation (see rule book "notes on game recording")
// ---------------------------------------------------------------------------

export function letterOf(p: Piece): string {
  if (p.type === 'T' && p.ranger && p.revealed) return 'R';
  return p.type;
}

function notate(prev: GameState, m: Move, opts: ApplyOptions, ev: ApplyEvents): string {
  if (m.kind === 'skip') return '—';
  const p = prev.pieces[m.piece];
  // Rule book v2: the charge mark follows the piece letter (T—b5); a triple charge is ——.
  const charge = m.charge === 1 ? '—' : m.charge === 3 ? '——' : '';
  const vet = p.veteran ? 'v' : '';
  const x = (n: number) => '×'.repeat(n);
  const extraKills = ev.killed.length + ev.captured.length;
  let san = '';
  if (m.kind === 'deploy') san = `${p.type}@${tileName(m.to)}`;
  else if (m.kind === 'swap') {
    const q = prev.pieces[m.swapWith!];
    san = `${p.type}${tileName(q.pos!)}=${q.type}${tileName(p.pos!)}`;
  } else if (m.kind === 'pigeon') {
    san = `P${tileName(m.to)}`;
    if (m.express) {
      const q = prev.pieces[m.express.piece];
      san += `⇋${letterOf(q)}${x(extraKills)}${tileName(m.express.to)}`;
    }
  } else {
    const letter = m.reveal ? 'T>R' : letterOf(p);
    san = `${vet}${letter}${charge}${x(extraKills)}${tileName(m.to)}`;
    if (m.canMorph && opts.morph) san += `>${opts.morph}`;
  }
  for (const id of ev.captured) {
    const q = prev.pieces[id];
    if (q.pos !== null) san += `[${tileName(q.pos)}]`;
  }
  for (const id of ev.destroyed) {
    const q = prev.pieces[id];
    if (q.pos !== null) san += `{${tileName(q.pos)}}`;
  }
  const lordDied = ev.killed.some((id) => prev.pieces[id].type === 'L');
  if (lordDied) san += 'W';
  return san;
}
