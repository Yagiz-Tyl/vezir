export interface Line { depth: number; multipv: number; score: { cp?: number; mate?: number }; pv: string[]; nodes: number; nps: number; timeMs: number }
export class Engine {
  constructor(now?: () => number);
  setPosition(fen: string, moves?: string[]): boolean;
  clear(): void;
  evalHce(): number;
  evalNet(): number;
  inCheck(): boolean;
  legal(): string[];
  perft(d: number): number;
  loadNet(bytes: Uint8Array | null): boolean;
  startThreads(n: number): Promise<boolean>;
  stopThreads(): void;
  search(limits: { movetimeMs?: number; maxDepth?: number; maxNodes?: number; multipv?: number; excludeRoot?: string[] }, onLine?: (l: Line) => void): { bestmove: string | null; depth: number; nodes: number };
}
export const START_FEN: string;
export const Position: { parseFen(fen: string): { ok: true; position: { fen: string; moves: string[] } }; fromFen(fen: string): { fen: string; moves: string[] } };
export class Searcher { constructor(now?: () => number); clear(): void; setSoft(ms: number): void; setContempt(cp: number): void; startThreads(n: number): Promise<boolean>; stopThreads(): void; search(pos: { fen: string; moves?: string[] }, limits: object, onLine?: (l: Line) => void): { bestmove: string | null; depth: number; nodes: number } }
export function setup(wasm: Uint8Array, net?: Uint8Array | null): void;
export function hasNet(): boolean;
export function smpAvailable(): boolean;
