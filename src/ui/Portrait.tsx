// Bot portreleri: minyatür esintili, parametrik SVG (kemerli pencere içinde büst). Her botun başlığı, sakalı,
// kaftanı ve arka plan çinisi kadrodaki ayarlardan gelir; dosya indirmeden, çevrimdışı çizilir.
import { memo, useId, type ReactElement } from 'react';
import type { PortraitSpec } from '../bots/roster.ts';

const ARCH = 'M6 120 V50 C6 26 32 12 60 3 C88 12 114 26 114 50 V120 Z';

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amt < 0 ? c * amt : (255 - c) * amt))));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function headwear(p: PortraitSpec): { back: ReactElement | null; front: ReactElement } {
  const c = p.headColor;
  const a = p.headAccent;
  const dk = shade(c, -0.18);
  switch (p.head) {
    case 'takke':
      return {
        back: null,
        front: (
          <g>
            <path d="M42 50 C42 36 50 31 60 31 C70 31 78 36 78 50 Z" fill={c} />
            <path d="M42 50 H78" stroke={a} strokeWidth="4" />
            <circle cx="60" cy="31" r="2.6" fill={a} />
          </g>
        ),
      };
    case 'fes':
      return {
        back: null,
        front: (
          <g>
            <path d="M45 50 L48 28 H72 L75 50 Z" fill={c} />
            <path d="M60 28 C66 30 70 36 71 46" stroke="#1d1d1d" strokeWidth="1.6" fill="none" />
          </g>
        ),
      };
    case 'kalpak':
      return {
        back: null,
        front: (
          <g>
            <path d="M40 52 C38 34 48 24 60 24 C72 24 82 34 80 52 Z" fill={dk} />
            <path d="M47 33 C52 26 68 26 73 33 C68 30 52 30 47 33 Z" fill={c} />
            <path d="M40 52 C48 47 72 47 80 52" stroke={shade(dk, -0.25)} strokeWidth="3" fill="none" />
          </g>
        ),
      };
    case 'bork':
      return {
        back: <path d="M66 20 C84 22 92 40 90 66 L83 67 C83 46 78 34 68 30 Z" fill={dk} />,
        front: (
          <g>
            <path d="M43 50 L47 17 C53 12 63 12 68 18 L77 50 Z" fill={c} />
            <path d="M43 50 C52 46 68 46 77 50 L77 54 C68 50 52 50 43 54 Z" fill={a} />
            <path d="M54 47 L56 26 C58 23 62 23 64 26 L66 47 Z" fill={a} opacity="0.9" />
          </g>
        ),
      };
    case 'sarik':
      return {
        back: null,
        front: (
          <g>
            <path d="M36 50 C33 32 45 21 60 21 C75 21 87 32 84 50 C74 54 46 54 36 50 Z" fill={c} />
            <path d="M51 23 C53 15 57 13 60 13 C63 13 67 15 69 23 Z" fill={a} />
            <path d="M38 42 C50 36 70 31 82 34 M37 34 C50 28 66 25 78 27 M40 49 C54 44 70 40 84 43" stroke={dk} strokeWidth="1.6" fill="none" />
          </g>
        ),
      };
    case 'kavuk':
      return {
        back: null,
        front: (
          <g>
            <path d="M33 50 C30 30 42 17 60 17 C78 17 90 30 87 50 C75 55 45 55 33 50 Z" fill={c} />
            <path d="M50 19 C51 8 56 5 60 5 C64 5 69 8 70 19 Z" fill={a} />
            <path d="M34 40 Q60 31 86 40 M33 31 Q60 22 87 31 M37 48 Q60 41 83 48" stroke={dk} strokeWidth="1.5" fill="none" />
          </g>
        ),
      };
    case 'kallavi':
      return {
        back: null,
        front: (
          <g>
            <path d="M40 51 L36 14 C46 8 74 8 84 14 L80 51 C70 55 50 55 40 51 Z" fill={c} />
            <path d="M38 34 L82 20 L83 27 L39 41 Z" fill={a} />
            <path d="M37 22 C50 18 70 18 83 22" stroke={dk} strokeWidth="1.5" fill="none" />
          </g>
        ),
      };
    case 'hotoz':
      return {
        back: <path d="M68 30 C88 34 96 58 94 100 L76 100 C80 70 78 46 66 38 Z" fill={shade(a, 0.55)} opacity="0.85" />,
        front: (
          <g>
            <path d="M44 46 C42 30 48 17 58 14 C68 12 76 22 76 46 Z" fill={c} />
            <path d="M44 46 C52 42 68 42 76 46" stroke={a} strokeWidth="3.5" fill="none" />
            <circle cx="52" cy="28" r="2.2" fill={a} />
            <circle cx="60" cy="22" r="2.2" fill={a} />
            <circle cx="66" cy="32" r="2.2" fill={a} />
          </g>
        ),
      };
    case 'yasmak':
      return {
        back: <path d="M38 52 C34 30 46 24 60 24 C74 24 86 30 82 52 L88 96 H32 Z" fill={c} />,
        front: (
          <g>
            <path d="M41 50 C41 34 49 28 60 28 C71 28 79 34 79 50 C72 44 48 44 41 50 Z" fill={shade(c, 0.12)} />
            <path d="M41 50 C48 43 72 43 79 50" stroke={a} strokeWidth="2.4" fill="none" />
          </g>
        ),
      };
    case 'tac':
      return {
        back: <path d="M64 34 C88 36 98 60 96 104 L74 104 C80 72 76 50 62 40 Z" fill={shade(p.robe, 0.5)} opacity="0.8" />,
        front: (
          <g>
            <path d="M44 46 L42 30 L50 37 L55 25 L60 34 L65 25 L70 37 L78 30 L76 46 Z" fill={c} />
            <path d="M44 46 H76" stroke={shade(c, -0.3)} strokeWidth="2.2" />
            <circle cx="60" cy="40" r="3" fill={a} />
            <circle cx="50" cy="42" r="1.8" fill={a} />
            <circle cx="70" cy="42" r="1.8" fill={a} />
          </g>
        ),
      };
  }
}

