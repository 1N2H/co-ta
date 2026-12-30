import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  RANGER_COUNT,
  analyze,
  applyMove,
  legalMoves,
  lordThreats,
  skipAllowed,
  colOf,
  tileChoices,
  movesForPiece,
  other,
  placementAllowed,
  sacrificeEligible,
  tileName,
  type BotLevel,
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
import { FxIcon, PieceSvg, lookOf, type IconSets } from './PieceSvg';
import { PIECE_NAMES, strings, type Lang } from './i18n';
import { randomRangerCols, type Controller } from './controller';
import { LEVEL_NAMES, useLocalController, type GameConfig } from './useLocalController';
import { BoardZoom } from './BoardZoom';
import { ScoresheetActions } from './Scoresheet';
import type { CurrentGame } from './archive';
import { graveOf, lossesOf, walksIntoSurround } from './losses';
import { play, setSound, soundOn } from './sound';
import { useDrag } from './drag';
import { MoveList } from './MoveList';
import { SoundIcon, TurnIcon } from './icons';
import { rotates } from './rotate';

export type { GameConfig } from './useLocalController';

type Modal =
  /** The same express is possible from more than one Pigeon landing. */
  | { kind: 'express'; options: Move[] }
  | { kind: 'morph'; move: Move }
  | { kind: 'charge'; move: Move }
  | { kind: 'reveal'; move: Move }
  | { kind: 'resign' }
  | { kind: 'over' }
  | null;

/** The Pigeon has landed: which ally does it express, and where to? Chosen on the board. */
interface Express {
  base: Move;
  options: Move[];
  piece: number | null;
  /** The Pigeon was sent there by clicking (not dragged): let it fly. */
  slide: boolean;
}

const MORPHS: PieceType[] = ['M', 'C', 'E', 'K', 'H', 'G', 'S', 'B', 'P', 'T'];

interface ViewProps {
  c: Controller;
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
  /** Extra content above the board (the invitation to an online game). */
  top?: ReactNode;
  /** Who plays a side, with the clock (online games). */
  seat?: (side: Side) => ReactNode;
}

/** A local game: two players on one device, or one player against the computer. */
interface GameProps {
  config: GameConfig;
  resume?: CurrentGame;
  lang: Lang;
  iconSets: IconSets;
  onExit: () => void;
  onNew: (level?: BotLevel) => void;
  onReview?: (id: string) => void;
  top?: ReactNode;
}

const LEVEL_ORDER: BotLevel[] = ['easy', 'normal', 'hard', 'expert'];

