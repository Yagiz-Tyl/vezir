// Gelişmiş ayarlar: motor gücü, tahta teması, FEN, ses/titreşim, isteğe bağlı AI koç anahtarı.
import { useEffect, useState } from 'react';
import type { EngineStatus, Strength } from '../engine/manager.ts';
import type { Settings } from '../state/settings.ts';
import { IconCopy } from './icons.tsx';
import { Sheet } from './Sheet.tsx';
import { LANGS, type Lang } from '../i18n/index.ts';
import { useArenaT, useT } from '../i18n/react.tsx';
import { BOARDS, isUnlocked, PIECES } from './cosmetics.ts';
import { useUnlockContext } from '../state/useProgress.ts';
import { PieceSvg } from './pieces.tsx';
import { KNIGHT } from '../chess/types.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  update: (p: Partial<Settings>) => void;
  engine: EngineStatus | null;
  engineError: string | null;
  fen: string;
  /** Hata metni ya da başarıda null döner. Verilmezse FEN bölümü gizlenir (bota karşı oyun, bulmaca). */
  onLoadFen?: (fen: string) => string | null;
}

const STRENGTHS: Strength[] = ['fast', 'balanced', 'deep'];

function Toggle({ label, on, onChange, testid }: { label: string; on: boolean; onChange: (v: boolean) => void; testid: string }) {
  return (
    <button className="toggle-row" role="switch" aria-checked={on} onClick={() => onChange(!on)} data-testid={testid}>
      <span>{label}</span>
      <span className={`switch${on ? ' on' : ''}`}>
        <i />
      </span>
    </button>
  );
}

