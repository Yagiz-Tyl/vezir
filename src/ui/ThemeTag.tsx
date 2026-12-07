// Bulmaca tema etiketi: kategori rengi + küçük simge. "big" büyük başlık biçimidir.
import type { ThemeView } from './puzzleThemes.ts';

function Glyph({ cat }: { cat: ThemeView['cat'] }) {
  const common = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (cat) {
    case 'mate':
      return (
        <svg {...common}>
          <path d="M12 3v5M9.5 5.5h5M6 21h12M7.5 21l1-8h7l1 8M8 13c-2-4 1-6 4-6s6 2 4 6" />
        </svg>
      );
    case 'tactic':
      return (
        <svg {...common}>
          <path d="M5 19 19 5M13 5h6v6M5 5l5 5M14 14l5 5M19 15v4h-4" />
        </svg>
      );
    case 'attack':
      return (
        <svg {...common}>
          <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
        </svg>
      );
    case 'defense':
      return (
        <svg {...common}>
          <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
        </svg>
      );
    case 'endgame':
      return (
        <svg {...common}>
          <path d="M8 21h8M9 21l1-6h4l1 6M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM9.5 12.5h5" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M4 12h16M12 4v16" />
        </svg>
      );
  }
}

export function ThemeTag({ theme, label, big = false }: { theme: ThemeView; label: string; big?: boolean }) {
  return (
    <span className={`ptag cat-${theme.cat}${big ? ' big' : ''}`} data-testid="theme-tag">
      <Glyph cat={theme.cat} />
      {label}
    </span>
  );
}
