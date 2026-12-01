// Vezir C motoru — JS motorunun (src/engine) bitboard'lu, derlenmiş karşılığı.
// Aynı kaynak hem yerel (gcc/clang, veri üretimi ve testler) hem WebAssembly (bot ve uygulama) için derlenir.
// WebAssembly derlemesi libc kullanmaz: zaman ve bilgi çıktısı JS'den içe aktarılır.
// Lisans: GPL-3.0-or-later
#include <stdint.h>
#ifndef PARAMS_H
#define PARAMS_H "params.h"
#endif
#include PARAMS_H

typedef uint64_t U64;
typedef int16_t i16;

// Çok iş parçacıklı arama (Lazy SMP): -DSMP=1 ile arama durumu iş parçacığına özel olur, TT ortaktır.
#ifndef SMP
#define SMP 0
#endif
#if SMP
#define TLS _Thread_local
#else
#define TLS
#endif

#ifdef __wasm__
#define API __attribute__((visibility("default")))
__attribute__((import_module("env"), import_name("now"))) extern double host_now(void);
__attribute__((import_module("env"), import_name("info"))) extern void host_info(int depth, int multipv, int isMate, int value, double nodes, double timeMs, int pvLen);
#define MEMCPY __builtin_memcpy
#define MEMSET __builtin_memset
#else
#define API
#include <string.h>
#include <time.h>
#define MEMCPY memcpy
#define MEMSET memset
static double host_now(void) { struct timespec ts; clock_gettime(CLOCK_MONOTONIC, &ts); return ts.tv_sec * 1000.0 + ts.tv_nsec / 1e6; }
void (*native_info)(int, int, int, int, double, double, int) = 0;
static void host_info(int d, int k, int m, int v, double n, double t, int l) { if (native_info) native_info(d, k, m, v, n, t, l); }
#endif

// ------------------------------------------------------------------ Temel
enum { WHITE = 0, BLACK = 1 };
enum { PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6 };
#define PC(t, c) ((t) | ((c) << 3))
#define F_CAP 1
#define F_EP 2
#define F_CASTLE 4
#define F_DOUBLE 8
#define M_FROM(m) ((m) & 63)
#define M_TO(m) (((m) >> 6) & 63)
#define M_PROMO(m) (((m) >> 12) & 7)
#define M_FLAGS(m) ((m) >> 15)
#define MOVE(f, t, p, fl) ((f) | ((t) << 6) | ((p) << 12) | ((fl) << 15))

static inline int popcnt(U64 b) { return __builtin_popcountll(b); }
static inline int lsb(U64 b) { return __builtin_ctzll(b); }
#define BIT(s) (1ULL << (s))
#define FILE_A 0x0101010101010101ULL
#define RANK_OF(s) ((s) >> 3)
#define FILE_OF(s) ((s) & 7)
static inline int iabs(int x) { return x < 0 ? -x : x; }

// ------------------------------------------------------------------ Saldırı tabloları
static U64 KNIGHT_ATT[64], KING_ATT[64], PAWN_ATT[2][64];
static U64 RMASK[64], BMASK[64], RMAGIC[64], BMAGIC[64];
static int RSHIFT[64], BSHIFT[64], ROFF[64], BOFF[64];
static U64 RTAB[102400], BTAB[5248];

static U64 rng_state = 0x9E3779B97F4A7C15ULL;
static U64 rng64(void) { U64 z = (rng_state += 0x9E3779B97F4A7C15ULL); z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL; z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL; return z ^ (z >> 31); }

static U64 slide(int sq, U64 occ, const int *df, const int *dr) {
  U64 a = 0;
  for (int d = 0; d < 4; d++) {
    int f = FILE_OF(sq) + df[d], r = RANK_OF(sq) + dr[d];
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      int s = r * 8 + f;
      a |= BIT(s);
      if (occ & BIT(s)) break;
      f += df[d]; r += dr[d];
    }
  }
  return a;
}
static const int RDF[4] = {1, -1, 0, 0}, RDR[4] = {0, 0, 1, -1};
static const int BDF[4] = {1, 1, -1, -1}, BDR[4] = {1, -1, 1, -1};

static U64 mask_for(int sq, int rook) {
  U64 m = 0;
  const int *df = rook ? RDF : BDF, *dr = rook ? RDR : BDR;
  for (int d = 0; d < 4; d++) {
    int f = FILE_OF(sq) + df[d], r = RANK_OF(sq) + dr[d];
    while (f + df[d] >= 0 && f + df[d] < 8 && r + dr[d] >= 0 && r + dr[d] < 8) {
      m |= BIT(r * 8 + f);
      f += df[d]; r += dr[d];
    }
  }
  return m;
}

