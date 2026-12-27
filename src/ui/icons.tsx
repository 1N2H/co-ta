/** The few signs of the app that are not words, drawn with the same thick line as the rest. */
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const SoundIcon = ({ on }: { on: boolean }) => (
  <svg className="sign" viewBox="0 0 24 24" width={22} height={22} aria-hidden="true">
    <path d="M3 9.5L7.5 9L12.5 4.5L12 19.5L7.5 15L3.5 14.8Z" fill="currentColor" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />
    <path d={on ? 'M16 8.5C18 10.5 18 13.5 16 15.5M19 5.5C22.4 9.4 22.4 14.8 18.8 18.6' : 'M16 9L21.5 15M21.5 9L16 15'} {...line} />
  </svg>
);

/** Turn the board around. */
export const TurnIcon = () => (
  <svg className="sign" viewBox="0 0 24 24" width={20} height={20} aria-hidden="true">
    <path d="M5 14.5C6 19.5 14 21.5 18 16.5C21 12.5 19 6 13.5 5C10.5 4.5 8 5.5 6 7.8M5.5 3L5.8 8.2L11 8.5" {...line} />
  </svg>
);
