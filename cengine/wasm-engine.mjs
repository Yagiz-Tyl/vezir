// Chess Vision C/WASM motoru için JS arayüzü (Node ve tarayıcı). JS motoruyla aynı biçim:
//   Position.parseFen(fen) → { ok, position }, new Searcher(now?).search(position, limits, onLine) → { bestmove, depth, nodes }
// Paketlenmiş modül (make-module.mjs) WASM_BYTES ve isteğe bağlı NET_BYTES'ı içine gömer.
const enc = new TextEncoder();
const dec = new TextDecoder();
let compiled = null;

export function hasNet() { return !!compiled?.net; }

export function setup(wasmBytes, netBytes) {
  compiled = { module: new WebAssembly.Module(wasmBytes), net: netBytes ?? null };
}

/** Tek bir motor örneği (kendi belleği ve transpozisyon tablosu). */
export class Engine {
  constructor(now = () => performance.now()) {
    if (!compiled) throw new Error('setup() çağrılmadı');
    this.now = now;
    this.onInfo = null;
    const imports = { env: { now: () => this.now(), info: (d, k, m, v, n, t, l) => this.onInfo?.(d, k, m, v, n, t, l) } };
    this.inst = new WebAssembly.Instance(compiled.module, imports);
    this.ex = this.inst.exports;
    this.ex.cv_init();
    if (compiled.net) this.loadNet(compiled.net);
  }
  mem() { return new Uint8Array(this.ex.memory.buffer); }
  writeIo(s) { const b = enc.encode(s); const m = this.mem(); const p = this.ex.cv_io(); if (b.length > 16000) throw new Error('çok uzun'); m.set(b, p); m[p + b.length] = 0; }
  readStr(p) { const m = this.mem(); let e = p; while (m[e]) e++; return dec.decode(m.subarray(p, e)); }
  loadNet(bytes) {
    if (!bytes) return this.ex.cv_net_load(0) === 1;
    if (bytes.length > this.ex.cv_net_size()) return false;
    this.mem().set(bytes, this.ex.cv_net_buf());
    return this.ex.cv_net_load(bytes.length) === 1;
  }
  setPosition(fen, moves = []) { this.writeIo(fen + '|' + moves.join(' ')); return this.ex.cv_set_position() === 1; }
  clear() { this.ex.cv_clear(); }
  evalHce() { return this.ex.cv_eval(); }
  evalNet() { return this.ex.cv_eval_net(); }
  inCheck() { return this.ex.cv_in_check() === 1; }
  legal() { const n = this.ex.cv_legal(); return n ? this.readStr(this.ex.cv_io()).split(' ') : []; }
  perft(d) { return this.ex.cv_perft(d); }
  search(limits, onLine) {
    this.writeIo((limits.excludeRoot ?? []).join(' '));
    this.onInfo = onLine ? (d, k, m, v, n, t) => {
      const pv = this.readStr(this.ex.cv_pv());
      onLine({ depth: d, multipv: k, score: m ? { mate: v } : { cp: v }, pv: pv ? pv.split(' ') : [], nodes: n, nps: Math.round((n * 1000) / Math.max(1, t)), timeMs: Math.round(t) });
    } : null;
    const depth = this.ex.cv_search(limits.movetimeMs ?? 1000, limits.maxDepth ?? 64, limits.maxNodes ?? 0, limits.multipv ?? 1);
    this.onInfo = null;
    const best = this.readStr(this.ex.cv_io());
    return { bestmove: best || null, depth, nodes: this.ex.cv_nodes() };
  }
}

// ---- JS motoruyla uyumlu arayüz (gece testi ve arena için) ----
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const Position = {
  parseFen(fen) { return { ok: true, position: { fen, moves: [] } }; },
  fromFen(fen) { return { fen, moves: [] }; },
};
export class Searcher {
  constructor(now) { this.e = new Engine(now); }
  clear() { this.e.clear(); }
  search(pos, limits, onLine = () => {}) {
    if (!this.e.setPosition(pos.fen, pos.moves ?? [])) return { bestmove: null, depth: 0, nodes: 0 };
    return this.e.search(limits, onLine);
  }
}
