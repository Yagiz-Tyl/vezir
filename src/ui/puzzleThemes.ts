// Bulmaca temalarının görünümü: her temanın bir kategorisi (renk + simge) ve gösterim önceliği.
import { THEME_KEYS, type ThemeKey } from '../i18n/play/types.ts';

export type ThemeCat = 'mate' | 'tactic' | 'attack' | 'defense' | 'endgame' | 'phase';

const CAT: Record<ThemeKey, ThemeCat> = {
  mateIn1: 'mate', mateIn2: 'mate', mateIn3: 'mate', mateIn4: 'mate', mateIn5: 'mate', backRankMate: 'mate', smotheredMate: 'mate',
  fork: 'tactic', pin: 'tactic', skewer: 'tactic', discoveredAttack: 'tactic', discoveredCheck: 'tactic', doubleCheck: 'tactic',
  deflection: 'tactic', attraction: 'tactic', clearance: 'tactic', interference: 'tactic', intermezzo: 'tactic',
  capturingDefender: 'tactic', xRayAttack: 'tactic', hangingPiece: 'tactic', trappedPiece: 'tactic',
  sacrifice: 'attack', exposedKing: 'attack', kingsideAttack: 'attack', queensideAttack: 'attack', advancedPawn: 'attack', promotion: 'attack',
  quietMove: 'defense', defensiveMove: 'defense', zugzwang: 'defense',
  endgame: 'endgame', pawnEndgame: 'endgame', rookEndgame: 'endgame', bishopEndgame: 'endgame', knightEndgame: 'endgame', queenEndgame: 'endgame',
  opening: 'phase', middlegame: 'phase',
};

/** Bir bulmacayı en iyi anlatan tema önce gelir: motif > mat > saldırı/savunma > oyun sonu türü > evre. */
const PRIORITY: readonly ThemeKey[] = [
  'smotheredMate', 'backRankMate', 'doubleCheck', 'discoveredCheck', 'discoveredAttack', 'fork', 'skewer', 'pin', 'xRayAttack',
  'deflection', 'attraction', 'clearance', 'interference', 'intermezzo', 'capturingDefender', 'trappedPiece', 'zugzwang', 'quietMove',
  'sacrifice', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'promotion', 'advancedPawn', 'hangingPiece', 'defensiveMove',
  'exposedKing', 'kingsideAttack', 'queensideAttack', 'pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame',
  'endgame', 'opening', 'middlegame',
];

export interface ThemeView {
  key: ThemeKey;
  cat: ThemeCat;
}

const KNOWN = new Set<string>(THEME_KEYS);

export function themeView(key: ThemeKey): ThemeView {
  return { key, cat: CAT[key] };
}

/** Bulmacanın temalarından gösterilecekleri (öncelik sırasıyla). */
export function puzzleThemes(themes: readonly string[], max = 3): ThemeView[] {
  const set = new Set(themes.filter((t) => KNOWN.has(t)));
  return PRIORITY.filter((k) => set.has(k)).slice(0, max).map(themeView);
}

export function puzzleThemeOf(themes: readonly string[]): ThemeView | null {
  return puzzleThemes(themes, 1)[0] ?? null;
}

/** Tema seçicide gösterilen temalar (alıştırma için yeterli bulmacası olanlar sonradan süzülür). */
export const PICKABLE: readonly ThemeKey[] = [
  'mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'sacrifice', 'deflection',
  'attraction', 'backRankMate', 'smotheredMate', 'hangingPiece', 'trappedPiece', 'quietMove', 'zugzwang', 'promotion',
  'advancedPawn', 'kingsideAttack', 'endgame', 'pawnEndgame', 'rookEndgame', 'queenEndgame', 'opening', 'middlegame',
];
