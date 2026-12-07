// Ayarların saf kısmı (React'ten bağımsız; testlenebilir): türler, varsayılanlar, doğrulama, depolama.
import type { Strength } from '../engine/manager.ts';
import { isLang, type Lang } from '../i18n/index.ts';

import { isBoardTheme, isPieceSet, type BoardTheme, type PieceSet } from '../ui/cosmetics.ts';
export type { BoardTheme, PieceSet } from '../ui/cosmetics.ts';

export interface Settings {
  /** Arayüz ve koç dili; 'auto' = cihaz dili (desteklenmiyorsa İngilizce) */
  lang: Lang | 'auto';
  strength: Strength;
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  arrows: boolean;
  /** Açılış kitabını kullan (bilinen açılışlarda motor yerine kitap hamlesi) */
  book: boolean;
  /** Her yeni oyunda farklı açılış (kapalıysa kitabın en yaygın hamlesi) */
  variety: boolean;
  coords: boolean;
  sound: boolean;
  haptics: boolean;
  apiKey: string;
  /** Anahtar bu cihazda kalıcı saklansın mı? Kapalıysa yalnızca bu oturum (sekme kapanınca silinir). */
  rememberKey: boolean;
  model: string;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'auto',
  strength: 'balanced',
  boardTheme: 'arduvaz',
  pieceSet: 'klasik',
  arrows: true,
  book: true,
  variety: true,
  coords: true,
  sound: true,
  haptics: true,
  apiKey: '',
  rememberKey: false,
  model: 'claude-haiku-5-5',
};

const KEY = 'chess-vision/settings/v1';
/** API anahtarı ayarlardan ayrı tutulur: rememberKey açıksa localStorage, değilse sessionStorage. */
const API_KEY = 'chess-vision/apikey';

const STRENGTHS: readonly Strength[] = ['fast', 'balanced', 'deep'];
const BOOL_KEYS = ['arrows', 'book', 'variety', 'coords', 'sound', 'haptics', 'rememberKey'] as const;
const MODEL_RE = /^[a-z0-9][a-z0-9.\-]{0,63}$/;
const KEY_RE = /^[\x21-\x7e]{1,256}$/; // yazdırılabilir ASCII, boşluksuz

/**
 * Depodan okunan ham veriyi doğrular: bilinmeyen alanlar atılır, türü/değeri hatalı olan alan varsayılana döner.
 * (Depo, kullanıcı ya da eklentiler tarafından değiştirilebilir; içine ne yazıldığına güvenilmez.)
 */
export function sanitizeSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  // Yalnızca nesnenin kendi alanları okunur (prototipten miras gelen değerlere güvenilmez)
  const src = raw as Record<string, unknown>;
  const r: Record<string, unknown> = {};
  for (const k of Object.keys(src)) r[k] = src[k];
  if (r.lang === 'auto' || isLang(r.lang)) out.lang = r.lang as Lang | 'auto';
  if (typeof r.strength === 'string' && (STRENGTHS as readonly string[]).includes(r.strength)) out.strength = r.strength as Strength;
  if (isBoardTheme(r.boardTheme)) out.boardTheme = r.boardTheme;
  if (isPieceSet(r.pieceSet)) out.pieceSet = r.pieceSet;
  for (const k of BOOL_KEYS) if (typeof r[k] === 'boolean') out[k] = r[k] as boolean;
  if (typeof r.model === 'string' && MODEL_RE.test(r.model)) out.model = r.model;
  if (typeof r.apiKey === 'string' && KEY_RE.test(r.apiKey)) out.apiKey = r.apiKey;
  return out;
}

function store(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? localStorage : sessionStorage;
  } catch {
    return null; // depolama kapalı (gizli mod vb.)
  }
}

export function loadSettings(): Settings {
  let raw: unknown = null;
  try {
    const txt = store('local')?.getItem(KEY);
    raw = txt ? JSON.parse(txt) : null;
  } catch {
    raw = null;
  }
  const s = sanitizeSettings(raw);
  // Eski sürüm anahtarı ayarların içinde kalıcı saklıyordu: kullanıcı kaybetmesin diye "hatırla" açık taşınır.
  if (s.apiKey) s.rememberKey = true;
  else {
    const k = store(s.rememberKey ? 'local' : 'session')?.getItem(API_KEY) ?? '';
    if (KEY_RE.test(k)) s.apiKey = k;
  }
  return s;
}

export function saveSettings(s: Settings): void {
  const { apiKey, ...rest } = s;
  try {
    store('local')?.setItem(KEY, JSON.stringify(rest)); // anahtar ayarların içine yazılmaz
  } catch {
    /* depolama kapalı olabilir */
  }
  const keep = s.rememberKey ? store('local') : store('session');
  const drop = s.rememberKey ? store('session') : store('local');
  try {
    drop?.removeItem(API_KEY);
    if (apiKey) keep?.setItem(API_KEY, apiKey);
    else keep?.removeItem(API_KEY);
  } catch {
    /* yok say */
  }
}