static U64 occ_tmp[4096], att_tmp[4096];
static void find_magic(int sq, int rook) {
  U64 mask = mask_for(sq, rook);
  int bits = popcnt(mask), n = 1 << bits;
  U64 sub = 0;
  for (int i = 0; i < n; i++) { occ_tmp[i] = sub; att_tmp[i] = slide(sq, sub, rook ? RDF : BDF, rook ? RDR : BDR); sub = (sub - mask) & mask; }
  U64 *tab = rook ? RTAB + ROFF[sq] : BTAB + BOFF[sq];
  for (;;) {
    U64 magic = rng64() & rng64() & rng64();
    if (popcnt((mask * magic) & 0xFF00000000000000ULL) < 6) continue;
    for (int i = 0; i < n; i++) tab[i] = 0;
    int ok = 1;
    for (int i = 0; i < n && ok; i++) {
      int idx = (int)((occ_tmp[i] * magic) >> (64 - bits));
      if (tab[idx] == 0) tab[idx] = att_tmp[i];
      else if (tab[idx] != att_tmp[i]) ok = 0;
    }
    if (ok) {
      if (rook) { RMASK[sq] = mask; RMAGIC[sq] = magic; RSHIFT[sq] = 64 - bits; }
      else { BMASK[sq] = mask; BMAGIC[sq] = magic; BSHIFT[sq] = 64 - bits; }
      return;
    }
  }
}
static U64 BETWEEN[64][64]; // iki kare arasındaki kareler (aynı hat/çapraz üzerindeyse)
static inline U64 rook_att(int sq, U64 occ) { return RTAB[ROFF[sq] + (int)(((occ & RMASK[sq]) * RMAGIC[sq]) >> RSHIFT[sq])]; }
static inline U64 bishop_att(int sq, U64 occ) { return BTAB[BOFF[sq] + (int)(((occ & BMASK[sq]) * BMAGIC[sq]) >> BSHIFT[sq])]; }

static void init_attacks(void) {
  for (int s = 0; s < 64; s++) {
    int f = FILE_OF(s), r = RANK_OF(s);
    static const int kn[8][2] = {{1, 2}, {2, 1}, {2, -1}, {1, -2}, {-1, -2}, {-2, -1}, {-2, 1}, {-1, 2}};
    KNIGHT_ATT[s] = KING_ATT[s] = 0;
    for (int i = 0; i < 8; i++) { int ff = f + kn[i][0], rr = r + kn[i][1]; if (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) KNIGHT_ATT[s] |= BIT(rr * 8 + ff); }
    for (int df = -1; df <= 1; df++) for (int dr = -1; dr <= 1; dr++) {
      if (!df && !dr) continue;
      int ff = f + df, rr = r + dr;
      if (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) KING_ATT[s] |= BIT(rr * 8 + ff);
    }
    PAWN_ATT[0][s] = PAWN_ATT[1][s] = 0;
    if (r < 7) { if (f > 0) PAWN_ATT[0][s] |= BIT(s + 7); if (f < 7) PAWN_ATT[0][s] |= BIT(s + 9); }
    if (r > 0) { if (f > 0) PAWN_ATT[1][s] |= BIT(s - 9); if (f < 7) PAWN_ATT[1][s] |= BIT(s - 7); }
  }
  int ro = 0, bo = 0;
  for (int s = 0; s < 64; s++) {
    ROFF[s] = ro; ro += 1 << popcnt(mask_for(s, 1));
    BOFF[s] = bo; bo += 1 << popcnt(mask_for(s, 0));
  }
  for (int s = 0; s < 64; s++) { find_magic(s, 1); find_magic(s, 0); }
  for (int a = 0; a < 64; a++) for (int b = 0; b < 64; b++) {
    BETWEEN[a][b] = 0;
    if (a == b) continue;
    if (rook_att(a, 0) & BIT(b)) BETWEEN[a][b] = rook_att(a, BIT(b)) & rook_att(b, BIT(a));
    else if (bishop_att(a, 0) & BIT(b)) BETWEEN[a][b] = bishop_att(a, BIT(b)) & bishop_att(b, BIT(a));
  }
}

