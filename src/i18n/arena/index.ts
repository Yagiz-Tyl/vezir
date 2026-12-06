// Yeni arayüz metinleri: dil başına tablo.
import type { Lang } from '../types.ts';
import type { ArenaMessages } from './types.ts';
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

export type { ArenaMessages, BotKey, LineEvent, TcGroup } from './types.ts';
export { BOT_IDS, LINE_EVENTS } from './types.ts';

export const ARENA: Record<Lang, ArenaMessages> = { tr, en, de, fr, es, it, pt, nl, pl, ru, zh, ja };
