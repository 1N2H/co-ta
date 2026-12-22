import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { initialState, type GameState, type Side } from '../../engine';
import { DRAW_WAIT, actorOf as protocolActorOf, decodeState, moveKey, withSecrets, type Action, type PublicGame, type SecretDoc } from '../../online/protocol';
import { call, errorCode, fb } from '../../firebase/client';
import type { Controller, CtrlPhase } from '../controller';
import { errorText, type OnlineStrings } from './strings';
import { clockLabel } from '../scoresheet';

export function actorOf(s: GameState, takeover?: Side | null): Side {
  return protocolActorOf(s, takeover);
}

export function sideIn(pub: PublicGame | null, uid: string): Side | null {
  if (!pub) return null;
  if (pub.players.red?.uid === uid) return 'red';
  if (pub.players.green?.uid === uid) return 'green';
  return null;
}

export interface OnlineCtrl extends Controller {
  pub: PublicGame | null;
  mySide: Side | null;
  claimTimeout(): void;
  /** Before the game starts: call it off. */
  cancel?(): void;
  /** The game was there and has been called off (by either player). */
  gone: boolean;
}

export function useOnlineController(gameId: string, uid: string, s: OnlineStrings, thinkingLabel: string): OnlineCtrl {
  const [pub, setPub] = useState<PublicGame | null>(null);
  const [secret, setSecret] = useState<SecretDoc | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const { db } = fb();
    const offGame = onSnapshot(
      doc(db, 'games', gameId),
      (snap) => {
        setPub(snap.exists() ? (snap.data() as PublicGame) : null);
        setGone(!snap.exists() && !snap.metadata.fromCache);
      },
      (e) => setError(errorText(s, errorCode(e))),
    );
    const offSecret = onSnapshot(
      doc(db, 'games', gameId, 'secret', uid),
      (snap) => setSecret(snap.exists() ? (snap.data() as SecretDoc) : null),
      () => setSecret(null),
    );
    return () => {
      offGame();
      offSecret();
    };
  }, [gameId, uid, s]);

  // Only a new position makes a new game object: draw offers and the like must not disturb the board.
  const state = pub?.state;
  const secretKey = secret ? `${secret.side}:${secret.rangerIds.join()}` : '';
  const game = useMemo(() => (state ? withSecrets(decodeState(state), secret) : initialState()), [state, secretKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const mySide = sideIn(pub, uid);

  const send = (action: Action) => {
    if (!pub) return;
    setBusy(true);
    setError(null);
    call('play', { gameId, version: pub.version, action })
      .catch((e) => setError(errorText(s, errorCode(e))))
      .finally(() => setBusy(false));
  };

  let phase: CtrlPhase = { kind: 'play' };
  if (!pub) phase = { kind: 'wait', text: '…' };
  else if (pub.status === 'waiting') phase = { kind: 'wait', text: s.waitingOpp };
  else if (pub.status === 'setup') {
    phase = mySide && !pub.ready.includes(mySide) ? { kind: 'setup', side: mySide } : { kind: 'wait', text: s.waitSetup };
  }

  const actor = actorOf(game, pub?.clock.takeover);
  const last = game.history.at(-1)?.move;

  return {
    pub,
    mySide,
    game,
    phase,
    controls: (side) => side === mySide,
    actor,
    sheet: pub
      ? {
          red: pub.players.red?.name ?? '—',
          green: pub.players.green?.name ?? '—',
          event: clockLabel(pub.clock.config, pub.rated, s.lang),
          date: pub.createdAt,
        }
      : undefined,
    secretSide: mySide,
    remote: mySide && actor !== mySide && pub?.status === 'active' ? actor : null,
    remoteLabel: thinkingLabel,
    busy,
    canUndo: false,
    lastExtra: last?.express?.to,
    error,
    shared: false,
    initialFlip: mySide === 'green',

    move: (m, morph) => send({ type: 'move', key: moveKey(m), ...(morph ? { morph } : {}) }),
    skip: () => send({ type: 'skip' }),
    resign: () => send({ type: 'resign' }),
    forfeit: (n) => send({ type: 'forfeit', charge: n }),
    undo: () => {},
    sacStart: (ids) => send({ type: 'sacStart', ids }),
    sacPieces: (ids) => send({ type: 'sacPieces', ids }),
    sacTile: (tile) => send({ type: 'sacTile', tile }),
    sacPlace: (piece) => send({ type: 'sacPlace', piece }),
    sacComplete: (placements) => send({ type: 'sacComplete', placements }),
    finishSetup: (cols) => {
      setBusy(true);
      setError(null);
      call('chooseRangers', { gameId, cols })
        .catch((e) => setError(errorText(s, errorCode(e))))
        .finally(() => setBusy(false));
    },
    draw:
      mySide && pub
        ? {
            offeredBy: pub.drawOffer ?? null,
            canOffer: pub.status === 'active' && pub.drawOffer !== mySide && game.ply - (pub.drawAsked?.[mySide] ?? -DRAW_WAIT) >= DRAW_WAIT,
            offer: () => send({ type: 'offerDraw' }),
            answer: (accept) => send({ type: 'answerDraw', accept }),
          }
        : undefined,
    rematch:
      mySide && pub?.status === 'finished'
        ? {
            asked: !!pub.rematch?.includes(mySide),
            opponentAsked: !!pub.rematch?.some((x) => x !== mySide),
            ask: () => {
              setError(null);
              call('rematch', { gameId }).catch((e) => setError(errorText(s, errorCode(e))));
            },
          }
        : undefined,
    gone,
    cancel:
      mySide && (pub?.status === 'waiting' || pub?.status === 'setup')
        ? () => {
            setError(null);
            call('cancelGame', { gameId }).catch((e) => setError(errorText(s, errorCode(e))));
          }
        : undefined,
    claimTimeout: () => {
      if (!pub) return;
      call('play', { gameId, version: pub.version, action: { type: 'claimTimeout' } }).catch(() => {});
    },
  };
}