export function SettingsSheet(p: Props) {
  const t = useT();
  const A = useArenaT();
  const unlockCtx = useUnlockContext();
  const [fenText, setFenText] = useState(p.fen);
  const [fenMsg, setFenMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (p.open) {
      setFenText(p.fen);
      setFenMsg(null);
    }
  }, [p.open, p.fen]);

  const load = () => {
    const err = p.onLoadFen?.(fenText.trim()) ?? null;
    setFenMsg(err ? { ok: false, text: err } : { ok: true, text: t.fenLoaded });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.fen);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setFenMsg({ ok: false, text: t.copyFailed });
    }
  };

  return (
    <Sheet title={t.settings} open={p.open} onClose={p.onClose}>
      <section className="set-group">
        <h3>{t.language}</h3>
        <select
          className="text-input"
          value={p.settings.lang}
          onChange={(e) => p.update({ lang: e.target.value as Lang | 'auto' })}
          aria-label={t.language}
          data-testid="lang-select"
        >
          <option value="auto">{t.languageAuto}</option>
          {LANGS.map((l) => (
            <option key={l.id} value={l.id} lang={l.tag}>
              {l.native}
            </option>
          ))}
        </select>
      </section>

      <section className="set-group">
        <h3>{t.depthTitle}</h3>
        <div className="seg wide" role="group" aria-label={t.depthTitle}>
          {STRENGTHS.map((s) => (
            <button key={s} className={p.settings.strength === s ? 'on' : ''} onClick={() => p.update({ strength: s })} data-testid={`strength-${s}`}>
              {t.strengths[s]}
            </button>
          ))}
        </div>
        <p className="muted small">{t.depthNote}</p>
        {(!p.engine || p.engine.kind !== 'builtin' || p.engine.noteKey) && (
        <p className="muted small">
          {p.engine
            ? t.engineLine(
                p.engine.kind === 'builtin' ? t.engineBuiltin : p.engine.label,
                p.engine.noteKey === 'sfFailed' ? t.engineNoteSfFailed : p.engine.noteKey === 'sfTimeout' ? t.engineNoteSfTimeout : (p.engine.note ?? ''),
              )
            : p.engineError
              ? t.engineFailed(p.engineError)
              : `${t.enginePreparing}…`}
        </p>
        )}
      </section>

      <section className="set-group">
        <h3>{t.boardTitle}</h3>
        <div className="themes" role="group" aria-label={t.boardTheme}>
          {BOARDS.filter((th) => isUnlocked(th.unlock, unlockCtx)).map((th) => (
            <button key={th.id} className={`theme${p.settings.boardTheme === th.id ? ' on' : ''}`} onClick={() => p.update({ boardTheme: th.id })} aria-pressed={p.settings.boardTheme === th.id} data-testid={`theme-${th.id}`}>
              <span className="swatch" style={{ background: `linear-gradient(135deg, ${th.light} 50%, ${th.dark} 50%)` }} />
              {A.treasury.boardNames[th.id]}
            </button>
          ))}
        </div>
        <h4 className="set-sub">{A.treasury.pieces}</h4>
        <div className="themes" role="group" aria-label={A.treasury.pieces}>
          {PIECES.filter((ps) => isUnlocked(ps.unlock, unlockCtx)).map((ps) => (
            <button key={ps.id} className={`theme${p.settings.pieceSet === ps.id ? ' on' : ''}`} onClick={() => p.update({ pieceSet: ps.id })} aria-pressed={p.settings.pieceSet === ps.id} data-testid={`pieces-${ps.id}`}>
              <span className="swatch piece-swatch" data-pieces={ps.id}>
                <PieceSvg code={KNIGHT} shape={ps.shape} />
              </span>
              {A.treasury.pieceNames[ps.id]}
            </button>
          ))}
        </div>
        <Toggle label={t.tgArrows} on={p.settings.arrows} onChange={(v) => p.update({ arrows: v })} testid="tg-arrows" />
        <Toggle label={t.tgBook} on={p.settings.book} onChange={(v) => p.update({ book: v })} testid="tg-book" />
        <Toggle label={t.tgVariety} on={p.settings.variety} onChange={(v) => p.update({ variety: v })} testid="tg-variety" />
        <Toggle label={t.tgCoords} on={p.settings.coords} onChange={(v) => p.update({ coords: v })} testid="tg-coords" />
        <Toggle label={t.tgSound} on={p.settings.sound} onChange={(v) => p.update({ sound: v })} testid="tg-sound" />
        <Toggle label={t.tgHaptics} on={p.settings.haptics} onChange={(v) => p.update({ haptics: v })} testid="tg-haptics" />
      </section>

      {p.onLoadFen && (
      <section className="set-group">
        <h3>{t.fenTitle}</h3>
        <textarea
          className="fen-input"
          value={fenText}
          onChange={(e) => setFenText(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          rows={3}
          aria-label="FEN"
          data-testid="fen-input"
        />
        <div className="row-gap">
          <button className="btn" onClick={load} data-testid="fen-load">{t.load}</button>
          <button className="btn ghost" onClick={copy} data-testid="fen-copy">
            <IconCopy /> {copied ? t.copied : t.copy}
          </button>
        </div>
        {fenMsg && (
          <p className={fenMsg.ok ? 'form-ok' : 'form-error'} role="status" data-testid="fen-msg">
            {fenMsg.text}
          </p>
        )}
      </section>
      )}

      <section className="set-group">
        <h3>{t.aiTitle}</h3>
        <p className="muted small">{t.aiIntro}</p>
        <input
          className="text-input"
          type="password"
          placeholder={t.apiKeyPlaceholder}
          value={p.settings.apiKey}
          onChange={(e) => p.update({ apiKey: e.target.value.trim() })}
          autoComplete="off"
          aria-label={t.apiKeyAria}
          data-testid="api-key"
        />
        <input className="text-input" type="text" placeholder="Model" value={p.settings.model} onChange={(e) => p.update({ model: e.target.value.trim() })} aria-label="Model" />
        <Toggle label={t.rememberKey} on={p.settings.rememberKey} onChange={(v) => p.update({ rememberKey: v })} testid="tg-remember-key" />
        {p.settings.apiKey && (
          <button className="btn ghost" onClick={() => p.update({ apiKey: '' })} data-testid="api-key-clear">
            {t.deleteKey}
          </button>
        )}
        <p className="muted small" data-testid="api-key-note">
          {p.settings.rememberKey ? t.keyPersistent : t.keySession} {t.keyPrivacy}
        </p>
      </section>

      <p className="muted small about">{t.about}</p>
    </Sheet>
  );
}
