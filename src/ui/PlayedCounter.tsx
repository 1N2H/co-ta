import { useEffect } from 'react';
import { reportGames, useAiInfo } from './aiProfile';
import type { Lang } from './i18n';

/** Main page: how many games people have finished, everywhere (author's request). */
export function PlayedCounter({ lang }: { lang: Lang }) {
  const played = useAiInfo()?.played ?? 0;
  useEffect(() => void reportGames(), []);
  if (played === 0) return null;
  const n = played.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
  return (
    <p className="played-counter">
      ⚔️ <b>{n}</b> {lang === 'vi' ? 'ván đã được chơi' : played === 1 ? 'game played' : 'games played'}
    </p>
  );
}