export function Game({ config, resume, lang, iconSets, onExit, onNew, onReview, top }: GameProps) {
  const c = useLocalController(config, strings(lang).thinking, lang, resume);
  // Won: try a stronger computer. Lost twice in a row: a weaker one.
  const [losses, setLosses] = useState(0);
  const { result } = c.game;
  const won = result?.winner === config.humanSide;
  useEffect(() => {
    if (config.mode === 'bot' && result?.winner) setLosses(countLosses(won));
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = config.mode !== 'bot' || !result?.winner ? 0 : won ? 1 : losses >= 2 ? -1 : 0;
  const level = step ? LEVEL_ORDER[LEVEL_ORDER.indexOf(config.level) + step] : undefined;
  return (
    <GameView
      c={{
        ...c,
        newGame: () => onNew(),
        otherLevel: level && { name: LEVEL_NAMES[lang][level], harder: step > 0, play: () => onNew(level) },
        review: onReview && c.game.history.length >= 4 ? () => onReview(c.id) : undefined,
      }}
      lang={lang}
      iconSets={iconSets}
      onExit={onExit}
      top={top}
    />
  );
}

/** Games lost in a row against the computer, on this device. */
function countLosses(won: boolean): number {
  try {
    const n = won ? 0 : Number(localStorage.getItem('cota.lossRun') || 0) + 1;
    localStorage.setItem('cota.lossRun', String(n));
    return n;
  } catch {
    return 0;
  }
}

export function GameView({ c, lang, iconSets, onExit, top, seat }: ViewProps) {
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
  /** HURRAH pressed: show who can charge, and only the charges of the Troop chosen. */
  const [charging, setCharging] = useState(false);
  const [express, setExpress] = useState<Express | null>(null);
  /** The piece dropped last: it lies where it was let go, and does not slide there again. */
  const [dropped, setDropped] = useState<{ piece: number; tile: number; game: GameState; error: string | null } | null>(null);

  const [hint, setHint] = useState<Move | 'thinking' | null>(null);
  const [sound, setSoundOn] = useState(soundOn);

  // Any new game state clears the in-progress selections.
  useEffect(() => {
    setHint(null);
    setCharging(false);
    setSelected(null);
    setExpress(null);
    setModal((m) => (m?.kind === 'over' && game.result ? m : null));
    setSac(emptySacUi());
  }, [game]);
  useEffect(() => setPicks(new Set()), [phase.kind === 'setup' ? phase.side : null]); // eslint-disable-line react-hooks/exhaustive-deps

  const analysis = useMemo(() => analyze(game), [game]);
  // The side to move is warned when its Lord could be killed next.
  const threats = useMemo(() => (phase.kind === 'play' ? lordThreats(game, game.turn) : []), [game, phase.kind]);

  // Sounds for what just happened (not for a position that was only opened or undone), and
  // the closing panel when a game ends while we watch.
  const heard = useRef<GameState | null>(null);
  useEffect(() => {
    const prev = heard.current;
    heard.current = phase.kind === 'play' ? game : null; // a game still loading does not count
    if (!prev || prev === game || prev.result) return;
    if (game.result) {
      const w = game.result.winner;
      play(w === null ? 'draw' : c.shared || c.controls(w) ? 'win' : 'lose');
      // Let the last move be seen first: the result would draw the eye away.
      const seen = game.result.reason.startsWith('lord') && game.history.length > prev.history.length;
      setTimeout(() => setModal((m) => (heard.current?.result ? { kind: 'over' } : m)), seen ? 1500 : 0);
      return;
    }
    if (game.history.length !== prev.history.length + 1) return;
    const lost = prev.pieces.some((p) => p.zone === 'board' && (game.pieces[p.id].zone === 'dead' || game.pieces[p.id].side !== p.side));
    play(threats.length ? 'check' : lost ? 'kill' : 'move');
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps
  const offered = c.draw?.offeredBy ?? null;
  const drawAsked = offered !== null && !c.controls(offered) && !game.result;
  useEffect(() => {
    if (drawAsked) play('notice');
  }, [drawAsked]);
  // Whose decision it is: during a sacrifice the opponent chooses first.
  const actor: Side = c.actor ?? (game.pending ? (game.pending.stage === 'opponent' ? other(game.pending.side) : game.pending.side) : game.turn);
  const humanActs = phase.kind === 'play' && c.controls(actor) && !game.result && !c.busy;
  const humanTurn = humanActs && !game.pending;

  // ---- moves ---------------------------------------------------------------------------
  const selMoves = useMemo(() => (selected === null || !humanTurn ? [] : movesForPiece(game, selected, analysis)), [selected, game, analysis, humanTurn]);

  // The other way to express (requirement doc): move the ally itself, and the Pigeon flies first.
  const viaPigeon = useMemo(() => {
    if (selected === null || !humanTurn || charging) return [];
    return game.pieces
      .filter((p) => p.type === 'P' && p.side === game.turn && p.zone === 'board')
      .flatMap((p) => movesForPiece(game, p.id, analysis).filter((m) => m.express?.piece === selected));
  }, [selected, game, analysis, humanTurn, charging]);

  // Own Troops that may charge now (piece ids).
  const chargers = useMemo(
    () => new Set(humanTurn && game.charges[game.turn] > 0 ? legalMoves(game).filter((m) => m.charge > 0).map((m) => m.piece) : []),
    [game, humanTurn],
  );
  const toggleCharging = () => {
    setHint(null);
    if (!charging && (selected === null || !chargers.has(selected))) setSelected(null);
    setCharging(!charging);
  };

  const targets = useMemo(() => {
    const map = new Map<number, TargetKind>();
    if (express) {
      for (const m of express.options) if (m.express!.piece === express.piece) map.set(m.express!.to, 'move');
      return map;
    }
    const rank = (m: Move): TargetKind => {
      if (m.charge) return 'charge';
      if (m.reveal) return 'reveal';
      return 'move';
    };
    const order: TargetKind[] = ['move', 'reveal', 'charge'];
    for (const m of selMoves) {
      if (charging && !m.charge) continue;
      const k = rank(m);
      const cur = map.get(m.to);
      if (!cur || order.indexOf(k) < order.indexOf(cur)) map.set(m.to, k);
    }
    for (const m of viaPigeon) if (!map.has(m.express!.to)) map.set(m.express!.to, 'express');
    return map;
  }, [selMoves, viaPigeon, charging, express]);
  // Tiles where the piece would walk into a surround (the rule book's "obvious trap").
  const traps = useMemo(() => {
    if (express) return new Set(express.options.filter((m) => m.express!.piece === express.piece && walksIntoSurround(game, m)).map((m) => m.express!.to));
    const first = new Map<number, Move>();
    for (const m of selMoves) {
      if (charging && !m.charge) continue;
      const cur = first.get(m.to);
      if (!cur || m.charge < cur.charge || (m.charge === cur.charge && !m.reveal && cur.reveal)) first.set(m.to, m);
    }
    return new Set([...first.values()].filter((m) => walksIntoSurround(game, m)).map((m) => m.to));
  }, [selMoves, game, charging, express]);

  const hinted = hint && hint !== 'thinking' ? hint : null;
  const shownTargets = useMemo(() => (hinted ? new Map<number, TargetKind>([[hinted.express?.to ?? hinted.to, 'chosen']]) : targets), [hinted, targets]);
  const hintSan = useMemo(() => (hinted ? applyMove(game, hinted).state.history.at(-1)!.san : ''), [game, hinted]);
  const askHint = () => {
    setHint('thinking');
    setCharging(false);
    setSelected(null);
    const at = game;
    c.hint!()
      .then((m) => heard.current === at && setHint(m))
      .catch(() => setHint(null));
  };

  const commit = (m: Move, morph?: PieceType) => {
    setModal(null);
    setSelected(null);
    // `express` stays until the new position arrives: online, the Pigeon must not jump back meanwhile.
    c.move(m, morph);
  };

  // ---- sacrifice -------------------------------------------------------------------------
  const maySacrifice = humanTurn && !sac.offer && !express && sacrificeEligible(game, game.turn);
  /** Opens the sacrifice, with a Kite or Pigeon already on it when it was moved to a graveyard. */
  const startOffer = (id?: number) => {
    setSelected(null);
    setCharging(false);
    setSac({ ...emptySacUi(), offer: new Set(id === undefined ? [] : [id]) });
  };
  const offerable = (id: number | null) => id !== null && maySacrifice && ['K', 'P'].includes(game.pieces[id].type) && game.pieces[id].side === game.turn;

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
    return lossesOf(prevGame.current, game, c.secretSide ?? null);
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    prevGame.current = game;
  }, [game]);

  const ghosts = useMemo(
    () =>
      game.pending
        ? sac.placements.map(({ piece, tile }: Placement) => ({ tile, look: { ...lookOf(game.pieces[piece], true, false), side: game.pending!.side } }))
        : undefined,
    [game, sac.placements],
  );

  /** Plays the move to this tile, or asks what is still open. True when it has been played. */
  const chooseMove = (tile: number, dragged = false): boolean => {
    if (express) {
      const m = express.options.find((x) => x.express!.piece === express.piece && x.express!.to === tile);
      if (m) commit(m);
      return !!m;
    }
    const vs = selMoves.filter((m) => m.to === tile && (!charging || m.charge > 0));
    if (vs.length === 0) {
      const via = viaPigeon.filter((m) => m.express!.to === tile);
      if (via.length === 1) commit(via[0]);
      else if (via.length > 1) setModal({ kind: 'express', options: via });
      return via.length === 1;
    }
    if (vs[0].kind === 'pigeon') {
      const base = vs.find((m) => !m.express)!;
      const options = vs.filter((m) => m.express);
      if (options.length === 0) {
        commit(base);
        return true;
      }
      const able = new Set(options.map((m) => m.express!.piece));
      setExpress({ base, options, piece: able.size === 1 ? [...able][0] : null, slide: !dragged });
      setSelected(null);
      return false;
    }
    vs.sort((a, b) => a.charge - b.charge || Number(a.reveal) - Number(b.reveal));
    const m = vs[0];
    if (m.charge) setModal({ kind: 'charge', move: m });
    else if (m.reveal) setModal({ kind: 'reveal', move: m });
    else if (m.canMorph) setModal({ kind: 'morph', move: m });
    else {
      commit(m);
      return true;
    }
    return false;
  };

  const expressable = useMemo(() => new Set(express?.options.map((m) => m.express!.piece)), [express]);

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
    setHint(null);
    if (targets.has(tile)) {
      chooseMove(tile);
      return;
    }
    if (express) {
      const id = game.board[tile];
      if (id !== null && expressable.has(id)) setExpress({ ...express, piece: id });
      return;
    }
    const id = game.board[tile];
    if (id !== null && game.pieces[id].side === game.turn) setSelected(id === selected ? null : id);
    else setSelected(null);
  };

  const onDaisClick = (p: Piece) => {
    if (!humanTurn || express || p.side !== game.turn || p.zone !== 'dais') return;
    if (sac.offer) {
      toggleOffer(p.id);
      return;
    }
    setSelected(p.id === selected ? null : p.id);
  };

  // ---- rendering -----------------------------------------------------------------------
  const last = game.history.at(-1)?.move;
  const lastMove = useMemo(() => (last && last.kind !== 'skip' ? { from: last.from, to: last.to, path: last.path, extra: c.lastExtra } : null), [last, c.lastExtra]);

  // The board gets the same function every time, so that it is not drawn again for nothing.
  const clickNow = useRef(onTileClick);
  useLayoutEffect(() => {
    clickNow.current = onTileClick;
  });
  const boardClick = useCallback((tile: number) => clickNow.current(tile), []);

  const drag = useDrag({
    flipped,
    pieceAt: (tile) => game.board[tile],
    canDrag: (id) => {
      const p = game.pieces[id];
      if (!humanTurn || sac.offer || modal) return false;
      return express ? expressable.has(id) : p.side === game.turn && p.zone !== 'dead';
    },
    isTarget: (tile) => targets.has(tile),
    start: (id) => {
      setHint(null);
      if (express) setExpress({ ...express, piece: id });
      else setSelected(id);
    },
    drop: (id, tile, onDais) => {
      if (onDais && offerable(id)) startOffer(id);
      else if (tile !== null && targets.has(tile) && chooseMove(tile, true)) setDropped({ piece: id, tile, game, error: c.error });
    },
  });
  // A new position ends a drag that is still going on (the clock ran out, for instance).
  const { cancel: cancelDrag } = drag;
  useEffect(() => cancelDrag(), [game, cancelDrag]);

  const held = useMemo(() => {
    if (express && express.base.piece !== dropped?.piece) return { piece: express.base.piece, tile: express.base.to, slide: express.slide };
    // Online the answer takes a moment: the piece waits where it was dropped, unless the move failed.
    if (dropped && ((dropped.game === game && dropped.error === c.error) || game.pieces[dropped.piece].pos === dropped.tile)) return dropped;
    return null;
  }, [express, dropped, game, c.error]);
  const readyTiles = useMemo(() => {
    const ids = express ? expressable : charging ? chargers : null;
    const shown = express ? express.piece : selected;
    return ids ? new Set([...ids].filter((id) => id !== shown).map((id) => game.pieces[id].pos!)) : undefined;
  }, [express, expressable, charging, chargers, selected, game]);

  // Two players, one screen: turn the board to whoever decides next, once the move has been seen.
  const facing = phase.kind === 'setup' ? phase.side : actor;
  const turning = c.shared && rotates();
  const opened = useRef(false);
  useEffect(() => {
    if (!turning || game.result) return;
    const wait = !opened.current || game.history.length === 0 ? 0 : fallen.length ? 1400 : 800;
    opened.current = true;
    const timer = setTimeout(() => setFlipped(facing === 'green'), wait);
    return () => clearTimeout(timer);
  }, [turning, facing, game.result, phase.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  /** War drums: one for each charge that is left. */
  const drums = (side: Side) => (
    <span className="drums" role="img" title={t.charges} aria-label={`${t.charges}: ${game.charges[side]}/3`}>
      {[0, 1, 2].map((i) => (
        <i key={i} className={i < game.charges[side] ? 'on' : ''} />
      ))}
      <small>{t.charges}</small>
    </span>
  );
  const acting = phase.kind === 'setup' ? phase.side : actor;
  const dais = (side: Side) => {
    const waiting = game.pieces.filter((p) => p.side === side && p.zone === 'dais');
    const grave = graveOf(game, side);
    return (
      <div className={`dais dais-${side} ${!game.result && acting === side ? 'now' : ''}`}>
        <div className="house">
          <b>{t.house[side]}</b>
          <small>{t.land[side]}</small>
        </div>
        {drums(side)}
        {seat?.(side)}
        <div className="dais-slots">
          {waiting.map((p) => (
            <button
              key={p.id}
              data-piece={p.id}
              className={`dais-piece ${selected === p.id || hinted?.piece === p.id || sac.offer?.has(p.id) ? 'sel' : ''}`}
              onClick={() => onDaisClick(p)}
              title={names[p.type]}
              disabled={!humanTurn || p.side !== game.turn}
            >
              <svg viewBox="-0.5 -0.5 1 1">
                <PieceSvg look={lookOf(p, false, false)} set={iconSets[p.side]} />
              </svg>
            </button>
          ))}
        </div>
        {offerable(selected) || offerable(drag.piece) ? (
          <button className="to-sacrifice" onClick={() => startOffer(selected!)}>
            {t.sacHere}
          </button>
        ) : (
          <div className="grave-title">{t.graveyard}</div>
        )}
        <div className="grave">
          {grave.map((p) => (
            <svg key={p.id} viewBox="-0.5 -0.5 1 1" className="grave-piece" aria-label={names[p.type]}>
              <PieceSvg look={{ ...lookOf(p, true, false), side: p.diedAs ?? p.side }} set={iconSets[p.diedAs ?? p.side]} />
            </svg>
          ))}
        </div>
      </div>
    );
  };

  const shownPiece = express ? express.piece : selected;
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
            : `${sideName(game.turn)} ${t.toMove}${threats.length ? ` · ${t.lordDanger}` : ''}`;

  return (
    <div className={`game ${drag.piece !== null ? 'dragging' : ''}`} ref={drag.root}>
      <header className="game-head">
        <button className="ghost" onClick={onExit}>
          ← {t.menu}
        </button>
        <div className={`status ${game.result ? 'over' : ''} turn-${game.turn}`}>{statusText}</div>
        <div className="head-tools">
          <BoardZoom lang={lang} />
          <button
            className="ghost icon-btn"
            aria-label={t.sound}
            aria-pressed={sound}
            title={t.sound}
            onClick={() => {
              setSound(!sound);
              setSoundOn(!sound);
            }}
          >
            <SoundIcon on={sound} />
          </button>
          <button className="ghost" onClick={() => setFlipped((f) => !f)} aria-label={t.flip}>
            <TurnIcon /> <span className="wide-only">{t.flip}</span>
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
            selectedTile={hinted ? hinted.from : shownPiece !== null ? game.pieces[shownPiece].pos : null}
            lifted={drag.piece}
            held={held}
            targets={game.pending ? sacTargets : shownTargets}
            danger={threats}
            lastMove={lastMove}
            secretSide={c.secretSide}
            setupPick={phase.kind === 'setup' ? picks : undefined}
            marked={sac.offer ?? undefined}
            ghosts={ghosts}
            fallen={fallen}
            traps={hinted ? undefined : traps}
            ready={readyTiles}
            onTileClick={boardClick}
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
            <section className="log">
              <h3>{t.moves}</h3>
              <MoveList history={game.history} />
              {c.sheet && game.history.length > 0 && <ScoresheetActions meta={c.sheet} history={game.history} result={game.result} lang={lang} />}
            </section>
            <button className={`hurrah-btn ${charging ? 'on' : ''}`} onClick={toggleCharging} disabled={!humanTurn || !!sac.offer || !!express || chargers.size === 0} aria-pressed={charging} title={t.chargeHowTo}>
              <b>HURRAH!</b>
            </button>
            <section className="orders">
            {/* Beside the board (under it on a phone held upright), never over it: the last move must stay visible. */}
            {modal?.kind === 'over' && game.result && (
              <section className="over-card" role="status">
                <button className="ghost over-close" onClick={() => setModal(null)} aria-label={t.viewBoard} title={t.viewBoard}>
                  ✕
                </button>
                <h3 className="over-title">
                  {game.result.winner ? t.winner(sideName(game.result.winner)) : t.draw}
                </h3>
                <p className="muted">
                  {t.reasons[game.result.reason]} · {t.plies(game.history.length)}
                </p>
                <div className="over-btns">
                  {c.newGame && (
                    <button className="primary" onClick={c.newGame}>
                      {t.newGame}
                    </button>
                  )}
                  {c.rematch && (
                    <button className="primary" onClick={c.rematch.ask} disabled={c.rematch.asked}>
                      {c.rematch.asked ? t.rematchWait : c.rematch.opponentAsked ? t.rematchAccept : t.rematch}
                    </button>
                  )}
                  {c.otherLevel && <button onClick={c.otherLevel.play}>{t.tryLevel(c.otherLevel.name, c.otherLevel.harder)}</button>}
                  {c.review && <button onClick={c.review}>{t.reviewGame}</button>}
                  <button onClick={onExit}>{t.menu}</button>
                </div>
              </section>
            )}
            {express && humanTurn && (
              <section className="over-card express-card" role="status">
                <b>{t.expressTitle}</b>
                <p>{express.piece === null ? t.expressPick : t.expressTo(names[game.pieces[express.piece].type])}</p>
                <div className="over-btns">
                  <button className="primary" onClick={() => commit(express.base)}>
                    {t.noExpress}
                  </button>
                  <button onClick={() => setExpress(null)}>{t.cancel}</button>
                </div>
              </section>
            )}
            <div className="actions">
              {!c.draw && (
                <button onClick={c.undo} disabled={!c.canUndo}>
                  {t.undo}
                </button>
              )}
              {c.hint && (
                <button onClick={askHint} disabled={!humanTurn || !!sac.offer || !!express || hint === 'thinking'}>
                  <span className="nowrap">{hint === 'thinking' ? '…' : t.hint}</span>
                </button>
              )}
            </div>
            <div className="actions minor">
              <button
                onClick={() => startOffer()}
                disabled={!maySacrifice}
              >
                {t.sacrifice}
              </button>
              <button onClick={() => humanTurn && c.skip()} disabled={!humanTurn || !skipAllowed(game)} title={skipAllowed(game) ? undefined : t.noThirdSkip}>
                {t.skip}
              </button>
              {c.draw && (
                <button onClick={c.draw.offer} disabled={!c.draw.canOffer || !!game.result || phase.kind !== 'play'}>
                  {offered && !drawAsked ? t.drawSent : t.drawOffer}
                </button>
              )}
              <button onClick={() => setModal({ kind: 'resign' })} disabled={!!game.result || phase.kind !== 'play' || c.busy}>
                {t.resign}
              </button>
            </div>
            {charging && <p className="hint-line">{[...shownTargets.values()].includes('charge') ? t.chargeHere : t.chargePick}</p>}
            {hinted && (
              <p className="hint-line">
                {t.hintIs} <b>{hintSan}</b> — {hinted.piece >= 0 ? names[game.pieces[hinted.piece].type] : t.skip}
                {hinted.piece >= 0 && ` → ${tileName(hinted.to)}`}
              </p>
            )}
            {fallen.some((f) => f.surround) && (
              <p className="hint-line surround-note" role="status">
                {lang === 'vi' ? 'Bị vây' : 'Surrounded'}:{' '}
                {fallen
                  .filter((f) => f.surround)
                  .map((f) => `${names[f.look.ranger ? 'R' : f.look.type]} ${tileName(f.tile)} ${f.captured ? (lang === 'vi' ? 'bị bắt sống' : 'captured') : lang === 'vi' ? 'bị hạ' : 'destroyed'}`)
                  .join(', ')}
              </p>
            )}
            {game.result && modal?.kind !== 'over' && (
              <button className="primary after-game" onClick={() => setModal({ kind: 'over' })}>
                {t.afterGame}
              </button>
            )}
            <div className="legend">
              <span>
                <i className="dot move red" />
                <i className="dot move green" /> {lang === 'vi' ? 'ô đi được, ăn được' : 'move or kill'}
              </span>
              <span>
                <i className="dot charge" /> HURRAH
              </span>
              <span>
                <i className="dot reveal" /> {names.R}
              </span>
              {game.variant !== 'beginner' && (
                <span>
                  <i className="dot express" /> {t.viaPigeon}
                </span>
              )}
              <span>
                <i className="dot trap">!</i> {lang === 'vi' ? 'đi vào sẽ bị vây' : 'walks into a surround'}
              </span>
            </div>
            <div className="legend fx-legend">
              <span>
                <FxIcon glyph="boost" /> {lang === 'vi' ? 'được cổ vũ' : 'boosted'}
              </span>
              <span>
                <FxIcon glyph="discourage" /> {lang === 'vi' ? 'bị làm nản' : 'discouraged'}
              </span>
              <span>
                <FxIcon glyph="stun" /> {lang === 'vi' ? 'bị choáng' : 'stunned'}
              </span>
              <span>
                <FxIcon glyph="tied" /> {lang === 'vi' ? 'bị trói (không ăn được)' : 'tied (cannot kill)'}
              </span>
              <span className="muted">{lang === 'vi' ? 'màu = phe gây ra' : 'colour = side that caused it'}</span>
            </div>
            {selected !== null && (
              <p className="hint">
                {names[game.pieces[selected].type === 'T' && game.pieces[selected].ranger && game.pieces[selected].revealed ? 'R' : game.pieces[selected].type]}
                {game.pieces[selected].pos !== null ? ` · ${tileName(game.pieces[selected].pos!)}` : ''}
                {analysis.stunned[selected] ? ` · ${t.stunned}` : ''}
              </p>
            )}
            {game.charges[game.turn] > 0 && humanTurn && !charging && (
              <p className={`hint ${[...shownTargets.values()].includes('charge') ? 'charge-now' : ''}`}>
                {[...shownTargets.values()].includes('charge') ? t.chargeHere : t.chargeHowTo}
              </p>
            )}
            </section>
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

      {drag.piece !== null && (
        <>
          <div className="drag-over" ref={drag.over} />
          <svg className="drag-piece" viewBox="-0.5 -0.5 1 1" ref={drag.ghost} aria-hidden="true">
            <PieceSvg look={lookOf(game.pieces[drag.piece], c.secretSide === game.pieces[drag.piece].side, false)} set={iconSets[game.pieces[drag.piece].side]} />
          </svg>
        </>
      )}

      {drawAsked && (
        <div className="draw-offer" role="alertdialog">
          <b>{t.drawAsk}</b>
          <button className="primary" onClick={() => c.draw!.answer(true)}>
            {t.drawAccept}
          </button>
          <button onClick={() => c.draw!.answer(false)}>{t.drawDecline}</button>
        </div>
      )}

      {modal && modal.kind !== 'over' && (
        <div className="modal-bg" onClick={() => modal.kind !== 'charge' && setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {modal.kind === 'resign' && (
              <>
                <h3>{t.resignAsk}</h3>
                <button
                  className="primary"
                  onClick={() => {
                    setModal(null);
                    c.resign();
                  }}
                >
                  {t.resign}
                </button>
                <button className="ghost" onClick={() => setModal(null)}>
                  {t.keepPlaying}
                </button>
              </>
            )}
            {modal.kind === 'express' && (
              <>
                <h3>{t.expressLanding}</h3>
                {modal.options.map((m) => (
                  <button key={`${m.piece}-${m.to}`} onClick={() => commit(m)}>
                    {names.P} {tileName(m.from!)} → {tileName(m.to)}
                  </button>
                ))}
                <button className="ghost" onClick={() => setModal(null)}>
                  {t.cancel}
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