// ------------------------------------------------------------------ Zobrist
static U64 Z_PC[16][64], Z_CASTLE[16], Z_EP[8], Z_SIDE;
static void init_zobrist(void) {
  rng_state = 0x1234567890ABCDEFULL;
  for (int p = 0; p < 16; p++) for (int s = 0; s < 64; s++) Z_PC[p][s] = rng64();
  for (int i = 0; i < 16; i++) Z_CASTLE[i] = rng64();
  for (int i = 0; i < 8; i++) Z_EP[i] = rng64();
  Z_SIDE = rng64();
}

// ------------------------------------------------------------------ Konum
#include "nnue.h"

typedef struct {
  U64 bb[16];      // taş koduna göre (tür | renk << 3)
  U64 occ[2], all;
  uint8_t board[64];
  int side, castle, ep, half, full;
  int ksq[2];
  U64 key, pkey;   // tam anahtar, piyon anahtarı
  Acc acc;         // NNUE akümülatörü (nnue.h)
} Pos;

static int CASTLE_MASK[64];

static inline void put(Pos *p, int pc, int s) {
  p->board[s] = (uint8_t)pc; p->bb[pc] |= BIT(s); p->occ[pc >> 3] |= BIT(s); p->all |= BIT(s);
  p->key ^= Z_PC[pc][s];
  if ((pc & 7) == PAWN) p->pkey ^= Z_PC[pc][s];
}
static inline void del(Pos *p, int pc, int s) {
  p->board[s] = 0; p->bb[pc] &= ~BIT(s); p->occ[pc >> 3] &= ~BIT(s); p->all &= ~BIT(s);
  p->key ^= Z_PC[pc][s];
  if ((pc & 7) == PAWN) p->pkey ^= Z_PC[pc][s];
}

static int attacked(const Pos *p, int sq, int by) {
  if (PAWN_ATT[by ^ 1][sq] & p->bb[PC(PAWN, by)]) return 1;
  if (KNIGHT_ATT[sq] & p->bb[PC(KNIGHT, by)]) return 1;
  if (KING_ATT[sq] & p->bb[PC(KING, by)]) return 1;
  U64 bq = p->bb[PC(BISHOP, by)] | p->bb[PC(QUEEN, by)];
  if (bq && (bishop_att(sq, p->all) & bq)) return 1;
  U64 rq = p->bb[PC(ROOK, by)] | p->bb[PC(QUEEN, by)];
  if (rq && (rook_att(sq, p->all) & rq)) return 1;
  return 0;
}
static inline int in_check(const Pos *p) { return attacked(p, p->ksq[p->side], p->side ^ 1); }

static U64 attackers_to(const Pos *p, int sq, U64 occ) {
  return (PAWN_ATT[BLACK][sq] & p->bb[PC(PAWN, WHITE)]) | (PAWN_ATT[WHITE][sq] & p->bb[PC(PAWN, BLACK)]) |
         (KNIGHT_ATT[sq] & (p->bb[PC(KNIGHT, 0)] | p->bb[PC(KNIGHT, 1)])) |
         (KING_ATT[sq] & (p->bb[PC(KING, 0)] | p->bb[PC(KING, 1)])) |
         (bishop_att(sq, occ) & (p->bb[PC(BISHOP, 0)] | p->bb[PC(BISHOP, 1)] | p->bb[PC(QUEEN, 0)] | p->bb[PC(QUEEN, 1)])) |
         (rook_att(sq, occ) & (p->bb[PC(ROOK, 0)] | p->bb[PC(ROOK, 1)] | p->bb[PC(QUEEN, 0)] | p->bb[PC(QUEEN, 1)]));
}

