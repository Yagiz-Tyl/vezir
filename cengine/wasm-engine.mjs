// Vezir C/WASM motoru için JS arayüzü (Node ve tarayıcı). JS motoruyla aynı biçim:
//   Position.parseFen(fen) → { ok, position }, new Searcher(now?).search(position, limits, onLine) → { bestmove, depth, nodes }
// Paketlenmiş modül (make-module.mjs) WASM_BYTES ve isteğe bağlı NET_BYTES'ı içine gömer.
const enc = new TextEncoder();
const dec = new TextDecoder();
let compiled = null;

export function hasNet() { return !!compiled?.net; }

export function setup(wasmBytes, netBytes) {
  const module = new WebAssembly.Module(wasmBytes);
  // Çok iş parçacıklı derleme belleği içe aktarır (paylaşımlı); sayfa sayısı derlemede sabit (build-wasm-smp.sh), ikiliden okunur
  const smp = WebAssembly.Module.imports(module).some((i) => i.kind === 'memory');
  compiled = { module, net: netBytes ?? null, smp, pages: smp ? importedMemoryPages(wasmBytes) : 0 };
}
/** WASM ikilisinin import bölümündeki belleğin başlangıç sayfa sayısı (bulunamazsa eski sabit 2560 = 160 MB). */
function importedMemoryPages(b) {
  let i = 8;
  const leb = () => { let r = 0, sh = 0, x; do { x = b[i++]; r |= (x & 0x7f) << sh; sh += 7; } while (x & 0x80); return r >>> 0; };
  const skipName = () => { const n = leb(); i += n; };
  while (i < b.length) {
    const id = b[i++], size = leb(), end = i + size;
    if (id === 2) {
      for (let n = leb(); n > 0; n--) {
        skipName(); skipName();
        const kind = b[i++];
        if (kind === 0) leb();
        else if (kind === 1) { i++; const f = leb(); leb(); if (f & 1) leb(); }
        else if (kind === 2) { leb(); return leb(); }
        else if (kind === 3) { i += 2; }
        else break;
      }
      break;
    }
    i = end;
  }
  return 2560;
}
/** Bu modül çok iş parçacıklı arama yapabilir mi (SMP derlemesi + paylaşımlı bellek + Node Worker)? */
export function smpAvailable() {
  return !!compiled?.smp && typeof SharedArrayBuffer !== 'undefined' && typeof process !== 'undefined' && !!process.versions?.node;
}

// Yardımcı iş parçacığı: aynı paylaşımlı belleği kullanan bir motor örneği. Ana örnek aramaya başlayınca
// (smp_gen artar) uyanır, aynı kökü arar, ana örnek bitirince durur. Kendi yığını ve TLS bloğu vardır.
const HELPER_SRC = `
const { parentPort } = require('worker_threads');
parentPort.once('message', ({ module, memory, tid }) => {
  const inst = new WebAssembly.Instance(module, { env: { memory, now: () => performance.now(), info: () => {} } });
  const ex = inst.exports;
  ex.__stack_pointer.value = ex.cv_stack_top(tid);
  ex.cv_thread_tls(tid);
  const i32 = new Int32Array(memory.buffer);
  const idx = ex.cv_smp_gen() >> 2;
  let seen = Atomics.load(i32, idx);
  parentPort.postMessage('hazir');
  for (;;) {
    const cur = Atomics.load(i32, idx);
    if (cur === seen) { Atomics.wait(i32, idx, seen, 1000); continue; }
    seen = cur;
    ex.cv_helper(tid);
  }
});`;

/** Tek bir motor örneği (kendi belleği ve transpozisyon tablosu). */
export class Engine {
  constructor(now = () => performance.now()) {
    if (!compiled) throw new Error('setup() çağrılmadı');
    this.now = now;
    this.onInfo = null;
    const imports = { env: { now: () => this.now(), info: (d, k, m, v, n, t, l) => this.onInfo?.(d, k, m, v, n, t, l) } };
    this.helpers = [];
    if (compiled.smp) {
      this.memory = new WebAssembly.Memory({ initial: compiled.pages, maximum: compiled.pages, shared: true });
      imports.env.memory = this.memory;
    }
    this.inst = new WebAssembly.Instance(compiled.module, imports);
    this.ex = this.inst.exports;
    if (compiled.smp) this.ex.cv_thread_tls(0);
    this.ex.cv_init();
    if (compiled.net) this.loadNet(compiled.net);
  }
  mem() { return new Uint8Array((this.memory ?? this.ex.memory).buffer); }
  /**
   * Çok iş parçacıklı arama: n-1 yardımcı Worker açar (yalnız SMP derlemesinde, Node'da). Hazır olunca true.
   * Yardımcılar açılamazsa tek iş parçacığıyla devam edilir.
   */
  async startThreads(n) {
    if (!compiled.smp || n <= 1 || !smpAvailable()) return false;
    n = Math.min(n, this.ex.cv_smp_max());
    if (!this.ex.cv_tls_ok()) return false;
    const { Worker } = await import('node:worker_threads');
    const ready = [];
    for (let tid = this.helpers.length + 1; tid < n; tid++) {
      const w = new Worker(HELPER_SRC, { eval: true });
      w.unref?.();
      this.helpers.push(w);
      ready.push(new Promise((res, rej) => { w.once('message', res); w.once('error', rej); w.once('exit', () => rej(new Error('yardımcı kapandı'))); }));
      w.postMessage({ module: compiled.module, memory: this.memory, tid });
    }
    try { await Promise.all(ready); } catch { this.stopThreads(); return false; }
    this.ex.cv_set_threads(n);
    return true;
  }
  stopThreads() {
    if (this.ex.cv_set_threads) this.ex.cv_set_threads(1);
    for (const w of this.helpers) void w.terminate();
    this.helpers = [];
  }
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
  startThreads(n) { return this.e.startThreads(n); }
  stopThreads() { this.e.stopThreads(); }
  clear() { this.e.clear(); }
  /** Yumuşak süre sınırı (ms, 0 = kapalı): iterasyon bitince bu süre geçtiyse durur; sert sınır movetimeMs. */
  setSoft(ms) { this.e.ex.cv_set_soft?.(ms || 0); }
  /** Beraberlik değeri (santipiyon, kökteki taraf için): >0 ise tekrar/50 hamle beraberliğinden kaçınır. */
  setContempt(cp) { this.e.ex.cv_set_contempt?.(cp | 0); }
  search(pos, limits, onLine = () => {}) {
    if (!this.e.setPosition(pos.fen, pos.moves ?? [])) return { bestmove: null, depth: 0, nodes: 0 };
    return this.e.search(limits, onLine);
  }
}
