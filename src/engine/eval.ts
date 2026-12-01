// Dahili motorun statik değerlendirmesi (santipiyon, hamle sırası olan taraf açısından).
// Malzeme + taş-kare tabloları + piyon yapısı + açık hatlar + şah güvenliği, oyun evresine göre harmanlanır.
import { BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK, WHITE } from '../chess/types.ts';
import type { Position } from '../chess/position.ts';
import { kpkWins } from './kpk.ts';
import { PST_ADJ_EG_DATA, PST_ADJ_MG_DATA } from './pstTuned.ts';

// Ayarlanabilir parametreler (Texel ayarıyla bulunur; varsayılanlar `tools/texel.ts` çıktısıdır).
export const PARAMS: Record<string, number> = {
  mat_N_mg: 349, mat_B_mg: 365, mat_R_mg: 471, mat_Q_mg: 1127, mat_P_eg: 100, mat_N_eg: 311,
  mat_B_eg: 357, mat_R_eg: 536, mat_Q_eg: 984, pst_P_mg: 40, pst_P_eg: 40, pst_N_mg: 70,
  pst_N_eg: 112, pst_B_mg: 40, pst_B_eg: 70, pst_R_mg: 112, pst_R_eg: 100, pst_Q_mg: 100,
  pst_Q_eg: 94, pst_K_mg: 124, pst_K_eg: 178, mob_N_mg: 8, mob_N_eg: 9, mob_B_mg: 5, mob_B_eg: 9,
  mob_R_mg: 4, mob_R_eg: 3, mob_Q_mg: 0, mob_Q_eg: 1, doubled_mg: 18, doubled_eg: 10,
  isolated_mg: 13, isolated_eg: 4, bpair_mg: 37, bpair_eg: 64, rookopen_mg: 26, rookopen_eg: 3,
  rooksemi_mg: 23, rooksemi_eg: 16, outpost_mg: 27, outpost_eg: 3, shield: 7, kingatt: 4, tempo: 10,
  connected_mg: 2, connected_eg: 2, backward_mg: 5, backward_eg: 18, threat_mg: 41, threat_eg: 21,
  kfile_semi: 4, kfile_open: 9, badbish_mg: 2, badbish_eg: 5, psup_mg: 3, psup_eg: 5, rook7_mg: 10,
  rook7_eg: 13, pass_mg_1: 6, pass_mg_2: 2, pass_mg_3: 1, pass_mg_4: 5, pass_mg_5: 90, pass_mg_6: 95,
  pass_eg_1: 15, pass_eg_2: 21, pass_eg_3: 53, pass_eg_4: 76, pass_eg_5: 123, pass_eg_6: 199,
  attw_N: 1, attw_B: 0, attw_R: 1, attw_Q: 4, thrminor_mg: 29, thrminor_eg: 16, thrrook_mg: 25,
  thrrook_eg: 17, hang_mg: 17, hang_eg: 32, schk_N: 14, schk_B: 7, schk_R: 28, schk_Q: 12,
  npawn_adj: 7, rpawn_adj: 8, rbehind_mg: 2, rbehind_eg: 8, unstop: 140, storm_3: 1, storm_4: 5,
  storm_5: 12,
};
const P = PARAMS;

// Piyon yapısı önbelleği: yalnızca piyon konumuna bağlı terimler (çift/izole/bağlı/geri) + geçer piyon dosya maskesi
const PH_BITS = 14;
const PH_MASK = (1 << PH_BITS) - 1;
const phLo = new Int32Array(1 << PH_BITS);
const phHi = new Int32Array(1 << PH_BITS);
const phMg = new Int16Array(1 << PH_BITS);
const phEg = new Int16Array(1 << PH_BITS);
const phPass = new Uint16Array(1 << PH_BITS); // düşük 8 bit beyaz, yüksek 8 bit siyah geçer dosyaları
const pzLo = new Int32Array(256), pzHi = new Int32Array(256);
{
  let x = 0x9e3779b9 | 0;
  const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x | 0; };
  for (let i = 0; i < 256; i++) { pzLo[i] = rnd(); pzHi[i] = rnd() | 1; }
}
function clearPawnCache(): void { phLo.fill(0); phHi.fill(0); }
let MG_VALUE = [0, 82, 337, 365, 477, 1025, 0];
let EG_VALUE = [0, 94, 281, 297, 512, 936, 0];
const PHASE_WEIGHT = [0, 0, 1, 1, 2, 4, 0];