static int parse_fen(Pos *p, const char *fen) {
  MEMSET(p, 0, sizeof(Pos));
  int r = 7, f = 0;
  const char *c = fen;
  while (*c == ' ') c++;
  for (; *c && *c != ' '; c++) {
    if (*c == '/') { r--; f = 0; continue; }
    if (*c >= '1' && *c <= '8') { f += *c - '0'; continue; }
    int t = 0, col = (*c >= 'a') ? BLACK : WHITE;
    switch (*c | 32) { case 'p': t = PAWN; break; case 'n': t = KNIGHT; break; case 'b': t = BISHOP; break; case 'r': t = ROOK; break; case 'q': t = QUEEN; break; case 'k': t = KING; break; default: return 0; }
    if (r < 0 || f > 7) return 0;
    put(p, PC(t, col), r * 8 + f);
    if (t == KING) p->ksq[col] = r * 8 + f;
    f++;
  }
  if (popcnt(p->bb[PC(KING, 0)]) != 1 || popcnt(p->bb[PC(KING, 1)]) != 1) return 0;
  while (*c == ' ') c++;
  p->side = (*c == 'b') ? BLACK : WHITE;
  if (*c) c++;
  while (*c == ' ') c++;
  p->castle = 0;
  for (; *c && *c != ' '; c++) {
    if (*c == 'K') p->castle |= 1; else if (*c == 'Q') p->castle |= 2; else if (*c == 'k') p->castle |= 4; else if (*c == 'q') p->castle |= 8;
  }
  // Yalnızca şah ve kale yerindeyse rok hakkı geçerli
  if (p->board[4] != PC(KING, WHITE)) p->castle &= ~3;
  if (p->board[60] != PC(KING, BLACK)) p->castle &= ~12;
  if (p->board[7] != PC(ROOK, WHITE)) p->castle &= ~1;
  if (p->board[0] != PC(ROOK, WHITE)) p->castle &= ~2;
  if (p->board[63] != PC(ROOK, BLACK)) p->castle &= ~4;
  if (p->board[56] != PC(ROOK, BLACK)) p->castle &= ~8;
  while (*c == ' ') c++;
  p->ep = -1;
  if (*c >= 'a' && *c <= 'h' && c[1] >= '1' && c[1] <= '8') {
    int s = (c[1] - '1') * 8 + (c[0] - 'a');
    // Yalnızca gerçekten geçerken alınabiliyorsa (JS motoruyla aynı anahtar için)
    if (PAWN_ATT[p->side ^ 1][s] & p->bb[PC(PAWN, p->side)]) p->ep = s;
    c += 2;
  } else if (*c) c++;
  while (*c == ' ') c++;
  p->half = 0; p->full = 1;
  if (*c >= '0' && *c <= '9') { int h = 0; while (*c >= '0' && *c <= '9') h = h * 10 + (*c++ - '0'); p->half = h; }
  while (*c == ' ') c++;
  if (*c >= '0' && *c <= '9') { int h = 0; while (*c >= '0' && *c <= '9') h = h * 10 + (*c++ - '0'); p->full = h > 0 ? h : 1; }
  if (p->side) p->key ^= Z_SIDE;
  p->key ^= Z_CASTLE[p->castle];
  if (p->ep >= 0) p->key ^= Z_EP[p->ep & 7];
  // Sırada olmayan taraf şahta olamaz
  if (attacked(p, p->ksq[p->side ^ 1], p->side)) return 0;
  nnue_refresh(p);
  return 1;
}

// Hamle yapar (kopyala-yap): q = p + hamle. Yasadışıysa 0.
#define POS_COPY(q, p) MEMCPY((q), (p), nnue_on ? sizeof(Pos) : __builtin_offsetof(Pos, acc))
static int make_move_x(const Pos *p, Pos *q, int m, int checkLegal) {
  POS_COPY(q, p);
  int from = M_FROM(m), to = M_TO(m), promo = M_PROMO(m), fl = M_FLAGS(m);
  int us = p->side, them = us ^ 1;
  int pc = p->board[from];
  int cap = p->board[to];
  NnueDelta nd; nd.n_add = nd.n_sub = 0;
  if (q->ep >= 0) q->key ^= Z_EP[q->ep & 7];
  q->ep = -1;
  q->key ^= Z_CASTLE[q->castle];
  if (fl & F_EP) {
    int cs = to + (us == WHITE ? -8 : 8);
    del(q, PC(PAWN, them), cs); NNUE_SUB(nd, PC(PAWN, them), cs);
  } else if (cap) {
    del(q, cap, to); NNUE_SUB(nd, cap, to);
  }
  del(q, pc, from); NNUE_SUB(nd, pc, from);
  int np = promo ? PC(promo, us) : pc;
  put(q, np, to); NNUE_ADD(nd, np, to);
  if ((pc & 7) == KING) {
    q->ksq[us] = to;
    if (fl & F_CASTLE) {
      int rf, rt;
      if (to > from) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
      del(q, PC(ROOK, us), rf); NNUE_SUB(nd, PC(ROOK, us), rf);
      put(q, PC(ROOK, us), rt); NNUE_ADD(nd, PC(ROOK, us), rt);
    }
  }
  if (checkLegal && attacked(q, q->ksq[us], them)) return 0;
  q->castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
  q->key ^= Z_CASTLE[q->castle];
  if (fl & F_DOUBLE) {
    int e = (from + to) >> 1;
    if (PAWN_ATT[us][e] & q->bb[PC(PAWN, them)]) { q->ep = e; q->key ^= Z_EP[e & 7]; }
  }
  q->half = ((pc & 7) == PAWN || cap || (fl & F_EP)) ? 0 : p->half + 1;
  if (us == BLACK) q->full++;
  q->side = them;
  q->key ^= Z_SIDE;
  nnue_update(p, q, &nd, (pc & 7) == KING);
  return 1;
}