function beard(p: PortraitSpec): ReactElement | null {
  const h = p.hair;
  switch (p.beard) {
    case 'none':
      return null;
    case 'mustache':
      return <path d="M50 73 C54 70 58 71 60 72.5 C62 71 66 70 70 73 C66 74.5 62 74 60 73.5 C58 74 54 74.5 50 73 Z" fill={h} />;
    case 'short':
      return (
        <g fill={h}>
          <path d="M44 66 C45 78 52 84 60 84 C68 84 75 78 76 66 C72 74 66 76 60 76 C54 76 48 74 44 66 Z" />
          <path d="M51 72.5 C55 70 58 71 60 72 C62 71 65 70 69 72.5 C65 73.5 62 73.5 60 73 C58 73.5 55 73.5 51 72.5 Z" />
        </g>
      );
    case 'full':
      return (
        <g fill={h}>
          <path d="M43 62 C42 80 50 92 60 92 C70 92 78 80 77 62 C73 74 67 77 60 77 C53 77 47 74 43 62 Z" />
          <path d="M50 72.5 C54 69.5 58 70.5 60 72 C62 70.5 66 69.5 70 72.5 C66 74 62 74 60 73.5 C58 74 54 74 50 72.5 Z" />
        </g>
      );
    case 'long':
      return (
        <g fill={h}>
          <path d="M43 62 C42 84 52 104 60 108 C68 104 78 84 77 62 C73 74 67 77 60 77 C53 77 47 74 43 62 Z" />
          <path d="M49 72.5 C54 69.5 58 70.5 60 72 C62 70.5 66 69.5 71 72.5 C66 74.5 62 74 60 73.5 C58 74 54 74.5 49 72.5 Z" />
        </g>
      );
  }
}

