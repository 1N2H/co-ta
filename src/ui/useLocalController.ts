import { useEffect, useState } from 'react';
import {
  applyMove,
  botAnswerSacrifice,
  chooseResurrected,
  chooseTile,
  placeOnTile,
  completeSacrifice,
  forfeitCharges,
  initialState,
  other,
  replayStates,
  resign,
  skipMove,
  startSacrifice,
  type BotLevel,
  type GameState,
  type Side,
  type Variant,
} from '../engine';
import { randomRangerCols, type Controller, type CtrlPhase } from './controller';
import { saveCurrent, saveGame, type CurrentGame } from './archive';
import type { Lang } from './i18n';
import type { SheetMeta } from './scoresheet';
import { reportGames } from './aiProfile';
import { botMove } from './botWorker';

export interface GameConfig {
  mode: 'pvp' | 'bot';
  humanSide: Side;
  level: BotLevel;
  variant?: Variant;
}

export const LEVEL_NAMES: Record<Lang, Record<BotLevel, string>> = {
  vi: { easy: 'Dễ', normal: 'Thường', hard: 'Khó', expert: 'Cao thủ' },
  en: { easy: 'Easy', normal: 'Normal', hard: 'Hard', expert: 'Expert' },
};

/** Names and kind of game for the score sheet of a game on this device. */
export function localSheet(config: GameConfig, lang: Lang, date: number): SheetMeta {
  const vi = lang === 'vi';
  const beginner = config.variant === 'beginner' ? (vi ? ' · cho người mới' : ' · beginner') : '';
  if (config.mode === 'pvp') {
    return { red: vi ? 'Người chơi 1' : 'Player 1', green: vi ? 'Người chơi 2' : 'Player 2', event: (vi ? 'Hai người cùng máy' : 'Two players, one device') + beginner, date };
  }
  const level = LEVEL_NAMES[lang][config.level];
  const bot = vi ? `Máy (${level})` : `Computer (${level})`;
  const you = vi ? 'Bạn' : 'You';
  return {
    red: config.humanSide === 'red' ? you : bot,
    green: config.humanSide === 'green' ? you : bot,
    event: (vi ? `Chơi với máy · ${level}` : `Against the computer · ${level}`) + beginner,
    date,
  };
}

/** Positions to undo to in a game picked up again. */
function earlier(s: GameState): GameState[] {
  try {
    const all = replayStates(s);
    return s.pending ? all : all.slice(0, -1);
  } catch {
    return [];
  }
}