static inline int make_move(const Pos *p, Pos *q, int m) { return make_move_x(p, q, m, 1); }

// Kendi şahına açmazlı taşlar
static U64 pinned_mask(const Pos *p) {
  int us = p->side, them = us ^ 1, k = p->ksq[us];
  U64 pinned = 0;
  U64 snipers = (rook_att(k, 0) & (p->bb[PC(ROOK, them)] | p->bb[PC(QUEEN, them)])) |
                (bishop_att(k, 0) & (p->bb[PC(BISHOP, them)] | p->bb[PC(QUEEN, them)]));
  while (snipers) {
    int s = lsb(snipers); snipers &= snipers - 1;
    U64 btw = BETWEEN[k][s] & p->all;
    if (btw && !(btw & (btw - 1)) && (btw & p->occ[us])) pinned |= btw;
  }
  return pinned;
}

// Hamle yapılmadan rakip şaha şah çekip çekmediği (rok ve geçerken almada -1: bilinmiyor)
static int gives_check(const Pos *p, int m) {
  int fl = M_FLAGS(m);
  if (fl & (F_CASTLE | F_EP)) return -1;
  int us = p->side, them = us ^ 1, from = M_FROM(m), to = M_TO(m);
  int ek = p->ksq[them];
  int t = M_PROMO(m) ? M_PROMO(m) : (p->board[from] & 7);
  if (t == PAWN && (PAWN_ATT[us][to] & BIT(ek))) return 1;
  if (t == KNIGHT && (KNIGHT_ATT[to] & BIT(ek))) return 1;
  U64 occ = (p->all ^ BIT(from)) | BIT(to);
  U64 bq = (p->bb[PC(BISHOP, us)] | p->bb[PC(QUEEN, us)]) & ~BIT(from);
  U64 rq = (p->bb[PC(ROOK, us)] | p->bb[PC(QUEEN, us)]) & ~BIT(from);
  if (t == BISHOP || t == QUEEN) bq |= BIT(to);
  if (t == ROOK || t == QUEEN) rq |= BIT(to);
  if (bishop_att(ek, occ) & bq) return 1;
  if (rook_att(ek, occ) & rq) return 1;
  return 0;
}

static void make_null(const Pos *p, Pos *q) {
  POS_COPY(q, p);
  if (q->ep >= 0) { q->key ^= Z_EP[q->ep & 7]; q->ep = -1; }
  q->side ^= 1; q->key ^= Z_SIDE; q->half++;
}

