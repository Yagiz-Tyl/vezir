// Çoklu dil kaydı: desteklenen diller, cihaz dilinden seçim, mesaj tabloları, açılış adları.
import type { AllMessages, Lang, Messages } from './types.ts';
import { PLAY } from './play/index.ts';
import { ARENA } from './arena/index.ts';
import { tr } from './langs/tr.ts';
import { en } from './langs/en.ts';
import { de } from './langs/de.ts';
import { fr } from './langs/fr.ts';
import { es } from './langs/es.ts';
import { it } from './langs/it.ts';
import { pt } from './langs/pt.ts';
import { nl } from './langs/nl.ts';
import { pl } from './langs/pl.ts';
import { ru } from './langs/ru.ts';
import { zh } from './langs/zh.ts';
import { ja } from './langs/ja.ts';
import { OPENING_EN } from './openings.ts';

export type { AllMessages, CoachMessages, Lang, Messages, UiMessages } from './types.ts';
export type { PlayMessages } from './play/types.ts';
export type { ArenaMessages } from './arena/types.ts';

export interface LangInfo {
  id: Lang;
  /** Dilin kendi adı (dil seçicide gösterilir) */
  native: string;
  /** İngilizce adı (LLM'e çıktı dili olarak verilir) */
  english: string;
  /** BCP 47 etiketi (<html lang>) */
  tag: string;
}

export const LANGS: readonly LangInfo[] = [
  { id: 'tr', native: 'Türkçe', english: 'Turkish', tag: 'tr' },
  { id: 'en', native: 'English', english: 'English', tag: 'en' },
  { id: 'de', native: 'Deutsch', english: 'German', tag: 'de' },
  { id: 'fr', native: 'Français', english: 'French', tag: 'fr' },
  { id: 'es', native: 'Español', english: 'Spanish', tag: 'es' },
  { id: 'it', native: 'Italiano', english: 'Italian', tag: 'it' },
  { id: 'pt', native: 'Português', english: 'Portuguese', tag: 'pt' },
  { id: 'nl', native: 'Nederlands', english: 'Dutch', tag: 'nl' },
  { id: 'pl', native: 'Polski', english: 'Polish', tag: 'pl' },
  { id: 'ru', native: 'Русский', english: 'Russian', tag: 'ru' },
  { id: 'zh', native: '简体中文', english: 'Simplified Chinese', tag: 'zh-Hans' },
  { id: 'ja', native: '日本語', english: 'Japanese', tag: 'ja' },
];

const BASE: Record<Lang, Messages> = { tr, en, de, fr, es, it, pt, nl, pl, ru, zh, ja };
const TABLE = Object.fromEntries(
  (Object.keys(BASE) as Lang[]).map((l) => [l, { ...BASE[l], play: PLAY[l], arena: ARENA[l] }]),
) as Record<Lang, AllMessages>;

export const DEFAULT_LANG: Lang = 'tr';
/** Cihaz dili desteklenmiyorsa kullanılan dil */
export const FALLBACK_LANG: Lang = 'en';

export function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(TABLE, v);
}

export function messages(lang: Lang = DEFAULT_LANG): AllMessages {
  return TABLE[lang] ?? TABLE[DEFAULT_LANG];
}

export function langInfo(lang: Lang): LangInfo {
  return LANGS.find((l) => l.id === lang) ?? LANGS[0];
}

/** Tarayıcı dil listesinden (navigator.languages) ilk desteklenen dili seçer; yoksa İngilizce. */
export function detectLang(prefs: readonly string[] | undefined | null): Lang {
  for (const p of prefs ?? []) {
    const base = String(p).toLowerCase().split(/[-_]/)[0];
    if (isLang(base)) return base;
  }
  return FALLBACK_LANG;
}

/** Ayardaki dil ('auto' ya da dil kodu) → kullanılacak dil. */
export function resolveLang(setting: Lang | 'auto', prefs?: readonly string[] | null): Lang {
  if (setting !== 'auto') return setting;
  if (prefs === undefined && typeof navigator !== 'undefined') {
    prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  }
  return detectLang(prefs);
}

/** Kitaptaki (Türkçe) açılış adını seçili dile çevirir: Türkçe dışındaki dillerde uluslararası ad. */
export function openingName(trName: string, lang: Lang): string {
  return lang === 'tr' ? trName : (OPENING_EN[trName] ?? trName);
}
