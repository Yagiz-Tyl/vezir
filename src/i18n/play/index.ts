// Bota karşı oyun ve bulmaca metinleri: dil başına tablo.
import type { Lang } from '../types.ts';
import type { PlayMessages } from './types.ts';
import { tr } from './tr.ts';
import { en } from './en.ts';
import { de } from './de.ts';
import { fr } from './fr.ts';
import { es } from './es.ts';
import { it } from './it.ts';
import { pt } from './pt.ts';
import { nl } from './nl.ts';
import { pl } from './pl.ts';
import { ru } from './ru.ts';
import { zh } from './zh.ts';
import { ja } from './ja.ts';

export type { PlayMessages } from './types.ts';
export { THEME_KEYS, type ThemeKey } from './types.ts';

export const PLAY: Record<Lang, PlayMessages> = { tr, en, de, fr, es, it, pt, nl, pl, ru, zh, ja };
