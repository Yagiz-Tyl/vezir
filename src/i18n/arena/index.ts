// Yeni arayüz metinleri: dil başına tablo.
import type { Lang } from '../types.ts';
import type { ArenaMessages } from './types.ts';
import { tr } from './tr.ts';
import { en } from './en.ts';

export type { ArenaMessages, BotKey, LineEvent, TcGroup } from './types.ts';
export { BOT_IDS, LINE_EVENTS } from './types.ts';

export const ARENA: Record<Lang, ArenaMessages> = { tr, en, de: en, fr: en, es: en, it: en, pt: en, nl: en, pl: en, ru: en, zh: en, ja: en };