// Tablolar beyaz perspektifindedir: [tür][rank * 8 + file], rank 0 = kendi 1. yatayı.
const BASE_MG: Int16Array[] = [];
const BASE_EG: Int16Array[] = [];
const PST_MG: Int16Array[] = [];
const PST_EG: Int16Array[] = [];
/** Kare-başına düzeltmeler (ayar aracı doğrudan yazabilir; refreshParams() ile etkinleşir). */
export const PST_ADJ_MG: Int16Array[] = PST_ADJ_MG_DATA.map((a) => (a.length === 64 ? Int16Array.from(a) : new Int16Array(64)));
export const PST_ADJ_EG: Int16Array[] = PST_ADJ_EG_DATA.map((a) => (a.length === 64 ? Int16Array.from(a) : new Int16Array(64)));

function buildTables(): void {
  for (let t = 0; t < 7; t++) {
    BASE_MG.push(new Int16Array(64)); BASE_EG.push(new Int16Array(64));
    PST_MG.push(new Int16Array(64)); PST_EG.push(new Int16Array(64));
  }
  const pawnRankMg = [0, -2, 0, 6, 16, 32, 56, 0];
  const pawnRankEg = [0, 0, 6, 14, 28, 50, 85, 0];
  const kingFile = [8, 16, 6, -6, -10, 4, 22, 12];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const i = r * 8 + f;
      const dx = Math.abs(f - 3.5);
      const dy = Math.abs(r - 3.5);
      const cen = 7 - (dx + dy); // 0 (köşe) .. 6 (merkez)

      // Piyon
      const centerFile = f === 3 || f === 4;
      const nearCenter = f === 2 || f === 5;
      const pawnFile = centerFile ? [0, -8, 4, 12, 6, 0, 0, 0][r] : nearCenter ? [0, 0, 2, 5, 3, 0, 0, 0][r] : 0;
      BASE_MG[PAWN][i] = pawnRankMg[r] + pawnFile;
      BASE_EG[PAWN][i] = pawnRankEg[r];

      // At: merkezi sever, kenarı sevmez
      BASE_MG[KNIGHT][i] = Math.round(cen * 9 - 28);
      BASE_EG[KNIGHT][i] = Math.round(cen * 7 - 22);

      // Fil: merkez diyagonalleri, geride kalmak kötü
      BASE_MG[BISHOP][i] = Math.round(cen * 4 - 12) + (r === 0 ? -8 : 0);
      BASE_EG[BISHOP][i] = Math.round(cen * 3 - 8);

      // Kale: 7. yatay ve merkez dikeyleri
      BASE_MG[ROOK][i] = (centerFile ? 6 : 0) + (r === 6 ? 12 : 0);
      BASE_EG[ROOK][i] = r === 6 ? 10 : 0;

      // Vezir: hafif merkez, erken çıkmak teşvik edilmez
      BASE_MG[QUEEN][i] = Math.round(cen * 2 - 6);
      BASE_EG[QUEEN][i] = Math.round(cen * 3 - 8);

      // Şah: orta oyunda köşede güvende, son oyunda merkezde aktif
      BASE_MG[KING][i] = kingFile[f] - (r === 0 ? 0 : 20 * r);
      BASE_EG[KING][i] = Math.round(cen * 8 - 24);
    }
  }
}
buildTables();

const ATT_W = [0, 0, 2, 2, 3, 5, 0];
const PASSED_MG_S = [0, 5, 12, 25, 45, 80, 130, 0];
const PASSED_EG_S = [0, 10, 24, 50, 90, 150, 240, 0];
const CONN_RF = [0, 0, 1, 2, 3, 5, 8, 0];

