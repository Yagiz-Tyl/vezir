// "En İyi Hamle & Koç Yorumu" kartı: tek bakışta en iyi hamle, 2 cümlelik açıklama, alternatif.
import { memo } from 'react';
import type { GameStatus } from '../chess/types.ts';
import type { CoachExplanation } from '../coach/ruleCoach.ts';

export interface BestView {
  san: string;
  scoreLabel: string;
}

export interface SecondView {
  san: string;
  scoreLabel: string;
}

export interface OpeningView {
  name: string;
  eco: string;
}

interface Props {
  status: GameStatus;
  best: BestView | null;
  second: SecondView | null;
  explanation: CoachExplanation | null;
  /** Ana hat (SAN) – kısa gösterim */
  line: string;
  thinking: boolean;
  depth: number;
  engineLabel: string;
  asking: boolean;
  askNote: string | null;
  /** Gösterilen hamle açılış kitabından mı? */
  fromBook: boolean;
  /** Bu oyunda görülen en son açılış adı */
  opening: OpeningView | null;
}

function endTitle(s: GameStatus): { title: string; text: string } | null {
  switch (s.kind) {
    case 'checkmate':
      return { title: 'Şah mat', text: `${s.winner === 0 ? 'Beyaz' : 'Siyah'} oyunu kazandı. Geri alarak son hamleleri inceleyebilirsin.` };
    case 'stalemate':
      return { title: 'Pat', text: 'Hamle sırası olan tarafın yasal hamlesi yok ama şahı da tehdit altında değil; oyun berabere bitti.' };
    case 'draw':
      return {
        title: 'Beraberlik',
        text:
          s.reason === 'repetition'
            ? 'Aynı pozisyon üç kez tekrarlandı.'
            : s.reason === 'insufficient'
              ? 'Tahtada mat yapmaya yetecek taş kalmadı.'
              : 'Elli hamle kuralı: ilerleme olmadan elli hamle geçti.',
      };
    default:
      return null;
  }
}

export const CoachCard = memo(function CoachCard(p: Props) {
  const end = endTitle(p.status);

  if (end) {
    return (
      <section className="card coach end" data-testid="coach-card" aria-live="polite">
        <div className="card-head">
          <span className="eyebrow">Oyun bitti</span>
        </div>
        <h2 className="end-title">{end.title}</h2>
        <p className="coach-text" data-testid="coach-text">{end.text}</p>
      </section>
    );
  }

  const waiting = !p.best;
  return (
    <section className="card coach" data-testid="coach-card" aria-live="polite">
      <div className="card-head">
        <span className="eyebrow">En iyi hamle &amp; koç yorumu</span>
        <span className={`think${p.thinking ? ' on' : ''}`} title={p.thinking ? 'Motor düşünüyor' : 'Analiz tamam'}>
          <i />
          <i />
          <i />
        </span>
      </div>

      {waiting ? (
        <div className="skeleton" aria-label="Motor düşünüyor">
          <div className="sk sk-chip" />
          <div className="sk sk-line" />
          <div className="sk sk-line short" />
        </div>
      ) : (
        <>
          <div className="best-row">
            <span className="san-chip" data-testid="best-san">{p.best!.san}</span>
            {p.best!.scoreLabel && <span className="score-chip" data-testid="best-score">{p.best!.scoreLabel}</span>}
            {p.fromBook && <span className="book-badge" data-testid="book-badge">KİTAP</span>}
            {p.explanation?.source === 'ai' && <span className="ai-badge">AI</span>}
          </div>
          {p.opening && (
            <p className="opening-name" data-testid="opening-name">
              Açılış: <b>{p.opening.name}</b> · {p.opening.eco}
            </p>
          )}
          <p className="coach-text" data-testid="coach-text">
            {p.explanation?.text ?? 'Motor hamleyi buldu; açıklama hazırlanıyor.'}
          </p>
          {p.askNote && <p className="ask-note">{p.askNote}</p>}
        </>
      )}

      <div className="card-foot">
        {p.second ? (
          <span className="alt" data-testid="second-best">
            <b>Alternatif</b> {p.second.san} {p.second.scoreLabel && <em>{p.second.scoreLabel}</em>}
          </span>
        ) : (
          <span className="alt muted">&nbsp;</span>
        )}
        <span className="meta">
          {p.depth > 0 ? `d${p.depth} · ` : ''}
          {p.engineLabel}
        </span>
      </div>
      {p.line && !waiting && (
        <div className="pv" title="Ana hat" data-testid="pv-line">
          {p.line}
        </div>
      )}
      {p.asking && <div className="asking-bar" aria-hidden="true" />}
    </section>
  );
});
