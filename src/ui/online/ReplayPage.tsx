import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import type { GameState, Side } from '../../engine';
import { decodeState, type PublicGame } from '../../online/protocol';
import { fb } from '../../firebase/client';
import type { Lang } from '../i18n';
import type { IconSets } from '../PieceSvg';
import { ReplayView } from '../ReplayView';
import { clockLabel, type SheetMeta } from '../scoresheet';
import type { ProfileStrings } from './profileStrings';

interface Props {
  gameId: string;
  me: string;
  lang: Lang;
  iconSets: IconSets;
  p: ProfileStrings;
  onBack: () => void;
  onProfile: (uid: string) => void;
  /** The game has just ended: let the computer review it. */
  review?: boolean;
  onPlayFrom: (s: GameState, side: Side) => void;
}

export function ReplayPage({ gameId, me, lang, iconSets, p, onBack, onProfile, review, onPlayFrom }: Props) {
  const [pub, setPub] = useState<PublicGame | null | undefined>(undefined);

  useEffect(() => {
    getDoc(doc(fb().db, 'games', gameId))
      .then((snap) => setPub(snap.exists() ? (snap.data() as PublicGame) : null))
      .catch(() => setPub(null));
  }, [gameId]);

  const final = useMemo(() => (pub ? decodeState(pub.state) : null), [pub]);
  if (pub === undefined) return <div className="card">…</div>;
  if (!pub || !final) return <div className="card">{p.notFound}</div>;

  const meta: SheetMeta = {
    red: pub.players.red?.name ?? '—',
    green: pub.players.green?.name ?? '—',
    event: clockLabel(pub.clock.config, pub.rated, lang),
    date: pub.createdAt,
  };
  const playerName = (side: Side) => {
    const pl = pub.players[side];
    const d = pub.ratingDelta?.[side];
    return (
      <>
        {pl ? (
          <button className="linkish light" onClick={() => onProfile(pl.uid)}>
            {pl.name}
          </button>
        ) : (
          '—'
        )}{' '}
        <span className="prating">{pl?.rating}</span>
        {d !== undefined && <span className={`pdelta ${d >= 0 ? 'up' : 'down'}`}> {d >= 0 ? `+${d}` : d}</span>}
      </>
    );
  };

  return (
    <ReplayView
      final={final}
      result={pub.result ?? final.result}
      meta={meta}
      lang={lang}
      iconSets={iconSets}
      initialFlip={pub.players.green?.uid === me}
      backLabel={p.back}
      onBack={onBack}
      playerName={playerName}
      mine={pub.players.red?.uid === me ? 'red' : pub.players.green?.uid === me ? 'green' : undefined}
      live={pub.status !== 'finished'}
      review={review}
      onPlayFrom={onPlayFrom}
    />
  );
}
