import { useEffect, useMemo, useState } from 'react';
import {
  analyze,
  applyMove,
  chooseBotMove,
  initialState,
  movesForPiece,
  other,
  resign,
  skipMove,
  tileName,
  colOf,
  type BotLevel,
  type GameState,
  type Move,
  type Piece,
  type PieceType,
  type Side,
} from '../engine';
import { Board, type TargetKind } from './Board';
import { IconDefs, PieceSvg, lookOf, type IconSets } from './PieceSvg';
import { PIECE_NAMES, strings, type Lang } from './i18n';

export interface GameConfig {
  mode: 'pvp' | 'bot';
  humanSide: Side;
  level: BotLevel;
}

interface Props {
  config: GameConfig;
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
}

type Modal =
  | { kind: 'express'; base: Move; options: Move[] }
  | { kind: 'morph'; move: Move }
  | { kind: 'charge'; move: Move }
  | { kind: 'reveal'; move: Move }
  | null;

type Phase = { kind: 'setup'; side: Side; picks: Set<number> } | { kind: 'play' };

const MORPHS: PieceType[] = ['M', 'C', 'E', 'K', 'H', 'G', 'S', 'B', 'P', 'T'];

export function Game({ config, lang, iconSets, onExit }: Props) {
  const t = strings(lang);
  const names = PIECE_NAMES[lang];
  const sideName = (s: Side) => (s === 'red' ? t.red : t.green);

  const [rangers, setRangers] = useState<Record<Side, number[]>>({ red: [], green: [] });
  const [phase, setPhase] = useState<Phase>(() => ({
    kind: 'setup',
    side: config.mode === 'bot' ? config.humanSide : 'red',
    picks: new Set(),
  }));
  const [game, setGame] = useState<GameState>(() => initialState());
  const [past, setPast] = useState<GameState[]>([]);
  const [selected, setSelected] = useState<number | null>(null); // piece id
  const [modal, setModal] = useState<Modal>(null);
  const [flipped, setFlipped] = useState(config.mode === 'bot' && config.humanSide === 'green');
  const [lastExtra, setLastExtra] = useState<number | undefined>(undefined);

  const analysis = useMemo(() => analyze(game), [game]);
  const botSide = config.mode === 'bot' ? other(config.humanSide) : null;
  const humanTurn = phase.kind === 'play' && game.turn !== botSide && !game.result;
  const secretSide: Side | null = phase.kind === 'setup' ? null : config.mode === 'bot' ? config.humanSide : game.turn;

  // ---- setup: secret Ranger selection -------------------------------------------------
  const randomRangers = (): number[] => {
    const cols = [0, 2, 3, 4, 5, 6, 8];
    const a = cols.splice(Math.floor(Math.random() * cols.length), 1)[0];
    const b = cols[Math.floor(Math.random() * cols.length)];
    return [a, b];
  };

  const finishSetup = (side: Side, cols: number[]) => {
    const next = { ...rangers, [side]: cols };
    setRangers(next);
    const remaining: Side | null =
      config.mode === 'bot' ? null : side === 'red' ? 'green' : null;
    if (remaining) {
      setPhase({ kind: 'setup', side: remaining, picks: new Set() });
      return;
    }
    if (config.mode === 'bot') next[other(config.humanSide)] = randomRangers();
    setGame(initialState({ rangers: next }));
    setPhase({ kind: 'play' });
  };

  // ---- moves ---------------------------------------------------------------------------
  const selMoves = useMemo(() => (selected === null || !humanTurn ? [] : movesForPiece(game, selected, analysis)), [selected, game, analysis, humanTurn]);

  const targets = useMemo(() => {
    const map = new Map<number, TargetKind>();
    const rank = (m: Move): TargetKind => {
      if (m.kind === 'deploy') return 'deploy';
      if (m.charge) return 'charge';
      if (m.reveal) return 'reveal';
      return m.kills.length ? 'kill' : 'move';
    };
    const order: TargetKind[] = ['kill', 'move', 'deploy', 'reveal', 'charge'];
    for (const m of selMoves) {
      const k = rank(m);
      const cur = map.get(m.to);
      if (!cur || order.indexOf(k) < order.indexOf(cur)) map.set(m.to, k);
    }
    return map;
  }, [selMoves]);

  const commit = (m: Move, morph?: PieceType) => {
    const { state } = applyMove(game, m, morph ? { morph } : {});
    setPast((p) => [...p, game]);
    setGame(state);
    setSelected(null);
    setModal(null);
    setLastExtra(m.express?.to);
  };

  const chooseMove = (tile: number) => {
    const vs = selMoves.filter((m) => m.to === tile);
    if (vs.length === 0) return;
    if (vs[0].kind === 'pigeon') {
      const base = vs.find((m) => !m.express)!;
      const options = vs.filter((m) => m.express);
      if (options.length === 0) commit(base);
      else setModal({ kind: 'express', base, options });
      return;
    }
    vs.sort((a, b) => a.charge - b.charge || Number(a.reveal) - Number(b.reveal));
    const m = vs[0];
    if (m.charge) setModal({ kind: 'charge', move: m });
    else if (m.reveal) setModal({ kind: 'reveal', move: m });
    else if (m.canMorph) setModal({ kind: 'morph', move: m });
    else commit(m);
  };

  const onTileClick = (tile: number) => {
    if (phase.kind === 'setup') {
      const id = game.board[tile];
      if (id === null) return;
      const p = game.pieces[id];
      if (p.type !== 'T' || p.side !== phase.side) return;
      const picks = new Set(phase.picks);
      if (picks.has(id)) picks.delete(id);
      else if (picks.size < 2) picks.add(id);
      setPhase({ ...phase, picks });
      return;
    }
    if (!humanTurn) return;
    if (targets.has(tile)) {
      chooseMove(tile);
      return;
    }
    const id = game.board[tile];
    if (id !== null && game.pieces[id].side === game.turn) setSelected(id === selected ? null : id);
    else setSelected(null);
  };

  const onDaisClick = (p: Piece) => {
    if (!humanTurn || p.side !== game.turn || p.zone !== 'dais') return;
    setSelected(p.id === selected ? null : p.id);
  };

  const undo = () => {
    if (past.length === 0) return;
    let steps = 1;
    if (config.mode === 'bot') {
      // Go back to the human's previous turn.
      steps = game.turn === config.humanSide ? 2 : 1;
    }
    const idx = Math.max(0, past.length - steps);
    setGame(past[idx]);
    setPast(past.slice(0, idx));
    setSelected(null);
    setLastExtra(undefined);
  };

  // ---- bot -----------------------------------------------------------------------------
  useEffect(() => {
    if (phase.kind !== 'play' || game.result || game.turn !== botSide) return;
    const timer = setTimeout(() => {
      const m = chooseBotMove(game, config.level);
      const { state } = applyMove(game, m, m.canMorph ? { morph: 'C' } : {});
      setPast((p) => [...p, game]);
      setGame(state);
      setLastExtra(m.express?.to);
    }, 450);
    return () => clearTimeout(timer);
  }, [game, phase, botSide, config.level]);

  // ---- rendering -----------------------------------------------------------------------
  const last = game.history.at(-1)?.move;
  const lastMove = last && last.kind !== 'skip' ? { from: last.from, to: last.to, extra: lastExtra } : null;

  const turns: { n: number; red?: string; green?: string }[] = [];
  for (const h of game.history) {
    const n = Math.floor(h.ply / 2) + 1;
    if (!turns[n - 1]) turns[n - 1] = { n };
    turns[n - 1][h.side] = h.san;
  }

  const dais = (side: Side) => {
    const waiting = game.pieces.filter((p) => p.side === side && p.zone === 'dais');
    const grave = game.pieces.filter((p) => p.zone === 'dead' && (p.diedAs ?? p.side) === other(side));
    return (
      <div className={`dais dais-${side}`}>
        <div className="dais-title">
          {sideName(side)} · {t.dais}
        </div>
        <div className="dais-slots">
          {waiting.map((p) => (
            <button
              key={p.id}
              className={`dais-piece ${selected === p.id ? 'sel' : ''}`}
              onClick={() => onDaisClick(p)}
              title={names[p.type]}
              disabled={!humanTurn || p.side !== game.turn}
            >
              <svg viewBox="-0.5 -0.5 1 1">
                <IconDefs set={iconSets[p.side]} />
                <PieceSvg look={lookOf(p, false, false)} set={iconSets[p.side]} />
              </svg>
            </button>
          ))}
        </div>
        <div className="dais-title small">{t.graveyard}</div>
        <div className="grave">
          {grave.map((p) => (
            <svg key={p.id} viewBox="-0.5 -0.5 1 1" className="grave-piece" aria-label={names[p.type]}>
              <IconDefs set={iconSets[p.diedAs ?? p.side]} />
              <PieceSvg look={{ ...lookOf(p, true, false), side: p.diedAs ?? p.side }} set={iconSets[p.diedAs ?? p.side]} />
            </svg>
          ))}
        </div>
      </div>
    );
  };

  const topSide: Side = flipped ? 'red' : 'green';
  const bottomSide: Side = other(topSide);
  const statusText = game.result
    ? game.result.winner
      ? `${t.winner(sideName(game.result.winner))} — ${t.reasons[game.result.reason]}`
      : `${t.draw} — ${t.reasons[game.result.reason]}`
    : phase.kind === 'setup'
      ? t.chooseRangers(sideName(phase.side))
      : game.turn === botSide
        ? t.thinking
        : `${sideName(game.turn)} ${t.toMove}`;

  return (
    <div className="game">
      <header className="game-head">
        <button className="ghost" onClick={onExit}>
          ← {t.menu}
        </button>
        <div className={`status ${game.result ? 'over' : ''} turn-${game.turn}`}>{statusText}</div>
        <button className="ghost" onClick={() => setFlipped((f) => !f)}>
          ⟲ {t.flip}
        </button>
      </header>

      <div className="game-body">
        <aside className="side-col">{dais(topSide)}</aside>

        <main className="board-wrap">
          <Board
            state={game}
            analysis={analysis}
            sets={iconSets}
            flipped={flipped}
            selectedTile={selected !== null ? game.pieces[selected].pos : null}
            targets={targets}
            lastMove={lastMove}
            secretSide={secretSide}
            setupPick={phase.kind === 'setup' ? phase.picks : undefined}
            onTileClick={onTileClick}
          />
        </main>

        <aside className="side-col right">
          {dais(bottomSide)}
          <div className="panel">
            <div className="charges">
              <h3 style={{ margin: '0 0 4px' }}>{t.charges}</h3>
              {(['red', 'green'] as Side[]).map((s) => (
                <div key={s} className={`charge-row ${s}`}>
                  <span>{sideName(s)}</span>
                  <span className="pips">
                    {[0, 1, 2].map((i) => (
                      <i key={i} className={i < game.charges[s] ? 'on' : ''} />
                    ))}
                  </span>
                </div>
              ))}
            </div>
            <div className="actions">
              <button onClick={() => humanTurn && commit(skipMove())} disabled={!humanTurn}>
                {t.skip}
              </button>
              <button onClick={undo} disabled={past.length === 0 || phase.kind !== 'play'}>
                {t.undo}
              </button>
              <button
                onClick={() => {
                  if (!game.result && phase.kind === 'play') setGame(resign(game, config.mode === 'bot' ? config.humanSide : game.turn));
                }}
                disabled={!!game.result || phase.kind !== 'play'}
              >
                {t.resign}
              </button>
            </div>
            <div className="legend">
              <span>
                <i className="dot move" /> {lang === 'vi' ? 'đi' : 'move'}
              </span>
              <span>
                <i className="dot kill" /> {lang === 'vi' ? 'ăn' : 'kill'}
              </span>
              <span>
                <i className="dot charge" /> HURRAH
              </span>
              <span>
                <i className="dot reveal" /> {names.R}
              </span>
            </div>
            <h3>{t.moves}</h3>
            <ol className="movelist">
              {turns.map((r) => (
                <li key={r.n}>
                  <span className="n">{r.n}.</span>
                  <span className="red">{r.red ?? ''}</span>
                  <span className="green">{r.green ?? ''}</span>
                </li>
              ))}
            </ol>
            {selected !== null && (
              <p className="hint">
                {names[game.pieces[selected].type === 'T' && game.pieces[selected].ranger && game.pieces[selected].revealed ? 'R' : game.pieces[selected].type]}
                {game.pieces[selected].pos !== null ? ` · ${tileName(game.pieces[selected].pos!)}` : ''}
                {analysis.stunned[selected] ? ` · ${t.stunned}` : ''}
              </p>
            )}
          </div>
        </aside>
      </div>

      {phase.kind === 'setup' && (
        <div className="setup-bar">
          <div>
            <b>{t.chooseRangers(sideName(phase.side))}</b>
            {config.mode === 'pvp' && <div className="muted">{t.chooseRangersHint}</div>}
          </div>
          <button
            onClick={() => {
              finishSetup(phase.side, randomRangers());
            }}
          >
            {t.random}
          </button>
          <button
            className="primary"
            disabled={phase.picks.size !== 2}
            onClick={() => finishSetup(phase.side, [...phase.picks].map((id) => colOf(game.pieces[id].pos!)))}
          >
            {t.done}
          </button>
        </div>
      )}

      {modal && (
        <div className="modal-bg" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {modal.kind === 'express' && (
              <>
                <h3>{t.expressTitle}</h3>
                {modal.options.map((m, i) => {
                  const q = game.pieces[m.express!.piece];
                  return (
                    <button key={i} onClick={() => commit(m)}>
                      {names[q.type]} {tileName(m.express!.from)} → {tileName(m.express!.to)}
                      {m.express!.kills.length ? ' ⚔' : ''}
                    </button>
                  );
                })}
                <button className="ghost" onClick={() => commit(modal.base)}>
                  {t.noExpress}
                </button>
              </>
            )}
            {modal.kind === 'morph' && (
              <>
                <h3>{t.morphTitle}</h3>
                <div className="morph-grid">
                  {MORPHS.map((pt) => (
                    <button key={pt} onClick={() => commit(modal.move, pt)}>
                      <svg viewBox="-0.5 -0.5 1 1" width={44} height={44}>
                        <IconDefs set={iconSets[game.turn]} />
                        <PieceSvg look={{ type: pt, side: game.turn }} set={iconSets[game.turn]} />
                      </svg>
                      {names[pt]}
                    </button>
                  ))}
                </div>
                <button className="ghost" onClick={() => commit(modal.move)}>
                  {t.noMorph}
                </button>
              </>
            )}
            {modal.kind === 'charge' && (
              <>
                <h3 className="hurrah">{t.hurrah}</h3>
                <p>{t.hurrahHint}</p>
                <button className="primary big" onClick={() => commit(modal.move)}>
                  {modal.move.charge === 3 ? t.hurrahTriple : t.hurrahSingle}
                  {modal.move.reveal ? ` · ${names.R}` : ''}
                </button>
                <button className="ghost" onClick={() => setModal(null)}>
                  {t.cancel}
                </button>
              </>
            )}
            {modal.kind === 'reveal' && (
              <>
                <h3>{t.revealTitle}</h3>
                <button className="primary" onClick={() => commit(modal.move)}>
                  {t.reveal}
                </button>
                <button className="ghost" onClick={() => setModal(null)}>
                  {t.cancel}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
