import {
  checkOffer,
  checkPlacements,
  livesOf,
  livesLeft,
  piecesForTile,
  other,
  pendingPool,
  requiredLives,
  resurrectPool,
  type GameState,
  type Piece,
  type PieceType,
  type Placement,
  type Side,
} from '../engine';
import { IconDefs, PieceSvg, lookOf, type IconSets } from './PieceSvg';
import type { Strings } from './i18n';

export interface SacUi {
  offer: Set<number> | null;
  oppMode: 'pieces' | 'tiles' | null;
  oppPick: number[];
  placements: Placement[];
  active: number | null;
}

export const emptySacUi = (): SacUi => ({ offer: null, oppMode: null, oppPick: [], placements: [], active: null });

interface Props {
  t: Strings;
  names: Record<PieceType | 'R', string>;
  sets: IconSets;
  game: GameState;
  ui: SacUi;
  setUi: (u: SacUi) => void;
  /** The side whose decision it is can be operated from this screen. */
  humanActs: boolean;
  sideName: (s: Side) => string;
  onStart: (ids: number[]) => void;
  onChoosePieces: (ids: number[]) => void;
  onChooseTile: (tile: number) => void;
  onPlace: (piece: number) => void;
  onComplete: (p: Placement[]) => void;
}

function PieceButton({ p, sets, on, onClick, label }: { p: Piece; sets: IconSets; on: boolean; onClick: () => void; label: string }) {
  const side = p.diedAs ?? p.side;
  return (
    <button className={`pool-piece ${on ? 'on' : ''}`} onClick={onClick} title={label}>
      <svg viewBox="-0.5 -0.5 1 1">
        <IconDefs set={sets[side]} />
        <PieceSvg look={{ ...lookOf(p, true, false), side }} set={sets[side]} />
      </svg>
      <small>{livesOf(p.type)}</small>
    </button>
  );
}

