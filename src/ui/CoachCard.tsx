// "En İyi Hamle & Koç Yorumu" kartı: tek bakışta en iyi hamle, 2 cümlelik açıklama, alternatif.
import { memo, useEffect, useState } from 'react';
import type { GameStatus } from '../chess/types.ts';
import type { CoachExplanation } from '../coach/ruleCoach.ts';
import type { UiMessages } from '../i18n/index.ts';
import { useArenaT, useT } from '../i18n/react.tsx';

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
  /** Henüz hamle yapılmadı (başlangıç konumu): yorum yerine kısa davet gösterilir */
  idle?: boolean;
}

function endTitle(s: GameStatus, t: UiMessages): { title: string; text: string } | null {
  switch (s.kind) {
    case 'checkmate':
      return { title: t.mateTitle, text: t.mateText(s.winner === 0) };
    case 'stalemate':
      return { title: t.stalemateTitle, text: t.stalemateText };
    case 'draw':
      return {
        title: t.drawTitle,
        text: s.reason === 'repetition' ? t.drawRepetition : s.reason === 'insufficient' ? t.drawInsufficient : t.drawFifty,
      };
    default:
      return null;
  }
}

export const CoachCard = memo(function CoachCard(p: Props) {
  const t = useT();
  const A = useArenaT();
  const end = endTitle(p.status, t);
  const [more, setMore] = useState(false);
  const exText = p.explanation?.text ?? '';
  useEffect(() => setMore(false), [exText]);

  if (end) {
    return (
      <section className="card coach end" data-testid="coach-card" aria-live="polite">
        <div className="card-head">
          <span className="eyebrow">{t.gameOver}</span>
        </div>
        <h2 className="end-title">{end.title}</h2>
        <p className="coach-text" data-testid="coach-text">{end.text}</p>
      </section>
    );
  }

  if (p.idle) {
    return (
      <section className="card coach idle" data-testid="coach-card" aria-live="polite">
        <p className="coach-text" data-testid="coach-text">{A.coach.firstMove}</p>
      </section>
    );
  }

  const waiting = !p.best;
  const short = p.explanation?.short;
  const hasMore = !!short && short !== p.explanation?.text;
  return (
    <section className="card coach" data-testid="coach-card" aria-live="polite">
      <div className="card-head">
        <span className="eyebrow">{t.coachEyebrow}</span>
        <span className={`think${p.thinking ? ' on' : ''}`} title={p.thinking ? t.engineThinking : t.analysisDone}>
          <i />
          <i />
          <i />
        </span>
      </div>

      {waiting ? (
        <div className="skeleton" aria-label={t.engineThinking}>
          <div className="sk sk-chip" />
          <div className="sk sk-line" />
          <div className="sk sk-line short" />
        </div>
      ) : (
        <>
          <div className="best-row">
            <span className="san-chip" data-testid="best-san">{p.best!.san}</span>
            {p.best!.scoreLabel && <span className="score-chip" data-testid="best-score">{p.best!.scoreLabel}</span>}
            {p.fromBook && <span className="book-badge" data-testid="book-badge">{t.bookBadge}</span>}
            {p.explanation?.source === 'ai' && <span className="ai-badge">AI</span>}
          </div>
          {p.opening && (
            <p className="opening-name" data-testid="opening-name">
              {t.opening} <b>{p.opening.name}</b> · {p.opening.eco}
            </p>
          )}
          <p className="coach-text" data-testid="coach-text">
            {p.explanation ? (hasMore && !more ? short : p.explanation.text) : t.explanationPending}
            {hasMore && (
              <button className="more-btn" onClick={() => setMore((m) => !m)} data-testid="coach-more">
                {more ? A.coach.less : A.coach.more}
              </button>
            )}
          </p>
          {p.askNote && <p className="ask-note">{p.askNote}</p>}
        </>
      )}

      <div className="card-foot">
        {p.second ? (
          <span className="alt" data-testid="second-best">
            <b>{t.alternative}</b> {p.second.san} {p.second.scoreLabel && <em>{p.second.scoreLabel}</em>}
          </span>
        ) : (
          <span className="alt muted">&nbsp;</span>
        )}
        <span className="meta" title={p.engineLabel}>
          {p.depth > 0 ? `d${p.depth}` : ''}
        </span>
      </div>
      {p.line && !waiting && (
        <div className="pv" title={t.mainLine} data-testid="pv-line">
          {p.line}
        </div>
      )}
      {p.asking && <div className="asking-bar" aria-hidden="true" />}
    </section>
  );
});
