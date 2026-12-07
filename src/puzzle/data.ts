// Bulmaca verisini bir kez yükler (açılış ekranı ve bulmaca ekranı paylaşır).
import { groupByLevel, parsePuzzles, type Puzzle, type PuzzleLevel } from './puzzles.ts';

export interface PuzzleData {
  all: Puzzle[];
  byLevel: Record<PuzzleLevel, Puzzle[]>;
}

let dataPromise: Promise<PuzzleData> | null = null;
export function loadPuzzles(): Promise<PuzzleData> {
  dataPromise ??= fetch('bulmaca/bulmacalar.txt')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.text();
    })
    .then((t) => {
      const all = parsePuzzles(t);
      return { all, byLevel: groupByLevel(all) };
    })
    .catch((e: unknown) => {
      dataPromise = null;
      throw e;
    });
  return dataPromise;
}
