// Hazine: tahta temaları ve taş setleri. Açık olanlar seçilir; kilitli olanlar hangi görevle açılacağını gösterir.
import { useState } from 'react';
import { botById } from '../bots/roster.ts';
import { KING, KNIGHT, QUEEN } from '../chess/types.ts';
import { messages, resolveLang } from '../i18n/index.ts';
import type { BotKey } from '../i18n/arena/types.ts';
import { useSettings } from '../state/settings.ts';
import { useUnlockContext } from '../state/useProgress.ts';
import { AppBar } from '../ui/AppBar.tsx';
import { BOARDS, isUnlocked, PIECES, unlockProgress, type Unlock } from '../ui/cosmetics.ts';
import { IconCheck, IconLock } from '../ui/icons.tsx';
import { MiniBoard } from '../ui/MiniBoard.tsx';
import { PieceSvg } from '../ui/pieces.tsx';
import { Portrait } from '../ui/Portrait.tsx';

type SettingsState = ReturnType<typeof useSettings>;

/** Hazine önizlemesi: hareketli bir orta oyun konumu. */
const PREVIEW_FEN = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP1B1PPP/R2QKB1R w KQ - 0 8';

export function TreasuryScreen({ onBack, settingsState }: { onBack: () => void; settingsState: SettingsState }) {
  const [settings, update] = settingsState;
  const lang = resolveLang(settings.lang);
  const A = messages(lang).arena;
  const ctx = useUnlockContext();
  const [peek, setPeek] = useState<{ board?: string; pieces?: string } | null>(null);

  const task = (u: Unlock): string => {
    switch (u.kind) {
      case 'free':
        return A.treasury.free;
      case 'bot':
        return A.treasury.taskBot(A.bots.names[u.bot as BotKey]);
      case 'puzzles':
        return A.treasury.taskPuzzles(u.n);
      case 'streak':
        return A.treasury.taskStreak(u.n);
    }
  };

  const lockNote = (u: Unlock) => (
    <span className="lock-note">
      {u.kind === 'bot' ? (
        <Portrait spec={botById(u.bot).portrait} size={22} />
      ) : (
        <IconLock />
      )}
      <span>{task(u)}</span>
      {u.kind !== 'bot' && (
        <span className="bar" aria-hidden="true">
          <i style={{ width: `${Math.round(unlockProgress(u, ctx) * 100)}%` }} />
        </span>
      )}
    </span>
  );

  const previewBoard = (peek?.board ?? settings.boardTheme) as typeof settings.boardTheme;
  const previewPieces = (peek?.pieces ?? settings.pieceSet) as typeof settings.pieceSet;

  return (
    <div className="app sheet-screen" data-testid="treasury">
      <AppBar onBack={onBack} title={<h1 className="screen-title">{A.treasury.title}</h1>} />
      <p className="screen-intro">{A.treasury.intro}</p>
      <div className="treasury-preview">
        <MiniBoard fen={PREVIEW_FEN} theme={previewBoard} pieceSet={previewPieces} flipped={false} />
      </div>

      <h2 className="section-title">{A.treasury.boards}</h2>
      <div className="vault-grid">
        {BOARDS.map((b) => {
          const open = isUnlocked(b.unlock, ctx);
          const on = settings.boardTheme === b.id;
          return (
            <button
              key={b.id}
              className={`vault${on ? ' on' : ''}${open ? '' : ' locked'}`}
              onClick={() => (open ? update({ boardTheme: b.id }) : setPeek({ board: b.id }))}
              onPointerLeave={() => setPeek(null)}
              aria-pressed={on}
              data-testid={`vault-board-${b.id}`}
            >
              <span className="vault-swatch board" data-theme={b.id} aria-hidden="true">
                <i className="sq-l" /><i className="sq-d" /><i className="sq-d" /><i className="sq-l" />
              </span>
              <span className="vault-name">{A.treasury.boardNames[b.id]}</span>
              {on ? (
                <span className="vault-state on"><IconCheck /> {A.treasury.selected}</span>
              ) : open ? (
                <span className="vault-state">{A.treasury.use}</span>
              ) : (
                lockNote(b.unlock)
              )}
            </button>
          );
        })}
      </div>

      <h2 className="section-title">{A.treasury.pieces}</h2>
      <div className="vault-grid">
        {PIECES.map((p) => {
          const open = isUnlocked(p.unlock, ctx);
          const on = settings.pieceSet === p.id;
          return (
            <button
              key={p.id}
              className={`vault${on ? ' on' : ''}${open ? '' : ' locked'}`}
              onClick={() => (open ? update({ pieceSet: p.id }) : setPeek({ pieces: p.id }))}
              onPointerLeave={() => setPeek(null)}
              aria-pressed={on}
              data-testid={`vault-pieces-${p.id}`}
            >
              <span className="vault-pieces board" data-theme="arduvaz" data-pieces={p.id} aria-hidden="true">
                <PieceSvg code={KING} shape={p.shape} />
                <PieceSvg code={QUEEN | 8} shape={p.shape} />
                <PieceSvg code={KNIGHT} shape={p.shape} />
              </span>
              <span className="vault-name">{A.treasury.pieceNames[p.id]}</span>
              {on ? (
                <span className="vault-state on"><IconCheck /> {A.treasury.selected}</span>
              ) : open ? (
                <span className="vault-state">{A.treasury.use}</span>
              ) : (
                lockNote(p.unlock)
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
