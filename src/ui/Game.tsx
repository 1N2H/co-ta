import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  RANGER_COUNT,
  analyze,
  skipAllowed,
  colOf,
  tileChoices,
  movesForPiece,
  other,
  placementAllowed,
  sacrificeEligible,
  tileName,
  type GameState,
  type Move,
  type Piece,
  type PieceType,
  type Placement,
  type Side,
} from '../engine';
import { HurrahModal } from './HurrahModal';
import { SacrificeBar, emptySacUi, type SacUi } from './SacrificeBar';
import { Board, type TargetKind } from './Board';
import { IconDefs, PieceSvg, lookOf, type IconSets } from './PieceSvg';
import { PIECE_NAMES, strings, type Lang } from './i18n';
import { randomRangerCols, type Controller } from './controller';
import { useLocalController, type GameConfig } from './useLocalController';
import { BoardZoom } from './BoardZoom';
import { ScoresheetActions } from './Scoresheet';

export type { GameConfig } from './useLocalController';

type Modal =
  | { kind: 'express'; base: Move; options: Move[] }
  | { kind: 'morph'; move: Move }
  | { kind: 'charge'; move: Move }
  | { kind: 'reveal'; move: Move }
  | null;

const MORPHS: PieceType[] = ['M', 'C', 'E', 'K', 'H', 'G', 'S', 'B', 'P', 'T'];

interface ViewProps {
  c: Controller;
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
  /** Extra content above the board (players and clocks in online games). */
  top?: ReactNode;
}

/** A local game: two players on one device, or one player against the computer. */
export function Game({ config, lang, iconSets, onExit }: { config: GameConfig; lang: Lang; iconSets: IconSets; onExit: () => void }) {
  const c = useLocalController(config, strings(lang).thinking, lang);
  return <GameView c={c} lang={lang} iconSets={iconSets} onExit={onExit} />;
}

