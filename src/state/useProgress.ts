// İlerleme depolarının React kancaları.
import { useMemo } from 'react';
import { BOTS } from '../bots/roster.ts';
import type { UnlockContext } from '../ui/cosmetics.ts';
import { botStore, isBeaten, puzzleStore } from './progress.ts';
import { useStore } from './store.ts';

export function useBotProgress() {
  return useStore(botStore);
}

export function usePuzzleProgress() {
  return useStore(puzzleStore);
}

export function useUnlockContext(): UnlockContext {
  const bots = useBotProgress();
  const pz = usePuzzleProgress();
  return useMemo(
    () => ({ beaten: new Set(BOTS.filter((b) => isBeaten(bots, b.id)).map((b) => b.id)), solved: pz.solved.length, bestStreak: pz.bestStreak }),
    [bots, pz.solved.length, pz.bestStreak],
  );
}