/** PARAMS değiştikten sonra türetilmiş tabloları yeniler. */
export function refreshParams(): void {
  clearPawnCache();
  MG_VALUE = [0, 82, P.mat_N_mg, P.mat_B_mg, P.mat_R_mg, P.mat_Q_mg, 0];
  EG_VALUE = [0, P.mat_P_eg, P.mat_N_eg, P.mat_B_eg, P.mat_R_eg, P.mat_Q_eg, 0];
  const names = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];
  for (let t = 1; t < 7; t++) {
    const sm = P['pst_' + names[t] + '_mg'], se = P['pst_' + names[t] + '_eg'];
    for (let i = 0; i < 64; i++) {
      PST_MG[t][i] = Math.round((BASE_MG[t][i] * sm) / 100) + PST_ADJ_MG[t][i];
      PST_EG[t][i] = Math.round((BASE_EG[t][i] * se) / 100) + PST_ADJ_EG[t][i];
    }
  }
  for (let r = 1; r <= 6; r++) {
    PASSED_MG_S[r] = P['pass_mg_' + r];
    PASSED_EG_S[r] = P['pass_eg_' + r];
  }
  ATT_W[KNIGHT] = P.attw_N; ATT_W[BISHOP] = P.attw_B; ATT_W[ROOK] = P.attw_R; ATT_W[QUEEN] = P.attw_Q;
}
refreshParams();

const KN = [33, 31, 18, 14, -33, -31, -18, -14];
const KG = [1, -1, 16, -16, 17, 15, -17, -15];
const DIAG = [17, 15, -17, -15];
const ORTH = [1, -1, 16, -16];
// Şah bölgesine saldırı ağırlıkları [tür]


// Yeniden kullanılan geçici diziler (renk başına)
const pawnCount = [new Int8Array(10), new Int8Array(10)];
const pawnMinRank = [new Int8Array(10), new Int8Array(10)]; // kendi yönünde en geri
const pawnMaxRank = [new Int8Array(10), new Int8Array(10)]; // kendi yönünde en ileri
// Temizlemek yerine damga (stamp) kullanılır: arr[s] === stamp → işaretli
const pawnAtt = [new Uint16Array(128), new Uint16Array(128)]; // piyonun saldırdığı kareler
const zone = [new Uint16Array(128), new Uint16Array(128)]; // renk c'nin şahının çevresi
let stamp = 0;
const plist = new Int32Array(40);
const plistP = new Int32Array(24);
const npm = [0, 0];
const pawnsOnColor = [new Int8Array(2), new Int8Array(2)]; // [renk][kare rengi]
const thrMinor = new Int32Array(2), thrRook = new Int32Array(2), hang = new Int32Array(2);
// Şah çekme kareleri (renk c'nin şahına göre): at / çapraz / düz
const chkN = [new Uint16Array(128), new Uint16Array(128)];
const chkD = [new Uint16Array(128), new Uint16Array(128)];
const chkO = [new Uint16Array(128), new Uint16Array(128)];
const safeChk = new Int32Array(2);


const pawns = [0, 0];
const bishops = [0, 0];
const knights = [0, 0];
const rooks = [0, 0];
const attackers = [0, 0];
const units = [0, 0];

function cheb(a: number, b: number): number {
  const df = Math.abs((a & 7) - (b & 7));
  const dr = Math.abs((a >> 4) - (b >> 4));
  return df > dr ? df : dr;
}

