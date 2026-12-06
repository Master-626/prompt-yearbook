import type { CSSProperties } from 'react';
export function Icon({ name, size = 20, style }: { name: 'arrow' | 'left' | 'upload' | 'download' | 'close' | 'play' | 'pause' | 'book' | 'check' | 'settings' | 'shield' | 'plus'; size?: number; style?: CSSProperties }) {
  const paths = {
    arrow: <><path d="M4 12h15M13 5l7 7-7 7" /></>, left: <><path d="M20 12H5m6-7-7 7 7 7" /></>,
    upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5" /></>, download: <><path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4" /></>,
    close: <><path d="m6 6 12 12M6 18 18 6" /></>, play: <path d="m8 4 12 8-12 8z" />, pause: <><path d="M8 4v16M16 4v16" /></>,
    book: <><path d="M3 4h7l2 2 2-2h7v16h-7l-2 1-2-1H3zM12 6v15" /></>, check: <path d="m5 12 4 4L19 6" />,
    settings: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="8" cy="6" r="2" /><circle cx="16" cy="12" r="2" /><circle cx="10" cy="18" r="2" /></>,
    shield: <><path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z" /><path d="m8 12 3 3 5-6" /></>, plus: <path d="M12 4v16M4 12h16" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={style}>{paths[name]}</svg>;
}
