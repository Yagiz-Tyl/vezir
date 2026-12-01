// Şah+piyon–şah (KPK) oyun sonu tablosu: geri çözümlemeyle (retrograde) hesaplanır, ilk kullanımda üretilir.
// Beyaz piyonlu taraf gibi çözülür; siyah piyon için kareler dikey çevrilir. Kareler 0..63 (rank*8+file).
const WIN = 1, DRAW = 2, UNKNOWN = 0, INVALID = 3;
let table: Uint8Array | null = null;

const near = (a: number, b: number) => Math.abs((a & 7) - (b & 7)) <= 1 && Math.abs((a >> 3) - (b >> 3)) <= 1;
const mirrorFile = (s: number) => s ^ 7;

function index(stm: number, wk: number, bk: number, p: number): number {
  if ((p & 7) > 3) { wk = mirrorFile(wk); bk = mirrorFile(bk); p = mirrorFile(p); }
  const pi = ((p >> 3) - 1) * 4 + (p & 7);
  return ((stm * 24 + pi) * 64 + wk) * 64 + bk;
}
function pawnAttacks(p: number, sq: number): boolean {
  const f = p & 7, r = p >> 3;
  return (sq >> 3) === r + 1 && Math.abs((sq & 7) - f) === 1;
}

// Şah hamle listeleri (0..63), bir kez hesaplanır
const KM: Int8Array[] = [];
for (let k = 0; k < 64; k++) {
  const out: number[] = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    if (!df && !dr) continue;
    const f = (k & 7) + df, r = (k >> 3) + dr;
    if (f >= 0 && f < 8 && r >= 0 && r < 8) out.push(r * 8 + f);
  }
  KM.push(Int8Array.from(out));
}

function build(): Uint8Array {
  const t = new Uint8Array(2 * 24 * 64 * 64);
  const list = new Int32Array(2 * 24 * 64 * 64);
  let ns = 0;
  for (let stm = 0; stm < 2; stm++) for (let pr = 1; pr <= 6; pr++) for (let pf = 0; pf < 4; pf++) {
    const p = pr * 8 + pf;
    for (let wk = 0; wk < 64; wk++) for (let bk = 0; bk < 64; bk++) {
      const i = index(stm, wk, bk, p);
      if (wk === bk || wk === p || bk === p || near(wk, bk) || (stm === 0 && pawnAttacks(p, bk))) { t[i] = INVALID; continue; }
      t[i] = UNKNOWN;
      list[ns++] = (stm << 18) | (p << 12) | (wk << 6) | bk;
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let q = 0; q < ns; q++) {
      const code = list[q];
      const stm = code >> 18, p = (code >> 12) & 63, wk = (code >> 6) & 63, bk = code & 63;
      const i = index(stm, wk, bk, p);
      if (t[i] !== UNKNOWN) continue;
      let res: number;
      if (stm === 0) { // beyaz oynar
        let anyWin = false, anyUnk = false;
        const km = KM[wk];
        for (let j = 0; j < km.length && !anyWin; j++) {
          const to = km[j];
          if (to === p || near(to, bk)) continue;
          const r = t[index(1, to, bk, p)];
          if (r === WIN) anyWin = true; else if (r === UNKNOWN) anyUnk = true;
        }
        const one = p + 8;
        if (!anyWin && one !== wk && one !== bk) {
          if ((one >> 3) === 7) { // terfi: vezir alınabiliyor ve korunmuyorsa beraberlik
            if (!(near(one, bk) && !near(one, wk))) anyWin = true;
          } else {
            let r = t[index(1, wk, bk, one)];
            if (r === WIN) anyWin = true; else if (r === UNKNOWN) anyUnk = true;
            if ((p >> 3) === 1) {
              const two = p + 16;
              if (two !== wk && two !== bk) { r = t[index(1, wk, bk, two)]; if (r === WIN) anyWin = true; else if (r === UNKNOWN) anyUnk = true; }
            }
          }
        }
        res = anyWin ? WIN : anyUnk ? UNKNOWN : DRAW;
      } else { // siyah oynar
        const inCheck = pawnAttacks(p, bk);
        let any = false, anyDraw = false, anyUnk = false;
        const km = KM[bk];
        for (let j = 0; j < km.length && !anyDraw; j++) {
          const to = km[j];
          if (near(to, wk) || (to !== p && pawnAttacks(p, to))) continue;
          any = true;
          if (to === p) { anyDraw = true; continue; }
          const r = t[index(0, wk, to, p)];
          if (r === DRAW) anyDraw = true; else if (r === UNKNOWN) anyUnk = true;
        }
        if (!any) res = inCheck ? WIN : DRAW;
        else res = anyDraw ? DRAW : anyUnk ? UNKNOWN : WIN;
      }
      if (res !== UNKNOWN) { t[i] = res; changed = true; }
    }
  }
  for (let q = 0; q < ns; q++) {
    const code = list[q];
    const i = index(code >> 18, (code >> 6) & 63, code & 63, (code >> 12) & 63);
    if (t[i] === UNKNOWN) t[i] = DRAW;
  }
  return t;
}

/** Piyonlu taraf (strong) kazanır mı? Kareler 0..63; strongWhite=false ise dikey çevrilir. */
export function kpkWins(strongWhite: boolean, sk: number, wk: number, pawn: number, strongToMove: boolean): boolean {
  if (!table) table = build();
  if (!strongWhite) { sk ^= 56; wk ^= 56; pawn ^= 56; }
  return table[index(strongToMove ? 0 : 1, sk, wk, pawn)] === WIN;
}
