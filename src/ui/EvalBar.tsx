// Değerlendirme çubuğu. Yatay: beyaz pay soldadır. Dikey (tahtanın yanında): beyaz pay alttadır (tahta çevrilince üstte).
import { memo } from 'react';
import { useT } from '../i18n/react.tsx';

interface Props {
  /** Beyaz perspektifi, santipiyon (mat için ±30000'e yakın) */
  cp: number | null;
  /** "+0.35", "M3" ... */
  label: string;
  thinking: boolean;
  vertical?: boolean;
  flipped?: boolean;
}

/** cp → 0..1 (beyazın payı). Lichess benzeri sigmoid. */
export function winShare(cp: number): number {
  if (Math.abs(cp) >= 29000) return cp > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-cp / 330));
}

export const EvalBar = memo(function EvalBar({ cp, label, thinking, vertical = false, flipped = false }: Props) {
  const t = useT();
  const share = cp === null ? 0.5 : winShare(cp);
  const whiteLeads = cp === null ? true : cp >= 0;
  const pct = `${(share * 100).toFixed(2)}%`;
  const fill = vertical ? { height: pct } : { width: pct };
  return (
    <div
      className={`evalbar${thinking ? ' thinking' : ''}${vertical ? ' vertical' : ''}${flipped ? ' flipped' : ''}`}
      data-testid="evalbar"
      role="img"
      aria-label={`${t.evaluation} ${label}`}
    >
      <div className="evalbar-track">
        <div className="evalbar-white" style={fill} />
        <div className="evalbar-mid" />
      </div>
      <span className={`evalbar-label ${whiteLeads ? 'on-white' : 'on-black'}`} data-testid="evallabel">
        {cp === null ? '—' : label}
      </span>
    </div>
  );
});
