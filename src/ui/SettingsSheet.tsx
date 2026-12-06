// Gelişmiş ayarlar: motor gücü, tahta teması, FEN, ses/titreşim, isteğe bağlı AI koç anahtarı.
import { useEffect, useState } from 'react';
import type { EngineStatus, Strength } from '../engine/manager.ts';
import { STRENGTH_LABEL } from '../engine/manager.ts';
import type { BoardTheme, Settings } from '../state/settings.ts';
import { IconCopy } from './icons.tsx';
import { Sheet } from './Sheet.tsx';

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

const THEMES: { id: BoardTheme; label: string; light: string; dark: string }[] = [
  { id: 'arduvaz', label: 'Arduvaz', light: '#D9D4C7', dark: '#667589' },
  { id: 'ahsap', label: 'Ahşap', light: '#EBD2A8', dark: '#A8734A' },
  { id: 'zumrut', label: 'Zümrüt', light: '#E8EFD8', dark: '#4F8F6B' },
];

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
    setFenMsg(err ? { ok: false, text: err } : { ok: true, text: 'Pozisyon yüklendi.' });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.fen);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setFenMsg({ ok: false, text: 'Panoya kopyalanamadı; metni elle seçip kopyalayabilirsin.' });
    }
  };

  return (
    <Sheet title="Ayarlar" open={p.open} onClose={p.onClose}>
      <section className="set-group">
        <h3>Analiz derinliği</h3>
        <div className="seg wide" role="group" aria-label="Analiz derinliği">
          {(Object.keys(STRENGTH_LABEL) as Strength[]).map((s) => (
            <button key={s} className={p.settings.strength === s ? 'on' : ''} onClick={() => p.update({ strength: s })} data-testid={`strength-${s}`}>
              {STRENGTH_LABEL[s]}
            </button>
          ))}
        </div>
        <p className="muted small">Dahili motorda düşünme süresi yaklaşık: Hızlı 1,5 sn · Dengeli 5 sn · Derin 20 sn (cihaz hızına göre ayarlanır). Uzun süre daha güçlü hamle demektir.</p>
        <p className="muted small">
          {p.engine
            ? `Motor: ${p.engine.label}.${p.engine.note ? ' ' + p.engine.note : ''}`
            : p.engineError
              ? `Motor başlatılamadı: ${p.engineError}`
              : 'Motor hazırlanıyor…'}
        </p>
      </section>

      <section className="set-group">
        <h3>Tahta</h3>
        <div className="themes" role="group" aria-label="Tahta teması">
          {THEMES.map((t) => (
            <button key={t.id} className={`theme${p.settings.boardTheme === t.id ? ' on' : ''}`} onClick={() => p.update({ boardTheme: t.id })} aria-pressed={p.settings.boardTheme === t.id} data-testid={`theme-${t.id}`}>
              <span className="swatch" style={{ background: `linear-gradient(135deg, ${t.light} 50%, ${t.dark} 50%)` }} />
              {t.label}
            </button>
          ))}
        </div>
        <Toggle label="En iyi hamle okları" on={p.settings.arrows} onChange={(v) => p.update({ arrows: v })} testid="tg-arrows" />
        <Toggle label="Açılış kitabı" on={p.settings.book} onChange={(v) => p.update({ book: v })} testid="tg-book" />
        <Toggle label="Her oyunda farklı açılış" on={p.settings.variety} onChange={(v) => p.update({ variety: v })} testid="tg-variety" />
        <Toggle label="Koordinatlar" on={p.settings.coords} onChange={(v) => p.update({ coords: v })} testid="tg-coords" />
        <Toggle label="Ses efektleri" on={p.settings.sound} onChange={(v) => p.update({ sound: v })} testid="tg-sound" />
        <Toggle label="Titreşim" on={p.settings.haptics} onChange={(v) => p.update({ haptics: v })} testid="tg-haptics" />
      </section>

      {p.onLoadFen && (
      <section className="set-group">
        <h3>Pozisyon (FEN)</h3>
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
          <button className="btn" onClick={load} data-testid="fen-load">Yükle</button>
          <button className="btn ghost" onClick={copy} data-testid="fen-copy">
            <IconCopy /> {copied ? 'Kopyalandı' : 'Kopyala'}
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
        <h3>AI Koç (isteğe bağlı)</h3>
        <p className="muted small">
          Anahtar olmadan da koç tam çalışır: açıklamalar cihazında, kural tabanlı üretilir. Anahtar girersen "AI Koça Sor" düğmesi, motorun
          bulduğu hamleyi Claude ile daha akıcı anlatır. Hamleyi her zaman motor seçer.
        </p>
        <input
          className="text-input"
          type="password"
          placeholder="Anthropic API anahtarı (sk-ant-…)"
          value={p.settings.apiKey}
          onChange={(e) => p.update({ apiKey: e.target.value.trim() })}
          autoComplete="off"
          aria-label="API anahtarı"
          data-testid="api-key"
        />
        <input className="text-input" type="text" placeholder="Model" value={p.settings.model} onChange={(e) => p.update({ model: e.target.value.trim() })} aria-label="Model" />
        <Toggle label="Anahtarı bu cihazda hatırla" on={p.settings.rememberKey} onChange={(v) => p.update({ rememberKey: v })} testid="tg-remember-key" />
        {p.settings.apiKey && (
          <button className="btn ghost" onClick={() => p.update({ apiKey: '' })} data-testid="api-key-clear">
            Anahtarı sil
          </button>
        )}
        <p className="muted small" data-testid="api-key-note">
          {p.settings.rememberKey
            ? 'Anahtar bu tarayıcıda kalıcı saklanır. Ortak kullanılan bir cihazda bu seçeneği kapat.'
            : 'Anahtar yalnızca bu oturumda tutulur; sekmeyi kapatınca silinir.'}{' '}
          İstekler doğrudan Anthropic'e gider; anahtarın başka hiçbir yere gönderilmez.
        </p>
      </section>

      <p className="muted small about">Vezir — Satranç Koçu · GPL-3.0-or-later · Açık kaynak</p>
    </Sheet>
  );
}