export function SacrificeBar({ t, names, sets, game, ui, setUi, humanActs, sideName, onStart, onChoosePieces, onChooseTile, onPlace, onComplete }: Props) {
  const pend = game.pending;
  const nameOf = (p: Piece) => names[p.type === 'T' && p.ranger && p.revealed ? 'R' : p.type];

  // 1. Choosing the offer
  if (!pend && ui.offer) {
    const ids = [...ui.offer];
    const lives = ids.reduce((a, id) => a + livesOf(game.pieces[id].type), 0);
    const err = ids.length ? checkOffer(game, ids) : 'need-kite-or-pigeon';
    const back = ids.length ? Math.max(0, lives - 1) : 0;
    const pool = resurrectPool(game, game.turn, ids.map((id) => game.pieces[id].type));
    return (
      <div className="panel sac-panel">
        <div>
          <b>{t.sacrifice}</b>
          <div className="muted">{t.sacOfferHint}</div>
          <div>{t.sacLives(lives, back)}</div>
          {err && ids.length > 0 && <div className="warn">{t.sacErrors[err]}</div>}
          {pool.length > 0 && <div className="muted small">{t.sacCanReturn}</div>}
          {pool.length > 0 && (
            <div className="pool">
              {pool.map((p) => (
                <PieceButton key={p.id} p={p} sets={sets} on={false} onClick={() => {}} label={nameOf(p)} />
              ))}
            </div>
          )}
        </div>
        <button onClick={() => setUi({ ...ui, offer: null })}>{t.cancel}</button>
        <button className="primary" disabled={!!err} onClick={() => onStart(ids)}>
          {t.sacConfirm}
        </button>
      </div>
    );
  }
  if (!pend) return null;

  const pool = pendingPool(game);
  const opp = other(pend.side);

  // 2. Opponent's choice
  if (pend.stage === 'opponent') {
    if (!humanActs)
      return (
        <div className="panel sac-panel">
          <b>{t.sacWaitBot}</b>
        </div>
      );
    const need = requiredLives(game);
    const title = t.sacOppTitle(sideName(opp), sideName(pend.side), pend.target);
    if (!ui.oppMode && pend.mode !== 'tiles')
      return (
        <div className="panel sac-panel">
          <b>{title}</b>
          <button className="primary" onClick={() => setUi({ ...ui, oppMode: 'pieces', oppPick: [] })}>
            {t.sacPickPieces}
          </button>
          <button className="primary" onClick={() => setUi({ ...ui, oppMode: 'tiles', oppPick: [] })}>
            {t.sacPickTiles}
          </button>
        </div>
      );
    if (ui.oppMode === 'pieces') {
      const sum = ui.oppPick.reduce((a, id) => a + livesOf(game.pieces[id].type), 0);
      return (
        <div className="panel sac-panel">
          <div>
            <b>{title}</b>
            <div className="muted">{t.sacPiecesHint(need)}</div>
            <div className="pool">
              {pool.map((p) => (
                <PieceButton
                  key={p.id}
                  p={p}
                  sets={sets}
                  label={nameOf(p)}
                  on={ui.oppPick.includes(p.id)}
                  onClick={() =>
                    setUi({
                      ...ui,
                      oppPick: ui.oppPick.includes(p.id) ? ui.oppPick.filter((x) => x !== p.id) : [...ui.oppPick, p.id],
                    })
                  }
                />
              ))}
            </div>
            <div>{t.sacChosen(sum, need)}</div>
          </div>
          <button onClick={() => setUi({ ...ui, oppMode: null, oppPick: [] })}>{t.sacBack}</button>
          <button className="primary" disabled={sum !== need} onClick={() => onChoosePieces(ui.oppPick)}>
            {t.sacConfirmChoice}
          </button>
        </div>
      );
    }
    // Tiles mode: one tile at a time, the sacrificing player answers each with a piece.
    return (
      <div className="panel sac-panel">
        <div>
          <b>{title}</b>
          <div className="muted">{t.sacTilesHint}</div>
          <div>{t.sacLeft(livesLeft(game))}</div>
        </div>
        {pend.mode !== 'tiles' && <button onClick={() => setUi({ ...ui, oppMode: null, oppPick: [] })}>{t.sacBack}</button>}
        <button className="primary" disabled={ui.oppPick.length !== 1} onClick={() => onChooseTile(ui.oppPick[0])}>
          {t.sacConfirmChoice}
        </button>
      </div>
    );
  }

  // 3. Sacrificing player
  if (pend.mode === 'tiles') {
    const tile = pend.tiles[pend.tiles.length - 1];
    const options = piecesForTile(game, tile);
    return (
      <div className="panel sac-panel">
        <div>
          <b>{t.sacPlaceTitle(sideName(pend.side))}</b>
          <div className="muted">{t.sacPlaceOne}</div>
          <div>{t.sacLeft(livesLeft(game))}</div>
          <div className="pool">
            {options.map((p) => (
              <PieceButton key={p.id} p={p} sets={sets} label={nameOf(p)} on={ui.active === p.id} onClick={() => setUi({ ...ui, active: ui.active === p.id ? null : p.id })} />
            ))}
          </div>
        </div>
        <button className="primary" disabled={!humanActs || ui.active === null} onClick={() => ui.active !== null && onPlace(ui.active)}>
          {t.sacConfirmChoice}
        </button>
      </div>
    );
  }
  // Mode 'pieces': place all the pieces the opponent chose.
  const placed = new Set(ui.placements.map((x) => x.piece));
  const ok = checkPlacements(game, ui.placements) === null;
  return (
    <div className="panel sac-panel">
      <div>
        <b>{t.sacPlaceTitle(sideName(pend.side))}</b>
        <div className="muted">{t.sacPlaceHint}</div>
        <div className="pool">
          {pend.pieces.map((id) => game.pieces[id]).map((p) => (
            <PieceButton
              key={p.id}
              p={p}
              sets={sets}
              label={nameOf(p)}
              on={ui.active === p.id || placed.has(p.id)}
              onClick={() => {
                if (placed.has(p.id)) setUi({ ...ui, placements: ui.placements.filter((x) => x.piece !== p.id), active: null });
                else setUi({ ...ui, active: ui.active === p.id ? null : p.id });
              }}
            />
          ))}
        </div>
      </div>
      <button onClick={() => setUi({ ...ui, placements: [], active: null })}>{t.sacBack}</button>
      <button className="primary" disabled={!humanActs || !ok} onClick={() => onComplete(ui.placements)}>
        {t.sacConfirmChoice}
      </button>
    </div>
  );
}