/** A game played on this device: two people sharing it, or one person against the computer. */
export function useLocalController(config: GameConfig, thinkingLabel: string, lang: Lang = 'vi', resume: CurrentGame | null = null): Controller & { id: string } {
  const botSide = config.mode === 'bot' ? other(config.humanSide) : null;
  const [rangers, setRangers] = useState<Record<Side, number[]>>({ red: [], green: [] });
  const beginner = config.variant === 'beginner';
  // Beginner games have no Rangers, so there is nothing to set up.
  const [phase, setPhase] = useState<CtrlPhase>(resume || beginner ? { kind: 'play' } : { kind: 'setup', side: config.mode === 'bot' ? config.humanSide : 'red' });
  const [game, setGame] = useState<GameState>(() => resume?.state ?? initialState({ variant: config.variant }));
  const [past, setPast] = useState<GameState[]>(() => (resume ? earlier(resume.state) : []));
  const [lastExtra, setLastExtra] = useState<number | undefined>(undefined);
  // Every game on this device is kept (as it goes) so it can be replayed and printed later.
  const [gameId] = useState(() => resume?.id ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  const [startedAt] = useState(() => resume?.startedAt ?? Date.now());
  const sheet = localSheet(config, lang, startedAt);
  useEffect(() => {
    if (phase.kind !== 'play') return;
    saveGame(gameId, game, sheet, config.mode === 'bot' ? config.humanSide : 'red');
    saveCurrent({ id: gameId, startedAt, config, state: game });
    if (game.result) void reportGames();
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps

  // Development-only hook so automated UI checks can load a position.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __cota?: unknown }).__cota = { get: () => game, set: (g: GameState) => setGame(g) };
  }, [game]);

  const push = (next: GameState, extra?: number) => {
    setPast((p) => [...p, game]);
    setGame(next);
    setLastExtra(extra);
  };

  // Computer opponent
  useEffect(() => {
    if (phase.kind !== 'play' || game.result || !botSide) return;
    if (game.pending) {
      // The human sacrificed: the computer chooses which pieces come back.
      if (game.pending.stage !== 'opponent' || other(game.pending.side) !== botSide) return;
      const timer = setTimeout(() => setGame(botAnswerSacrifice(game)), 700);
      return () => clearTimeout(timer);
    }
    if (game.turn !== botSide) return;
    let cancelled = false;
    const started = Date.now();
    botMove(game, config.level).then((m) => {
      // Ignore stale answers (undo or a new game while the computer was thinking).
      if (cancelled) return;
      const apply = () => {
        if (cancelled) return;
        const { state } = applyMove(game, m, m.canMorph ? { morph: 'M' } : {});
        setPast((p) => [...p, game]);
        setGame(state);
        setLastExtra(m.express?.to);
      };
      // A short pause feels more natural than an instant reply; a longer one when a surround
      // just took a piece, so that it is seen to die before the computer moves.
      const pause = /[[{]/.test(game.history.at(-1)?.san ?? '') ? 1500 : 400;
      setTimeout(apply, Math.max(0, pause - (Date.now() - started)));
    });
    return () => {
      cancelled = true;
    };
  }, [game, phase, botSide, config.level]);

  const actor: Side = game.pending ? (game.pending.stage === 'opponent' ? other(game.pending.side) : game.pending.side) : game.turn;

  return {
    id: gameId,
    sheet,
    game,
    phase,
    controls: (side) => side !== botSide,
    secretSide: phase.kind === 'setup' ? null : config.mode === 'bot' ? config.humanSide : game.turn,
    remote: botSide && actor === botSide && phase.kind === 'play' ? botSide : null,
    remoteLabel: thinkingLabel,
    busy: false,
    canUndo: past.length > 0 && phase.kind === 'play',
    lastExtra,
    error: null,
    shared: config.mode === 'pvp',
    initialFlip: config.mode === 'bot' && config.humanSide === 'green',

    hint: botSide ? () => botMove(game, 'hard') : undefined,

    move: (m, morph) => push(applyMove(game, m, morph ? { morph } : {}).state, m.express?.to),
    skip: () => push(applyMove(game, skipMove()).state),
    resign: () => setGame(resign(game, config.mode === 'bot' ? config.humanSide : game.turn)),
    forfeit: (n) => push(forfeitCharges(game, n)),
    undo: () => {
      if (past.length === 0) return;
      // Against the computer, go back to the human's previous turn.
      let i = past.length - 1;
      if (botSide) while (i > 0 && past[i].turn !== config.humanSide) i--;
      setGame(past[i]);
      setPast(past.slice(0, i));
      setLastExtra(undefined);
    },
    sacStart: (ids) => push(startSacrifice(game, ids)),
    sacPieces: (ids) => setGame(chooseResurrected(game, ids)),
    sacTile: (tile) => setGame(chooseTile(game, tile)),
    sacPlace: (piece) => setGame(placeOnTile(game, piece)),
    sacComplete: (pl) => setGame(completeSacrifice(game, pl)),
    finishSetup: (cols) => {
      if (phase.kind !== 'setup') return;
      const next = { ...rangers, [phase.side]: cols };
      setRangers(next);
      if (config.mode === 'pvp' && phase.side === 'red') {
        setPhase({ kind: 'setup', side: 'green' });
        return;
      }
      if (botSide) next[botSide] = randomRangerCols(botSide);
      setGame(initialState({ rangers: next }));
      setPhase({ kind: 'play' });
    },
  };
}