/** Kemerli pencere içinde bot büstü. `size` piksel olarak genişliktir. */
export const Portrait = memo(function Portrait({ spec, size = 96, beaten = false }: { spec: PortraitSpec; size?: number; beaten?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const clip = `pc${uid}`;
  const pat = `pp${uid}`;
  const tileLight = shade(spec.tile, 0.22);
  const skinDk = shade(spec.skin, -0.12);
  const hw = headwear(spec);
  const female = spec.head === 'hotoz' || spec.head === 'tac' || spec.head === 'yasmak';
  return (
    <svg className={`portrait${beaten ? ' beaten' : ''}`} viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}>
          <path d={ARCH} />
        </clipPath>
        <pattern id={pat} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M10 1 L12.6 7.4 L19 10 L12.6 12.6 L10 19 L7.4 12.6 L1 10 L7.4 7.4 Z" fill={tileLight} opacity="0.45" />
        </pattern>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="120" height="120" fill={spec.tile} />
        <rect width="120" height="120" fill={`url(#${pat})`} />
        {hw.back}
        {/* omuzlar ve kaftan */}
        <path d="M12 122 C14 98 33 87 60 87 C87 87 106 98 108 122 Z" fill={spec.robe} />
        <path d="M60 87 L49 122 M60 87 L71 122" stroke={spec.trim} strokeWidth="5" fill="none" />
        <path d="M44 88 C50 96 70 96 76 88" stroke={shade(spec.robe, -0.25)} strokeWidth="3" fill="none" />
        {spec.fur && (
          <path d="M18 112 C20 96 34 88 48 87 L54 100 L46 122 H14 Z M102 112 C100 96 86 88 72 87 L66 100 L74 122 H106 Z" fill={spec.fur} />
        )}
        {/* boyun ve baş */}
        <path d="M52 76 H68 V91 C64 94 56 94 52 91 Z" fill={skinDk} />
        {female && spec.head !== 'yasmak' && <path d="M41.5 52 C38.5 64 39.5 74 44 79 L76 79 C80.5 74 81.5 64 78.5 52 Z" fill={spec.hair} />}
        <ellipse cx="42.5" cy="63" rx="3.4" ry="5" fill={skinDk} />
        <ellipse cx="77.5" cy="63" rx="3.4" ry="5" fill={skinDk} />
        <ellipse cx="60" cy="62" rx="17.5" ry="20.5" fill={spec.skin} />
        {/* yüz: minyatür üslubunda badem gözler */}
        <path d="M49.5 58.5 Q53.5 55.5 57 58.2" stroke={spec.hair} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M63 58.2 Q66.5 55.5 70.5 58.5" stroke={spec.hair} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M50 62.5 Q53.5 60 57 62.5 Q53.5 64.3 50 62.5 Z" fill="#fbf6ea" />
        <path d="M63 62.5 Q66.5 60 70 62.5 Q66.5 64.3 63 62.5 Z" fill="#fbf6ea" />
        <circle cx="53.6" cy="62.4" r="1.45" fill="#1b130e" />
        <circle cx="66.4" cy="62.4" r="1.45" fill="#1b130e" />
        <path d="M60 63 C59 67 58.4 68.6 60.6 69.2" stroke={skinDk} strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <path d="M56.5 76 Q60 77.6 63.5 76" stroke="#9a4a3c" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        {female && <circle cx="51" cy="70" r="2.6" fill="#e0868a" opacity="0.35" />}
        {female && <circle cx="69" cy="70" r="2.6" fill="#e0868a" opacity="0.35" />}
        {beard(spec)}
        {hw.front}
        {spec.plume && (
          <g>
            <path d="M60 28 C55 16 58 6 66 0 C66 8 65 16 63 27 Z" fill={spec.trim} />
            <path d="M61 26 C60 18 62 10 65 4" stroke={shade(spec.trim, -0.35)} strokeWidth="0.9" fill="none" />
            <circle cx="61.5" cy="29" r="3.2" fill={spec.headAccent === spec.trim ? '#c2304a' : spec.headAccent} stroke={spec.trim} strokeWidth="1.2" />
          </g>
        )}
      </g>
      <path d={ARCH} fill="none" stroke="var(--gold, #d9a441)" strokeWidth="3" />
    </svg>
  );
});
