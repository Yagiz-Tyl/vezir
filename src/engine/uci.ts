// UCI protokolü ayrıştırıcısı (Stockfish çıktısı için).
import type { Score } from './types.ts';

export interface ParsedInfo {
  depth: number;
  multipv: number;
  score: Score;
  pv: string[];
  nodes: number;
  nps: number;
  timeMs: number;
}

/**
 * "info depth 18 seldepth 25 multipv 2 score cp 34 nodes 1234 nps 1500000 time 823 pv e2e4 e7e5"
 * satırını ayrıştırır. Kesin olmayan (lowerbound/upperbound) skorlar ve PV içermeyen satırlar için null döner.
 */
export function parseUciInfo(line: string): ParsedInfo | null {
  const t = line.trim().split(/\s+/);
  if (t[0] !== 'info') return null;

  let depth = 0;
  let multipv = 1;
  let nodes = 0;
  let nps = 0;
  let timeMs = 0;
  let score: Score | null = null;
  let pv: string[] = [];

  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case 'depth': depth = Number(t[++i]); break;
      case 'multipv': multipv = Number(t[++i]); break;
      case 'nodes': nodes = Number(t[++i]); break;
      case 'nps': nps = Number(t[++i]); break;
      case 'time': timeMs = Number(t[++i]); break;
      case 'score': {
        const kind = t[++i];
        const value = Number(t[++i]);
        const next = t[i + 1];
        if (next === 'lowerbound' || next === 'upperbound') return null;
        score = kind === 'mate' ? { mate: value } : { cp: value };
        break;
      }
      case 'pv':
        pv = t.slice(i + 1);
        i = t.length;
        break;
      case 'string':
        return null;
      default:
        break;
    }
  }
  if (!score || pv.length === 0 || !Number.isFinite(depth) || depth < 1) return null;
  return { depth, multipv, score, pv, nodes, nps, timeMs };
}

export function parseBestMove(line: string): string | null {
  const t = line.trim().split(/\s+/);
  if (t[0] !== 'bestmove') return null;
  return t[1] && t[1] !== '(none)' && t[1] !== '0000' ? t[1] : null;
}