export function GameView({ c, lang, iconSets, onExit, top }: ViewProps) {
  const t = strings(lang);
  const names = PIECE_NAMES[lang];
  const sideName = (s: Side) => (s === 'red' ? t.red : t.green);
  const { game, phase } = c;

  const [picks, setPicks] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<number | null>(null); // piece id
  const [modal, setModal] = useState<Modal>(null);
  const [flipped, setFlipped] = useState(c.initialFlip);
  // Online, our side is only known once the game loads: turn the board then.
  useEffect(() => setFlipped(c.initialFlip), [c.initialFlip]);
  const [sac, setSac] = useState<SacUi>(emptySacUi);

  // Any new game state clears the in-progress selections.
  useEffect(() => {
    setSelected(null);
    setModal(null);
    setSac(emptySacUi());
  }, [game]);
  useEffect(() => setPicks(new Set()), [phase.kind === 'setup' ? phase.side : null]); // eslint-disable-line react-hooks/exhaustive-deps

  const analysis = useMemo(() => analyze(game), [game]);
  // Whose decision it is: during a sacrifice the opponent chooses first.
  const actor: Side = c.actor ?? (game.pending ? (game.pending.stage === 'opponent' ? other(game.pending.side) : game.pending.side) : game.turn);
  const humanActs = phase.kind === 'play' && c.controls(actor) && !game.result && !c.busy;
  const humanTurn = humanActs && !game.pending;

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
    setModal(null);
    setSelected(null);
    c.move(m, morph);
  };

  // ---- sacrifice -------------------------------------------------------------------------
  const toggleOffer = (id: number) => {
    const p = game.pieces[id];
    if (!sac.offer || p.side !== game.turn || p.type === 'L' || p.zone === 'dead') return;
    const offer = new Set(sac.offer);
    if (offer.has(id)) offer.delete(id);
    else offer.add(id);
    setSac({ ...sac, offer });
  };

  const onPendingTile = (tile: number) => {
    const pend = game.pending!;
    if (pend.stage === 'opponent' && (sac.oppMode === 'tiles' || pend.mode === 'tiles')) {
      // One tile at a time.
      if (tileChoices(game).includes(tile)) setSac({ ...sac, oppPick: sac.oppPick[0] === tile ? [] : [tile] });
      return;
    }
    if (pend.stage !== 'player' || pend.mode !== 'pieces') return;
    if (sac.placements.some((x) => x.tile === tile)) {
      setSac({ ...sac, placements: sac.placements.filter((x) => x.tile !== tile) });
      return;
    }
    if (sac.active === null || !placementAllowed(game, sac.active, tile, sac.placements)) return;
    setSac({ ...sac, placements: [...sac.placements, { piece: sac.active, tile }], active: null });
  };

  const sacTargets = useMemo(() => {
    const m = new Map<number, TargetKind>();
    const pend = game.pending;
    if (!pend) return m;
    if (pend.stage === 'opponent' && (sac.oppMode === 'tiles' || pend.mode === 'tiles')) {
      tileChoices(game).forEach((t) => m.set(t, 'deploy'));
      sac.oppPick.forEach((t) => m.set(t, 'chosen'));
    }
    if (pend.stage === 'player' && pend.mode === 'tiles') m.set(pend.tiles[pend.tiles.length - 1], 'chosen');
    if (pend.stage === 'player' && pend.mode === 'pieces' && sac.active !== null) {
      const used = new Set(sac.placements.map((x) => x.tile));
      game.board.forEach((v, t) => v === null && !used.has(t) && placementAllowed(game, sac.active!, t, sac.placements) && m.set(t, 'deploy'));
    }
    return m;
  }, [game, sac]);

  // What the last move cost: pieces that left the board or changed side since the previous state.
  const prevGame = useRef<GameState | null>(null);
  const fallen = useMemo(() => {
    const prev = prevGame.current;
    if (!prev || game.history.length !== prev.history.length + 1) return undefined;
    return prev.pieces
      .filter((p) => p.zone === 'board' && p.pos !== null)
      .filter((p) => {
        const now = game.pieces[p.id];
        // A plain kill on the destination tile is obvious already; mark only the others.
        const plainKill = now && now.zone !== 'board' && p.pos === game.history.at(-1)?.move.to;
        return now && !plainKill && (now.zone !== 'board' || now.side !== p.side);
      })
      .map((p) => ({ tile: p.pos!, look: lookOf(p, c.secretSide === p.side, false), captured: game.pieces[p.id].zone === 'board' }));
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    prevGame.current = game;
  }, [game]);

  const ghosts = game.pending
    ? sac.placements.map(({ piece, tile }: Placement) => ({ tile, look: { ...lookOf(game.pieces[piece], true, false), side: game.pending!.side } }))
    : undefined;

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
      const next = new Set(picks);
      if (next.has(id)) next.delete(id);
      else if (next.size < RANGER_COUNT[phase.side]) next.add(id);
      setPicks(next);
      return;
    }
    if (sac.offer && !game.pending) {
      const id = game.board[tile];
      if (id !== null) toggleOffer(id);
      return;
    }
    if (game.pending) {
      if (humanActs) onPendingTile(tile);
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
    if (sac.offer) {
      toggleOffer(p.id);
      return;
    }
    setSelected(p.id === selected ? null : p.id);
  };

  // ---- rendering -----------------------------------------------------------------------
  const last = game.history.at(-1)?.move;
  const lastMove = last && last.kind !== 'skip' ? { from: last.from, to: last.to, extra: c.lastExtra } : null;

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
              className={`dais-piece ${selected === p.id || sac.offer?.has(p.id) ? 'sel' : ''}`}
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
    : phase.kind === 'wait'
      ? phase.text
      : phase.kind === 'setup'
        ? t.chooseRangers(sideName(phase.side), RANGER_COUNT[phase.side])
        : game.pending
          ? game.pending.stage === 'opponent'
            ? t.sacOppTitle(sideName(actor), sideName(game.pending.side), game.pending.target)
            : t.sacPlaceTitle(sideName(game.pending.side))
          : c.remote === actor
            ? c.remoteLabel
            : `${sideName(game.turn)} ${t.toMove}`;

  return (
    <div className="game">
      <header className="game-head">
        <button className="ghost" onClick={onExit}>
          ← {t.menu}
        </button>
        <div className={`status ${game.result ? 'over' : ''} turn-${game.turn}`}>{statusText}</div>
        <div className="head-tools">
          <BoardZoom lang={lang} />
          <button className="ghost" onClick={() => setFlipped((f) => !f)}>
            ⟲ {t.flip}
          </button>
        </div>
      </header>
      {c.error && <div className="error-bar">{c.error}</div>}

      <div className="game-body">
        <aside className="side-col">{dais(topSide)}</aside>

        <main className="board-wrap">
          {top}
          <Board
            state={game}
            analysis={analysis}
            sets={iconSets}
            flipped={flipped}
            selectedTile={selected !== null ? game.pieces[selected].pos : null}
            targets={game.pending ? sacTargets : targets}
            lastMove={lastMove}
            secretSide={c.secretSide}
            setupPick={phase.kind === 'setup' ? picks : undefined}
            marked={sac.offer ?? undefined}
            ghosts={ghosts}
            fallen={fallen}
            onTileClick={onTileClick}
          />
        </main>

        <aside className="side-col right">
          {phase.kind === 'play' && (sac.offer || game.pending) && !game.result && (
            <SacrificeBar
              t={t}
              names={names}
              sets={iconSets}
              game={game}
              ui={sac}
              setUi={setSac}
              humanActs={humanActs}
              sideName={sideName}
              onStart={(ids) => c.sacStart(ids)}
              onChoosePieces={(ids) => c.sacPieces(ids)}
              onChooseTile={(tile) => c.sacTile(tile)}
              onPlace={(piece) => c.sacPlace(piece)}
              onComplete={(pl) => c.sacComplete(pl)}
            />
          )}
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
              {game.charges[game.turn] > 0 && humanTurn && (
                <p className={`hint ${[...targets.values()].includes('charge') ? 'charge-now' : ''}`}>
                  {[...targets.values()].includes('charge') ? t.chargeHere : t.chargeHowTo}
                </p>
              )}
            </div>
            <div className="actions">
              <button onClick={() => humanTurn && c.skip()} disabled={!humanTurn || !skipAllowed(game)} title={skipAllowed(game) ? undefined : t.noThirdSkip}>
                {t.skip}
              </button>
              <button
                onClick={() => {
                  setSelected(null);
                  setSac({ ...emptySacUi(), offer: new Set() });
                }}
                disabled={!humanTurn || !!sac.offer || !sacrificeEligible(game, game.turn)}
              >
                {t.sacrifice}
              </button>
              <button onClick={c.undo} disabled={!c.canUndo}>
                {t.undo}
              </button>
              <button onClick={() => !game.result && phase.kind === 'play' && c.resign()} disabled={!!game.result || phase.kind !== 'play' || c.busy}>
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
            <div className="legend fx-legend">
              <span>
                <i className="fxdot">+</i> {lang === 'vi' ? 'được cổ vũ' : 'boosted'}
              </span>
              <span>
                <i className="fxdot">−</i> {lang === 'vi' ? 'bị làm nản' : 'discouraged'}
              </span>
              <span>
                <i className="fxdot">✦</i> {lang === 'vi' ? 'bị choáng' : 'stunned'}
              </span>
              <span>
                <i className="fxdot">⛓</i> {lang === 'vi' ? 'bị trói (không ăn được)' : 'tied (cannot kill)'}
              </span>
              <span className="muted">{lang === 'vi' ? 'màu = phe gây ra' : 'colour = side that caused it'}</span>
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
            {c.sheet && game.history.length > 0 && <ScoresheetActions meta={c.sheet} history={game.history} result={game.result} lang={lang} />}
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
            <b>{t.chooseRangers(sideName(phase.side), RANGER_COUNT[phase.side])}</b>
            {c.shared && <div className="muted">{t.chooseRangersHint}</div>}
          </div>
          <button onClick={() => c.finishSetup(randomRangerCols(phase.side))} disabled={c.busy}>
            {t.random}
          </button>
          <button className="primary" disabled={picks.size !== RANGER_COUNT[phase.side] || c.busy} onClick={() => c.finishSetup([...picks].map((id) => colOf(game.pieces[id].pos!)))}>
            {t.done}
          </button>
        </div>
      )}

      {modal && (
        <div className="modal-bg" onClick={() => modal.kind !== 'charge' && setModal(null)}>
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
              <HurrahModal
                t={t}
                charge={modal.move.charge === 3 ? 3 : 1}
                extra={modal.move.reveal ? names.R : undefined}
                onSuccess={() => commit(modal.move)}
                onFail={() => {
                  setModal(null);
                  c.forfeit(modal.move.charge === 3 ? 3 : 1);
                }}
                onCancel={() => setModal(null)}
              />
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
