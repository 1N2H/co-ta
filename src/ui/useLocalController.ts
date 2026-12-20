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
  resign,
  skipMove,
  startSacrifice,
  type BotLevel,
  type GameState,
  type Side,
  type Variant,
} from '../engine';
import { randomRangerCols, type Controller, type CtrlPhase } from './controller';
import { botMove } from './botWorker';

export interface GameConfig {
  mode: 'pvp' | 'bot';
  humanSide: Side;
  level: BotLevel;
  variant?: Variant;
}

/** A game played on this device: two people sharing it, or one person against the computer. */
export function useLocalController(config: GameConfig, thinkingLabel: string): Controller {
  const botSide = config.mode === 'bot' ? other(config.humanSide) : null;
  const [rangers, setRangers] = useState<Record<Side, number[]>>({ red: [], green: [] });
  const beginner = config.variant === 'beginner';
  // Beginner games have no Rangers, so there is nothing to set up.
  const [phase, setPhase] = useState<CtrlPhase>(beginner ? { kind: 'play' } : { kind: 'setup', side: config.mode === 'bot' ? config.humanSide : 'red' });
  const [game, setGame] = useState<GameState>(() => initialState({ variant: config.variant }));
  const [past, setPast] = useState<GameState[]>([]);
  const [lastExtra, setLastExtra] = useState<number | undefined>(undefined);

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
      // A short pause feels more natural than an instant reply.
      setTimeout(apply, Math.max(0, 400 - (Date.now() - started)));
    });
    return () => {
      cancelled = true;
    };
  }, [game, phase, botSide, config.level]);

  const actor: Side = game.pending ? (game.pending.stage === 'opponent' ? other(game.pending.side) : game.pending.side) : game.turn;

  return {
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

    move: (m, morph) => push(applyMove(game, m, morph ? { morph } : {}).state, m.express?.to),
    skip: () => push(applyMove(game, skipMove()).state),
    resign: () => setGame(resign(game, config.mode === 'bot' ? config.humanSide : game.turn)),
    forfeit: (n) => push(forfeitCharges(game, n)),
    undo: () => {
      if (past.length === 0) return;
      // Against the computer, go back to the human's previous turn.
      const steps = config.mode === 'bot' && game.turn === config.humanSide ? 2 : 1;
      const i = Math.max(0, past.length - steps);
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
