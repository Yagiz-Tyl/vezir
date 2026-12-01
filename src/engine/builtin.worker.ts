// Dahili motor worker'ı. Arama senkron çalışır; iptal için ana iş parçacığı worker'ı sonlandırıp
// hazır bekleyen yedeği devreye alır (bkz. builtinBackend.ts).
import { Position } from '../chess/position.ts';
import { parseUciMove } from '../chess/notation.ts';
import { Searcher } from './search.ts';
import { Searcher as WasmSearcher } from '../../cengine/dist/cv-engine.mjs';

interface WorkerScope {
  postMessage(msg: unknown): void;
  onmessage: ((e: { data: GoMessage }) => void) | null;
}
interface GoMessage {
  type: 'go';
  id: number;
  fen: string;
  depth: number;
  movetimeMs: number;
  multipv: number;
  startFen?: string;
  moves?: string[];
  excludeRoot?: string[];
  maxNodes?: number;
}

const ctx = self as unknown as WorkerScope;

// Motor: C/WebAssembly (cengine/, ~3 kat hızlı); tarayıcı WebAssembly desteklemiyorsa JS motoru.
// Tabloları açılışta ayır (ısınma): ilk istek gecikmesiz başlar.
let wasm: WasmSearcher | null = null;
try { wasm = new WasmSearcher(); } catch { wasm = null; }
const searcher = wasm ? null : new Searcher();
ctx.postMessage({ type: 'ready', engine: wasm ? 'wasm' : 'js' });

ctx.onmessage = (e) => {
  const msg = e.data;
  if (msg.type !== 'go') return;
  const parsed = Position.parseFen(msg.fen);
  if (!parsed.ok) {
    ctx.postMessage({ type: 'error', id: msg.id, error: parsed.error });
    return;
  }
  // Oyun geçmişi verildiyse hamleleri baştan oynat: tekrar ve 50 hamle kuralı aramaya yansır.
  let root = parsed.position;
  let history: { fen: string; moves: string[] } = { fen: msg.fen, moves: [] };
  if (msg.startFen && msg.moves) {
    const start = Position.parseFen(msg.startFen);
    if (start.ok) {
      let okReplay = true;
      for (const u of msg.moves) {
        const m = parseUciMove(start.position, u);
        if (m === null || !start.position.makeMove(m)) { okReplay = false; break; }
      }
      // Yalnızca sonuç konumu istenen FEN ile birebir aynıysa kullan (aksi halde güvenme)
      if (okReplay && start.position.key() === root.key()) { root = start.position; history = { fen: msg.startFen, moves: msg.moves }; }
    }
  }
  const limits = { maxDepth: msg.depth, movetimeMs: msg.movetimeMs, multipv: msg.multipv, excludeRoot: msg.excludeRoot, maxNodes: msg.maxNodes };
  if (wasm) {
    if (msg.maxNodes) wasm.clear();
    const out = wasm.search(history, limits, (line) => ctx.postMessage({ type: 'info', id: msg.id, line }));
    ctx.postMessage({ type: 'bestmove', id: msg.id, move: out.bestmove });
    return;
  }
  // Düğüm bütçesiyle çalışırken tablolar temizlenir: karar yalnızca (pozisyon, geçmiş, bütçe)ye bağlıdır.
  if (msg.maxNodes) searcher!.clear();
  const outcome = searcher!.search(
    root,
    limits,
    (line) => ctx.postMessage({ type: 'info', id: msg.id, line }),
  );
  ctx.postMessage({ type: 'bestmove', id: msg.id, move: outcome.bestmove });
};