export function evaluate(pos: Position): number {
  const b = pos.board;
  let mg = 0;
  let eg = 0;
  let phase = 0;
  let np = 0;
  let npw = 0;
  let pkLo = 0, pkHi = 0;
  bishops[0] = bishops[1] = 0;
  knights[0] = knights[1] = rooks[0] = rooks[1] = 0;
  pawnsOnColor[0][0] = pawnsOnColor[0][1] = pawnsOnColor[1][0] = pawnsOnColor[1][1] = 0;
  npm[0] = npm[1] = 0;
  pawns[0] = pawns[1] = 0;
  attackers[0] = attackers[1] = 0;
  units[0] = units[1] = 0;
  if (++stamp === 65535) { stamp = 1; for (const a of [pawnAtt, zone, chkN, chkD, chkO]) { a[0].fill(0); a[1].fill(0); } }
  const st = stamp;
  for (let i = 0; i < 10; i++) {
    pawnCount[0][i] = 0; pawnCount[1][i] = 0;
    pawnMinRank[0][i] = 8; pawnMinRank[1][i] = 8;
    pawnMaxRank[0][i] = -1; pawnMaxRank[1][i] = -1;
  }

  // 1. geçiş: malzeme + PST, piyon bilgisi, taş listesi
  const sl = pos.sqList;
  for (let side = 0; side < 2; side++) {
    for (let kk = side * 32, kend = kk + pos.cnt[side]; kk < kend; kk++) {
      const sq = sl[kk];
      const r = sq >> 4;
      const f = sq & 7;
      const p = b[sq];
      const t = p & 7;
      const c = p >> 3;
      const rr = c === WHITE ? r : 7 - r; // kendi açısından yatay
      const i = rr * 8 + f;
      if (c === WHITE) {
        mg += MG_VALUE[t] + PST_MG[t][i];
        eg += EG_VALUE[t] + PST_EG[t][i];
      } else {
        mg -= MG_VALUE[t] + PST_MG[t][i];
        eg -= EG_VALUE[t] + PST_EG[t][i];
      }
      phase += PHASE_WEIGHT[t];
      if (t === PAWN) {
        plistP[npw++] = sq | (c << 8);
        pkLo ^= pzLo[sq | (c << 7)]; pkHi ^= pzHi[sq | (c << 7)];
        pawns[c]++;
        pawnsOnColor[c][(r + f) & 1]++;
        pawnCount[c][f + 1]++;
        if (rr < pawnMinRank[c][f + 1]) pawnMinRank[c][f + 1] = rr;
        if (rr > pawnMaxRank[c][f + 1]) pawnMaxRank[c][f + 1] = rr;
        const a1 = c === WHITE ? sq + 15 : sq - 15;
        const a2 = c === WHITE ? sq + 17 : sq - 17;
        if (!(a1 & 0x88)) pawnAtt[c][a1] = st;
        if (!(a2 & 0x88)) pawnAtt[c][a2] = st;
      } else if (t !== KING) {
        npm[c] += MG_VALUE[t];
        plist[np++] = sq | (t << 8) | (c << 12);
        if (t === BISHOP) bishops[c]++;
        else if (t === KNIGHT) knights[c]++;
        else if (t === ROOK) rooks[c]++;
      }
    }
  }

  // KPK: tek piyon, başka taş yok → kesin tablo
  if (np === 0 && npw === 1) {
    const code = plistP[0];
    const psq = code & 255;
    const pc = (code >> 8) & 1;
    const to64 = (s: number) => (s >> 4) * 8 + (s & 7);
    const strongWhite = pc === WHITE;
    const win = kpkWins(strongWhite, to64(pos.kingSq[pc]), to64(pos.kingSq[pc ^ 1]), to64(psq), pos.turn === pc);
    if (!win) return 0;
    const rr = strongWhite ? psq >> 4 : 7 - (psq >> 4);
    const v = 700 + 30 * rr;
    return pos.turn === pc ? v : -v;
  }

  // Şah bölgeleri: şah + komşu kareler + önündeki 2. sıra
  for (let c = 0; c < 2; c++) {
    const ksq = pos.kingSq[c];
    const z = zone[c];
    z[ksq] = st;
    for (let i = 0; i < 8; i++) {
      const s = ksq + KG[i];
      if (!(s & 0x88)) z[s] = st;
    }
    const fwd = ksq + (c === WHITE ? 32 : -32);
    for (let d = -1; d <= 1; d++) {
      const s = fwd + d;
      if (!(s & 0x88)) z[s] = st;
    }
  }

  // Şah çekme karelerini işaretle
  safeChk[0] = safeChk[1] = 0;
  for (let c = 0; c < 2; c++) {
    const ks = pos.kingSq[c];
    for (let i = 0; i < 8; i++) { const s2 = ks + KN[i]; if (!(s2 & 0x88)) chkN[c][s2] = st; }
    for (let i = 0; i < 4; i++) {
      let s2 = ks + DIAG[i];
      while (!(s2 & 0x88)) { chkD[c][s2] = st; if (b[s2]) break; s2 += DIAG[i]; }
      s2 = ks + ORTH[i];
      while (!(s2 & 0x88)) { chkO[c][s2] = st; if (b[s2]) break; s2 += ORTH[i]; }
    }
  }

  // 2. geçiş: mobilite, şaha saldırı, at karakolu, tehditler
  thrMinor[0] = thrMinor[1] = thrRook[0] = thrRook[1] = hang[0] = hang[1] = 0;
  for (let k = 0; k < np; k++) {
    const code = plist[k];
    const sq = code & 255;
    const t = (code >> 8) & 15;
    const c = (code >> 12) & 1;
    const e = c ^ 1;
    const zoneE = zone[e];
    const pawnE = pawnAtt[e];
    let mob = 0;
    let hits = 0;
    if (t === KNIGHT) {
      for (let i = 0; i < 8; i++) {
        const s = sq + KN[i];
        if (s & 0x88) continue;
        if (zoneE[s] === st) hits++;
        const p = b[s];
        if (p) {
          if (p >> 3 === c) continue;
          const vt = p & 7;
          if (vt === ROOK || vt === QUEEN) thrMinor[c]++;
          if (vt > PAWN && vt < KING && pawnE[s] !== st) hang[c]++;
        }
        if (pawnE[s] === st) continue;
        if (chkN[e][s] === st) safeChk[c] += P.schk_N;
        mob++;
      }
    } else {
      const diag = t !== ROOK;
      const orth = t !== BISHOP;
      for (let pass = 0; pass < 2; pass++) {
        if (pass === 0 ? !diag : !orth) continue;
        const dirs = pass === 0 ? DIAG : ORTH;
        const chk = pass === 0 ? chkD[e] : chkO[e];
        const cw = t === QUEEN ? P.schk_Q : t === BISHOP ? P.schk_B : P.schk_R;
        for (let i = 0; i < 4; i++) {
          const d = dirs[i];
          let s = sq + d;
          while (!(s & 0x88)) {
            if (zoneE[s] === st) hits++;
            const p = b[s];
            if (p) {
              if (p >> 3 !== c) {
                mob++;
                const vt = p & 7;
                if (t === BISHOP) { if (vt === ROOK || vt === QUEEN) thrMinor[c]++; }
                else if (t === ROOK && vt === QUEEN) thrRook[c]++;
                if (vt > PAWN && vt < KING && pawnE[s] !== st) hang[c]++;
              }
              break;
            }
            if (pawnE[s] !== st) {
              mob++;
              if (chk[s] === st) safeChk[c] += cw;
            }
            s += d;
          }
        }
      }
    }
    let dmg = 0;
    let deg = 0;
    if (t === KNIGHT) {
      dmg = (mob - 4) * P.mob_N_mg; deg = (mob - 4) * P.mob_N_eg;
      // Karakol: rakip piyonla atılamayan, kendi piyonuyla korunan, ileri kare
      const rr = c === WHITE ? sq >> 4 : 7 - (sq >> 4);
      if (rr >= 3 && rr <= 5 && pawnAtt[c][sq] === st) {
        const f = sq & 7;
        let safe = true;
        for (let df = -1; df <= 1; df += 2) {
          const ff = f + df + 1;
          if (ff < 1 || ff > 8) continue;
          if (pawnCount[e][ff] && 7 - pawnMinRank[e][ff] > rr) safe = false;
        }
        if (safe) { dmg += P.outpost_mg; deg += P.outpost_eg; }
      }
    } else if (t === BISHOP) { dmg = (mob - 6) * P.mob_B_mg; deg = (mob - 6) * P.mob_B_eg; }
    else if (t === ROOK) { dmg = (mob - 7) * P.mob_R_mg; deg = (mob - 7) * P.mob_R_eg; }
    else { dmg = (mob - 14) * P.mob_Q_mg; deg = (mob - 14) * P.mob_Q_eg; }
    if (pawnAtt[e][sq] === st) { dmg -= P.threat_mg; deg -= P.threat_eg; } // rakip piyon saldırısı altında
    if (t === BISHOP) {
      const n = pawnsOnColor[c][((sq >> 4) + (sq & 7)) & 1]; // kendi renginde duran kendi piyonları: kötü fil
      dmg -= n * P.badbish_mg; deg -= n * P.badbish_eg;
    } else if (t === ROOK) {
      const rr7 = c === WHITE ? sq >> 4 : 7 - (sq >> 4);
      const ek = pos.kingSq[e];
      if (rr7 === 6 && (c === WHITE ? ek >> 4 : 7 - (ek >> 4)) === 7) { dmg += P.rook7_mg; deg += P.rook7_eg; }
    }
    if (c === WHITE) { mg += dmg; eg += deg; } else { mg -= dmg; eg -= deg; }
    if (hits > 0) { attackers[c]++; units[c] += ATT_W[t] + hits; }
  }

  // Tehditler
  mg += (thrMinor[0] - thrMinor[1]) * P.thrminor_mg + (thrRook[0] - thrRook[1]) * P.thrrook_mg + (hang[0] - hang[1]) * P.hang_mg;
  eg += (thrMinor[0] - thrMinor[1]) * P.thrminor_eg + (thrRook[0] - thrRook[1]) * P.thrrook_eg + (hang[0] - hang[1]) * P.hang_eg;

  // Güvenli şah çekme imkânları (orta oyun)
  mg += safeChk[0] - safeChk[1];

  // Şah güvenliği: bölgeye en az 2 taş saldırıyorsa orta oyunda ceza
  for (let c = 0; c < 2; c++) {
    const a = c ^ 1; // saldıran taraf
    if (attackers[a] >= 2) {
      let pen = (units[a] * units[a] * P.kingatt) >> 3;
      if (pen > 220) pen = 220;
      if (c === WHITE) mg -= pen; else mg += pen;
    }
  }

  // At piyonlarla değer kazanır, kale kaybeder (5 piyona göre)
  for (let c = 0; c < 2; c++) {
    const adj = knights[c] * (pawns[c] - 5) * P.npawn_adj - rooks[c] * (pawns[c] - 5) * P.rpawn_adj;
    if (c === WHITE) { mg += adj; eg += adj; } else { mg -= adj; eg -= adj; }
  }

  // Fil çifti
  if (bishops[WHITE] >= 2) { mg += P.bpair_mg; eg += P.bpair_eg; }
  if (bishops[BLACK] >= 2) { mg -= P.bpair_mg; eg -= P.bpair_eg; }

  // Piyon yapısı: saf piyon terimleri önbellekten (yoksa hesaplanıp yazılır)
  const ph = pkLo & PH_MASK;
  let passMask: number;
  if (phLo[ph] === pkLo && phHi[ph] === pkHi) {
    mg += phMg[ph]; eg += phEg[ph]; passMask = phPass[ph];
  } else {
    let pmg0 = 0, peg0 = 0;
    passMask = 0;
    for (let c = 0; c < 2; c++) {
      const sign = c === WHITE ? 1 : -1;
      const o = c ^ 1;
      for (let f = 0; f < 8; f++) {
        const n = pawnCount[c][f + 1];
        if (!n) continue;
        if (n > 1) { pmg0 -= sign * P.doubled_mg * (n - 1); peg0 -= sign * P.doubled_eg * (n - 1); }
        if (!pawnCount[c][f] && !pawnCount[c][f + 2]) { pmg0 -= sign * P.isolated_mg; peg0 -= sign * P.isolated_eg; }
        const rank = pawnMaxRank[c][f + 1];
        let passed = true;
        for (let df = -1; df <= 1 && passed; df++) {
          const ff = f + df + 1;
          if (pawnCount[o][ff] && 7 - pawnMinRank[o][ff] > rank) passed = false;
        }
        if (passed) passMask |= 1 << (f + 8 * c);
      }
    }
    // Bağlı (destekli / yan yana) ve geri piyonlar
    for (let k = 0; k < npw; k++) {
      const code = plistP[k];
      const sq = code & 255;
      const c = (code >> 8) & 1;
      const e = c ^ 1;
      const f = sq & 7;
      const rr = c === WHITE ? sq >> 4 : 7 - (sq >> 4);
      const own = PAWN | (c << 3);
      const sign = c === WHITE ? 1 : -1;
      const supported = pawnAtt[c][sq] === st;
      const phalanx = (!((sq + 1) & 0x88) && b[sq + 1] === own) || (!((sq - 1) & 0x88) && b[sq - 1] === own);
      if (supported || phalanx) {
        const rf = CONN_RF[rr] * (supported && phalanx ? 3 : 2);
        pmg0 += sign * ((P.connected_mg * rf) >> 2);
        peg0 += sign * ((P.connected_eg * rf) >> 2);
      } else if (rr < 6) {
        const behindL = pawnCount[c][f] && pawnMinRank[c][f] <= rr;
        const behindR = pawnCount[c][f + 2] && pawnMinRank[c][f + 2] <= rr;
        if (!behindL && !behindR) {
          const ahead = sq + (c === WHITE ? 16 : -16);
          if (pawnAtt[e][ahead] === st) { pmg0 -= sign * P.backward_mg; peg0 -= sign * P.backward_eg; }
        }
      }
    }
    phLo[ph] = pkLo; phHi[ph] = pkHi; phMg[ph] = pmg0; phEg[ph] = peg0; phPass[ph] = passMask;
    mg += pmg0; eg += peg0;
  }

  // Geçer piyonlar: taşlara ve şahlara bağlı kısım her seferinde
  for (let c = 0; c < 2 && passMask; c++) {
    let bits = (passMask >> (8 * c)) & 255;
    if (!bits) continue;
    const sign = c === WHITE ? 1 : -1;
    const o = c ^ 1;
    const ownK = pos.kingSq[c];
    const oppK = pos.kingSq[o];
    for (let f = 0; f < 8; f++) {
      if (!((bits >> f) & 1)) continue;
      const rank = pawnMaxRank[c][f + 1];
      let pmg = PASSED_MG_S[rank];
      let peg = PASSED_EG_S[rank];
      const sq = (c === WHITE ? rank : 7 - rank) * 16 + f;
      const ahead = sq + (c === WHITE ? 16 : -16);
      if (rank < 7 && b[ahead]) { pmg = (pmg * 2) >> 2; peg = (peg * 2) >> 2; } // önü kapalı
      else if (rank >= 3) {
        const promo = (c === WHITE ? 112 : 0) + f;
        peg += (cheb(oppK, promo) - cheb(ownK, promo)) * rank;
      }
      if (pawnAtt[c][sq] === st) { pmg += P.psup_mg; peg += P.psup_eg; }
      {
        const back = c === WHITE ? -16 : 16;
        let s2 = sq + back;
        while (!(s2 & 0x88) && !b[s2]) s2 += back;
        if (!(s2 & 0x88) && b[s2] === (ROOK | (c << 3))) { pmg += P.rbehind_mg; peg += P.rbehind_eg; }
      }
      if (npm[o] === 0 && P.unstop !== 0) {
        const promo = (c === WHITE ? 112 : 0) + f;
        let free = true;
        for (let s2 = sq + (c === WHITE ? 16 : -16); free && !(s2 & 0x88); s2 += c === WHITE ? 16 : -16) if (b[s2]) free = false;
        if (free) {
          let dist = 7 - rank;
          if (rank === 1) dist--;
          const kd = cheb(oppK, promo) - (pos.turn === o ? 1 : 0);
          if (dist < kd) peg += P.unstop;
        }
      }
      mg += sign * pmg;
      eg += sign * peg;
    }
  }

  // Kalelerde açık / yarı açık dosya
  for (let k = 0; k < np; k++) {
    const code = plist[k];
    if (((code >> 8) & 15) !== ROOK) continue;
    const c = (code >> 12) & 1;
    const f = code & 7;
    const sign = c === WHITE ? 1 : -1;
    if (!pawnCount[c][f + 1]) {
      const open = !pawnCount[c ^ 1][f + 1];
      mg += sign * (open ? P.rookopen_mg : P.rooksemi_mg);
      eg += sign * (open ? P.rookopen_eg : P.rooksemi_eg);
    }
  }

  // Şah çevresindeki açık / yarı açık dosyalar (orta oyun)
  {
    for (let c = 0; c < 2; c++) {
      const kf = pos.kingSq[c] & 7;
      let pen = 0;
      const o2 = c ^ 1;
      for (let f = kf - 1; f <= kf + 1; f++) {
        if (f < 0 || f > 7) continue;
        if (!pawnCount[c][f + 1]) pen += pawnCount[c ^ 1][f + 1] ? P.kfile_semi : P.kfile_open;
        // Piyon fırtınası: rakibin bu dosyadaki en ileri piyonu şahıma ne kadar yakın
        const ar = pawnMaxRank[o2][f + 1];
        if (ar === 3) pen += P.storm_3; else if (ar === 4) pen += P.storm_4; else if (ar === 5) pen += P.storm_5;
      }
      mg += c === WHITE ? -pen : pen;
    }
  }

  // Şah önündeki piyon kalkanı (orta oyun)
  for (let c = 0; c < 2; c++) {
    const ksq = pos.kingSq[c];
    const kr = c === WHITE ? ksq >> 4 : 7 - (ksq >> 4);
    if (kr > 1) continue;
    const kf = ksq & 7;
    const own = c << 3;
    const dir = c === WHITE ? 16 : -16;
    let shield = 0;
    for (let df = -1; df <= 1; df++) {
      const f = kf + df;
      if (f < 0 || f > 7) continue;
      const s1 = ksq + df + dir;
      const s2 = s1 + dir;
      if (b[s1] === (PAWN | own)) shield += 2;
      else if (!(s2 & 0x88) && b[s2] === (PAWN | own)) shield += 1;
    }
    mg += (c === WHITE ? 1 : -1) * shield * P.shield;
  }

  if (phase > 24) phase = 24;
  let score = Math.trunc((mg * phase + eg * (24 - phase)) / 24);

  // Zıt renkli filler: yalnızca birer fil + piyonlar kaldıysa çok beraberliğe yatkın
  if (np === 2 && bishops[0] === 1 && bishops[1] === 1) {
    let c0 = -1, c1 = -1;
    for (let k = 0; k < 2; k++) {
      const code = plist[k];
      const sq = code & 255;
      const col = ((sq >> 4) + (sq & 7)) & 1;
      if (((code >> 12) & 1) === WHITE) c0 = col; else c1 = col;
    }
    if (c0 !== c1) score = Math.trunc((score * 5) / 8);
  }

  // Bitiş oyunu bilgisi: berabere eğilimli ve mat için "mop-up"
  const strong = score > 0 ? WHITE : BLACK;
  const weak = strong ^ 1;
  if (pawns[strong] === 0) {
    if (npm[strong] <= 370 && pawns[weak] === 0) {
      score = 0; // tek hafif taş / yalnız şah: mat imkânsız
    } else if (npm[strong] - npm[weak] < 450) {
      score = Math.trunc(score / 4); // piyonsuz küçük üstünlük: genelde beraberlik
    }
  }
  if (pawns[weak] === 0 && npm[weak] <= 370 && npm[strong] - npm[weak] >= 450 && score !== 0) {
    const wk = pos.kingSq[weak];
    const sk = pos.kingSq[strong];
    const df = Math.max(3 - (wk & 7), (wk & 7) - 4);
    const dr = Math.max(3 - (wk >> 4), (wk >> 4) - 4);
    const bonus = 10 * (df + dr) + 4 * (14 - (Math.abs((wk & 7) - (sk & 7)) + Math.abs((wk >> 4) - (sk >> 4))));
    score += strong === WHITE ? bonus : -bonus;
  }
  return (pos.turn === WHITE ? score : -score) + P.tempo;
}