// Sözde-yasal hamle üretimi. caps: yalnız almalar + vezir terfileri (sakin arama).
static int gen_moves(const Pos *p, int *out, int caps) {
  int n = 0, us = p->side, them = us ^ 1;
  U64 own = p->occ[us], opp = p->occ[them], empty = ~p->all;
  U64 targets = caps ? opp : ~own;
  // Piyonlar
  U64 pawns = p->bb[PC(PAWN, us)];
  int fwd = us == WHITE ? 8 : -8;
  int promoRank = us == WHITE ? 6 : 1, startRank = us == WHITE ? 1 : 6;
  while (pawns) {
    int s = lsb(pawns); pawns &= pawns - 1;
    int r = RANK_OF(s), one = s + fwd;
    if (empty & BIT(one)) {
      if (r == promoRank) {
        out[n++] = MOVE(s, one, QUEEN, 0);
        if (!caps) { out[n++] = MOVE(s, one, KNIGHT, 0); out[n++] = MOVE(s, one, ROOK, 0); out[n++] = MOVE(s, one, BISHOP, 0); }
      } else if (!caps) {
        out[n++] = MOVE(s, one, 0, 0);
        if (r == startRank && (empty & BIT(one + fwd))) out[n++] = MOVE(s, one + fwd, 0, F_DOUBLE);
      }
    }
    U64 a = PAWN_ATT[us][s] & opp;
    while (a) {
      int t = lsb(a); a &= a - 1;
      if (r == promoRank) {
        out[n++] = MOVE(s, t, QUEEN, F_CAP);
        if (!caps) { out[n++] = MOVE(s, t, KNIGHT, F_CAP); out[n++] = MOVE(s, t, ROOK, F_CAP); out[n++] = MOVE(s, t, BISHOP, F_CAP); }
      } else out[n++] = MOVE(s, t, 0, F_CAP);
    }
    if (p->ep >= 0 && (PAWN_ATT[us][s] & BIT(p->ep))) out[n++] = MOVE(s, p->ep, 0, F_CAP | F_EP);
  }
  for (int t = KNIGHT; t <= KING; t++) {
    U64 bb = p->bb[PC(t, us)];
    while (bb) {
      int s = lsb(bb); bb &= bb - 1;
      U64 a;
      switch (t) {
        case KNIGHT: a = KNIGHT_ATT[s]; break;
        case BISHOP: a = bishop_att(s, p->all); break;
        case ROOK: a = rook_att(s, p->all); break;
        case QUEEN: a = bishop_att(s, p->all) | rook_att(s, p->all); break;
        default: a = KING_ATT[s]; break;
      }
      a &= targets;
      while (a) { int d = lsb(a); a &= a - 1; out[n++] = MOVE(s, d, 0, (opp & BIT(d)) ? F_CAP : 0); }
    }
  }
  if (!caps && p->castle) {
    if (us == WHITE) {
      if ((p->castle & 1) && !(p->all & (BIT(5) | BIT(6))) && !attacked(p, 4, BLACK) && !attacked(p, 5, BLACK) && !attacked(p, 6, BLACK)) out[n++] = MOVE(4, 6, 0, F_CASTLE);
      if ((p->castle & 2) && !(p->all & (BIT(1) | BIT(2) | BIT(3))) && !attacked(p, 4, BLACK) && !attacked(p, 3, BLACK) && !attacked(p, 2, BLACK)) out[n++] = MOVE(4, 2, 0, F_CASTLE);
    } else {
      if ((p->castle & 4) && !(p->all & (BIT(61) | BIT(62))) && !attacked(p, 60, WHITE) && !attacked(p, 61, WHITE) && !attacked(p, 62, WHITE)) out[n++] = MOVE(60, 62, 0, F_CASTLE);
      if ((p->castle & 8) && !(p->all & (BIT(57) | BIT(58) | BIT(59))) && !attacked(p, 60, WHITE) && !attacked(p, 59, WHITE) && !attacked(p, 58, WHITE)) out[n++] = MOVE(60, 58, 0, F_CASTLE);
    }
  }
  return n;
}

static void move_uci(int m, char *buf) {
  buf[0] = 'a' + FILE_OF(M_FROM(m)); buf[1] = '1' + RANK_OF(M_FROM(m));
  buf[2] = 'a' + FILE_OF(M_TO(m)); buf[3] = '1' + RANK_OF(M_TO(m));
  int p = M_PROMO(m);
  if (p) { buf[4] = " pnbrqk"[p]; buf[5] = 0; } else buf[4] = 0;
}

// UCI metnini bu konumdaki yasal hamleye çevirir; yoksa 0
static int parse_move(const Pos *p, const char *s) {
  int mv[256], n = gen_moves(p, mv, 0);
  char b[8];
  for (int i = 0; i < n; i++) {
    move_uci(mv[i], b);
    int k = 0; while (b[k] && b[k] == s[k]) k++;
    if (b[k] == 0 && (s[k] == 0 || s[k] == ' ')) { Pos t; if (make_move(p, &t, mv[i])) return mv[i]; }
  }
  return 0;
}

static int insufficient(const Pos *p) {
  if (p->bb[PC(PAWN, 0)] | p->bb[PC(PAWN, 1)] | p->bb[PC(ROOK, 0)] | p->bb[PC(ROOK, 1)] | p->bb[PC(QUEEN, 0)] | p->bb[PC(QUEEN, 1)]) return 0;
  U64 kn = p->bb[PC(KNIGHT, 0)] | p->bb[PC(KNIGHT, 1)], bi = p->bb[PC(BISHOP, 0)] | p->bb[PC(BISHOP, 1)];
  int minors = popcnt(kn) + popcnt(bi);
  if (minors <= 1) return 1;
  const U64 DARK = 0xAA55AA55AA55AA55ULL;
  return kn == 0 && (!(bi & DARK) || !(bi & ~DARK));
}

// ------------------------------------------------------------------ Değerlendirme (JS eval.ts'nin birebir karşılığı)
#include "kpk.h"
#include "hce.h"

// ------------------------------------------------------------------ Arama
#include "search.h"

// ------------------------------------------------------------------ Veri üretimi (NNUE)
#include "datagen.h"
