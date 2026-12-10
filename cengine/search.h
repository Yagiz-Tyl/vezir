// Arama: src/engine/search.ts'nin karşılığı (PVS, aspirasyon, TT, boş hamle, LMR/LMP, SEE, geçmiş tabloları).
#define INF 32000
#define MATE 30000
#define MAX_PLY 96
#ifndef TT_BITS
#define TT_BITS 21
#endif
#define TT_SIZE (1u << TT_BITS)
#define NO_EVAL (-32768)
enum { EXACT = 0, LOWER = 1, UPPER = 2 };
static const int SEE_VAL[7] = {0, 100, 320, 330, 500, 900, 20000};
// Deney anahtarları (gece testi adayları -D ile derlenir)
#ifndef SINGULAR
#define SINGULAR 0
#endif
#ifndef CORRHIST
#define CORRHIST 0
#endif
#ifndef HISTPRUNE
#define HISTPRUNE 0
#endif
// Tam SEE budaması (VARSAYILAN AÇIK, 10 Ara 2026: gece testi main + net 3'e karşı 4000 oyun +8,9 ± 7,5 Elo, kabul edildi):
// sığ derinlikte SEE eşiğin altındaki sessiz/alma hamleleri atlanır, eski "piyonun vurduğu kareye taş" ve
// "kötü alma" sezgilerinin yerine geçer. Eski davranış: SEE_PRUNE=0.
#ifndef SEE_PRUNE
#define SEE_PRUNE 1
#endif
#ifndef SEE_Q
#define SEE_Q 60
#endif
#ifndef SEE_C
#define SEE_C 25
#endif
// İleri futility derinliği ve payı (varsayılan eski değerler: derinlik ≤ 4, pay 90 + 90·derinlik)
#ifndef FUT_DEPTH
#define FUT_DEPTH 4
#endif
#ifndef FUT_BASE
#define FUT_BASE 90
#endif
#ifndef FUT_MUL
#define FUT_MUL 90
#endif
#ifndef RFP_MARGIN
#define RFP_MARGIN 110
#endif
#ifndef RFP_MARGIN_IMP
#define RFP_MARGIN_IMP 85
#endif
#ifndef LMR_HIST_DIV
#define LMR_HIST_DIV 6000
#endif

typedef struct { uint32_t key; int32_t move; i16 score, eval; int8_t depth; uint8_t flag; uint16_t pad; } TTE;
static TTE tt[TT_SIZE];
static uint16_t tt_gen = 0; // arama kuşağı: eski aramaların kayıtları öncelikle değiştirilir

#if SMP
// Büyük arama tabloları iş parçacığı başına bir yapıda (TLS görüntüsü küçük kalsın diye TLS'te yalnız işaretçi var).
#ifndef SMP_TD_MAX
#define SMP_TD_MAX 4
#endif
typedef struct {
  int32_t history_t[2 * 64 * 64];
  int32_t killers[MAX_PLY * 2];
  int32_t counter_t[16 * 64];
  i16 cont_t[16 * 64 * 16 * 64];
  i16 caphist[16 * 64 * 8];
  U64 ec_key[1 << 16];
  i16 ec_val[1 << 16];
  int pv_table[MAX_PLY * MAX_PLY];
  int pv_len[MAX_PLY + 4];
  int mbuf[MAX_PLY + 8][256];
  int sbuf[MAX_PLY + 8][256];
  i16 eval_stack[MAX_PLY + 8];
  int tried_q[MAX_PLY + 8][64];
  int tried_c[MAX_PLY + 8][64];
  int tried_cap[MAX_PLY + 8][32];
  uint8_t mv_pc[MAX_PLY + 8];
  uint8_t mv_to[MAX_PLY + 8];
  Pos stk[MAX_PLY + 8];
  int skip_move[MAX_PLY + 8];
  int16_t corr_t[2][16384];
  U64 keys[2048 + MAX_PLY + 8];
} ThreadData;
static ThreadData td_all[SMP_TD_MAX];
static TLS ThreadData *td = &td_all[0];
#define history_t (td->history_t)
#define killers (td->killers)
#define counter_t (td->counter_t)
#define cont_t (td->cont_t)
#define caphist (td->caphist)
#define ec_key (td->ec_key)
#define ec_val (td->ec_val)
#define pv_table (td->pv_table)
#define pv_len (td->pv_len)
#define mbuf (td->mbuf)
#define sbuf (td->sbuf)
#define eval_stack (td->eval_stack)
#define tried_q (td->tried_q)
#define tried_c (td->tried_c)
#define tried_cap (td->tried_cap)
#define mv_pc (td->mv_pc)
#define mv_to (td->mv_to)
#define stk (td->stk)
#define skip_move (td->skip_move)
#define corr_t (td->corr_t)
#define keys (td->keys)
#else
static int32_t history_t[2 * 64 * 64];
static int32_t killers[MAX_PLY * 2];
static int32_t counter_t[16 * 64];
static i16 cont_t[16 * 64 * 16 * 64];
static i16 caphist[16 * 64 * 8];
static U64 ec_key[1 << 16];
static i16 ec_val[1 << 16];
static int pv_table[MAX_PLY * MAX_PLY], pv_len[MAX_PLY + 4];
static int mbuf[MAX_PLY + 8][256], sbuf[MAX_PLY + 8][256];
static i16 eval_stack[MAX_PLY + 8];
static int tried_q[MAX_PLY + 8][64], tried_c[MAX_PLY + 8][64], tried_cap[MAX_PLY + 8][32];
static uint8_t mv_pc[MAX_PLY + 8], mv_to[MAX_PLY + 8];
static Pos stk[MAX_PLY + 8];
static int skip_move[MAX_PLY + 8];
static int16_t corr_t[2][16384];
static U64 keys[2048 + MAX_PLY + 8];
#endif
static TLS int sp = 0; // keys[0..sp-1]: önceki konumların anahtarları (oyun geçmişi + arama yolu)

static TLS double s_nodes, s_node_limit, s_deadline, s_start;
static TLS int s_stopped, s_completed;
static TLS int root_excl[256], n_root_excl;
static TLS int multi_excl[256], n_multi_excl;
static TLS char pv_text[4096];

// ---- Lazy SMP: yardımcı iş parçacıkları aynı kökü kendi geçmiş tablolarıyla arar, yalnız TT ortaktır.
// Ana iş parçacığı (s_tid 0) süreyi yönetir ve sonucu verir; bitince smp_abort ile yardımcıları durdurur.
static TLS int s_tid = 0;
static int smp_threads = 1;
static int smp_abort = 0;
static U64 smp_keys[2048 + MAX_PLY + 8];
static int smp_sp = 0, smp_maxdepth = 64, smp_excl[256], smp_n_excl = 0;

static void tt_clear(void) { for (unsigned i = 0; i < TT_SIZE; i++) { tt[i].depth = -1; tt[i].key = 0; } }
static void search_clear(void) {
  tt_clear();
  MEMSET(history_t, 0, sizeof history_t); MEMSET(killers, 0, sizeof killers); MEMSET(counter_t, 0, sizeof counter_t);
  MEMSET(ec_key, 0, sizeof ec_key); MEMSET(caphist, 0, sizeof caphist); MEMSET(cont_t, 0, sizeof cont_t);
  MEMSET(corr_t, 0, sizeof corr_t); MEMSET(skip_move, 0, sizeof skip_move);
}

static inline int evaluate(Pos *p) {
  if (nnue_on) return nnue_eval_acc(p->acc.v, p->side);
  return hce_eval(p);
}
// Deneme (varsayılan kapalı). 6 Aralık kendi kendine maç, 60 ms/hamle, tam geçmiş, gerçek kurallar:
//   DRAWISH_SCALE + RULE50_SCALE birlikte: 760 oyun, -9 ± 19 Elo, üstünken beraberlik artmış → kapalı.
//   Yalnız RULE50_SCALE: 760 oyun, -4 ± 18 Elo (nötr); üstünken beraberlik %22 → %16.5 ama puana yansımadı → kapalı.
//   Açmak için: EXTRA="-DRULE50_SCALE=1" cengine/build.sh ...  (daha uzun süreli maçta yeniden denenebilir)
#ifndef DRAWISH_SCALE
#define DRAWISH_SCALE 0
#endif
#ifndef RULE50_SCALE
#define RULE50_SCALE 0
#endif
// Ağın bilmediği beraberliğe yakın oyun sonları: üstün tarafın değerlendirmesi kısılır (64 = olduğu gibi).
// - Zıt renkli filler, başka taş yok: 1/2 (piyon farkı çoğu zaman yetmez)
// - Üstün tarafın piyonu yok ve taş üstünlüğü en çok bir hafif taş kadar (KR-KN, KR-KB, KQ-KR+hafif...): 1/8
// - Üstün tarafın piyonu yok, yalnız iki atı var: 0'a yakın
static int drawish_scale(const Pos *p, int v) {
  int strong = (v > 0) == (p->side == WHITE) ? WHITE : BLACK, weak = strong ^ 1;
  static const int VAL[7] = { 0, 100, 320, 330, 500, 950, 0 };
  int npm[2] = { 0, 0 };
  for (int c = 0; c < 2; c++) for (int t = KNIGHT; t <= QUEEN; t++) npm[c] += VAL[t] * popcnt(p->bb[PC(t, c)]);
  U64 sp_ = p->bb[PC(PAWN, strong)];
  if (!sp_) {
    if (npm[strong] - npm[weak] <= 350) return 8;
    if (npm[strong] == 2 * VAL[KNIGHT] && popcnt(p->bb[PC(KNIGHT, strong)]) == 2 && !p->bb[PC(PAWN, weak)]) return 2;
  }
  const U64 DARK = 0xAA55AA55AA55AA55ULL;
  U64 wb = p->bb[PC(BISHOP, WHITE)], bb_ = p->bb[PC(BISHOP, BLACK)];
  if (npm[WHITE] == VAL[BISHOP] && npm[BLACK] == VAL[BISHOP] && popcnt(wb) == 1 && popcnt(bb_) == 1 && !(wb & DARK) != !(bb_ & DARK)) return 32;
  return 64;
}
static inline int eval_cached(Pos *p) {
  int i = (int)(p->key & 0xffff);
  int v;
  if (ec_key[i] == p->key) v = ec_val[i];
  else {
    v = evaluate(p);
#if DRAWISH_SCALE
    if (v) v = v * drawish_scale(p, v) / 64;
#endif
    ec_key[i] = p->key; ec_val[i] = (i16)v;
  }
#if RULE50_SCALE
  // 50 hamle kuralı yaklaştıkça değerlendirme sıfıra doğru çekilir: kazançlı konumda boş dolaşmak yerine
  // piyon sürmeyi / taş almayı (sayacı sıfırlayan hamleleri) tercih etsin.
  if (p->half > 8) v = v * (220 - p->half) / 212;
#endif
  return v;
}

// Dışarıdan durdurma (yerel UCI: "stop", "ponderhit" sonrası süre). WebAssembly'de kullanılmaz.
static volatile int ext_stop = 0;
static volatile double ext_deadline = 1e300;
// Yumuşak süre sınırı (ms, 0 = kapalı): bir iterasyon bittiğinde bu kadar süre geçtiyse yenisine başlanmaz.
// Sert sınır movetime'dır (s_deadline). Yalnız ana iş parçacığı bakar.
static volatile double ext_soft_ms = 0;
// Beraberlik değeri (contempt, santipiyon): kökteki taraf için tekrar / 50 hamle beraberliği -contempt sayılır.
// Rakibin süresi azken beraberliğe razı olmamak için (0 = normal).
static volatile int contempt_cp = 0, contempt_side = 0;
API void cv_set_soft(double ms) { ext_soft_ms = ms > 0 ? ms : 0; }
API void cv_set_contempt(int cp) { contempt_cp = cp; }
static inline int draw_score(const Pos *p) { return contempt_cp == 0 ? 0 : p->side == contempt_side ? -contempt_cp : contempt_cp; }
static inline void check_time(void) {
#if SMP
  if (__atomic_load_n(&smp_abort, __ATOMIC_RELAXED)) { s_stopped = 1; return; }
#endif
  if (s_completed >= 1 && (s_nodes >= s_node_limit || ext_stop || host_now() >= (s_deadline < ext_deadline ? s_deadline : ext_deadline))) s_stopped = 1;
}

static int is_rep(const Pos *p) {
  int limit = sp - p->half; if (limit < 0) limit = 0;
  for (int j = sp - 2; j >= limit; j -= 2) if (keys[j] == p->key) return 1;
  return 0;
}

static int see(const Pos *p, int m) {
  int from = M_FROM(m), to = M_TO(m), ep = (M_FLAGS(m) & F_EP) != 0;
  int gain[40];
  int mover = p->board[from];
  gain[0] = ep ? 100 : SEE_VAL[p->board[to] & 7];
  int attackerVal = SEE_VAL[mover & 7];
  U64 occ = p->all ^ BIT(from);
  if (ep) occ ^= BIT(to + ((mover >> 3) == WHITE ? -8 : 8));
  occ |= BIT(to);
  U64 bq = p->bb[PC(BISHOP, 0)] | p->bb[PC(BISHOP, 1)] | p->bb[PC(QUEEN, 0)] | p->bb[PC(QUEEN, 1)];
  U64 rq = p->bb[PC(ROOK, 0)] | p->bb[PC(ROOK, 1)] | p->bb[PC(QUEEN, 0)] | p->bb[PC(QUEEN, 1)];
  U64 att = attackers_to(p, to, occ) & occ;
  int side = (mover >> 3) ^ 1, d = 0;
  while (d < 30) {
    U64 mine = att & p->occ[side] & occ;
    if (!mine) break;
    int t, s = -1;
    for (t = PAWN; t <= KING; t++) { U64 x = mine & p->bb[PC(t, side)]; if (x) { s = lsb(x); break; } }
    if (s < 0) break;
    if (t == KING && (att & p->occ[side ^ 1] & occ & ~BIT(to))) break;
    d++;
    gain[d] = attackerVal - gain[d - 1];
    attackerVal = SEE_VAL[t];
    occ ^= BIT(s);
    att |= (bishop_att(to, occ) & bq) | (rook_att(to, occ) & rq);
    att &= occ;
    side ^= 1;
  }
  while (d > 0) { int x = -gain[d - 1]; gain[d - 1] = -(x > gain[d] ? x : gain[d]); d--; }
  return gain[0];
}

static inline int hist_index(const Pos *p, int m) { return (p->side * 64 + M_FROM(m)) * 64 + M_TO(m); }
static inline int cap_index(const Pos *p, int m) {
  int victim = (M_FLAGS(m) & F_EP) ? PAWN : (p->board[M_TO(m)] & 7);
  return ((p->board[M_FROM(m)] & 15) * 64 + M_TO(m)) * 8 + victim;
}
static inline void upd_hist(int idx, int bonus) { int h = history_t[idx], b = bonus * 16; history_t[idx] = h + b - ((h * iabs(b)) >> 14); }
static inline void upd_cont(int idx, int bonus) { int h = cont_t[idx], b = bonus * 16; cont_t[idx] = (i16)(h + b - ((h * iabs(b)) >> 14)); }
static inline void upd_cap(int idx, int bonus) { int h = caphist[idx], b = bonus * 16; caphist[idx] = (i16)(h + b - ((h * iabs(b)) >> 14)); }

static int score_move(const Pos *p, int m, int ttMove, int ply, int ctx, int counterMove) {
  if (m == ttMove) return 2000000;
  int fl = M_FLAGS(m);
  if (fl & F_CAP) {
    int victim = (fl & F_EP) ? PAWN : (p->board[M_TO(m)] & 7);
    int attacker = p->board[M_FROM(m)] & 7;
    int mvv = victim * 16 - attacker;
    int ch = caphist[cap_index(p, m)] >> 3;
    if (victim < attacker && !M_PROMO(m) && see(p, m) < 0) return -1000000 + mvv * 2048 + ch;
    return 1000000 + mvv * 2048 + ch;
  }
  int promo = M_PROMO(m);
  if (promo) return promo == QUEEN ? 950000 : -900000 + promo;
  if (m == killers[ply * 2]) return 800000;
  if (m == killers[ply * 2 + 1]) return 700000;
  if (m == counterMove) return 650000;
  int h = history_t[hist_index(p, m)];
  if (ctx >= 0) h += cont_t[ctx + (p->board[M_FROM(m)] & 15) * 64 + M_TO(m)];
  return h;
}

static inline void push_key(const Pos *p) { keys[sp++] = p->key; }

static int quiesce(int alpha, int beta, int ply, int qd, int known) {
  if (((long long)(++s_nodes) & 1023) == 0) check_time();
  if (s_stopped) return 0;
  Pos *pos = &stk[ply];
  if (ply >= MAX_PLY - 2) return evaluate(pos);
  int inCheck = qd < 6 && (known >= 0 ? known == 1 : in_check(pos));
  TTE *e = &tt[pos->key & (TT_SIZE - 1)];
  uint32_t k32 = (uint32_t)(pos->key >> 32);
  int qHit = 0;
  if (e->depth >= 0 && e->key == k32) {
    qHit = 1;
    if (beta - alpha == 1) {
      int ts = e->score;
      if (ts > MATE - MAX_PLY) ts -= ply; else if (ts < -MATE + MAX_PLY) ts += ply;
      int fl = e->flag;
      if (fl == EXACT || (fl == LOWER && ts >= beta) || (fl == UPPER && ts <= alpha)) return ts;
    }
  }
  int alphaStart = alpha, stand = -INF;
  if (!inCheck) {
    int te = qHit ? e->eval : NO_EVAL;
    stand = te != NO_EVAL ? te : eval_cached(pos);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
  }
  int *moves = mbuf[ply], *scores = sbuf[ply];
  int n = gen_moves(pos, moves, !inCheck);
  const uint8_t *b = pos->board;
  for (int i = 0; i < n; i++) {
    int m = moves[i], fl = M_FLAGS(m);
    if (fl & F_CAP) {
      int victim = (fl & F_EP) ? PAWN : (b[M_TO(m)] & 7);
      scores[i] = victim * 16 - (b[M_FROM(m)] & 7) + (M_PROMO(m) ? 100 : 0) + 1000;
    } else scores[i] = M_PROMO(m) ? 900 : 0;
  }
  int legal = 0, best = inCheck ? -INF : stand;
  // Şah durumu yalnız qd < 6'da biliniyor; bilinmiyorsa her hamle tam yasallık testinden geçer
  U64 qpinned = (qd < 6 && !inCheck && n > 1) ? pinned_mask(pos) : ~0ULL;
  for (int i = 0; i < n; i++) {
    int bi = i;
    for (int j = i + 1; j < n; j++) if (scores[j] > scores[bi]) bi = j;
    if (bi != i) { int t = moves[i]; moves[i] = moves[bi]; moves[bi] = t; t = scores[i]; scores[i] = scores[bi]; scores[bi] = t; }
    int m = moves[i];
    if (!inCheck) {
      int fl = M_FLAGS(m), promo = M_PROMO(m);
      int victim = (fl & F_EP) ? PAWN : (b[M_TO(m)] & 7);
      if (!promo && stand + SEE_VAL[victim] + 200 < alpha) continue;
      if (!promo && victim < (b[M_FROM(m)] & 7) && see(pos, m) < 0) continue;
    }
    int qfl = M_FLAGS(m), qfrom = M_FROM(m);
    if (inCheck || (b[qfrom] & 7) == KING || (qfl & F_EP) || (qpinned & BIT(qfrom))) { if (!make_move(pos, &stk[ply + 1], m)) continue; }
    else make_move_x(pos, &stk[ply + 1], m, 0);
    legal++;
    push_key(pos);
    int gk = qd + 1 < 6 ? in_check(&stk[ply + 1]) : -1;
    int s = -quiesce(-beta, -alpha, ply + 1, qd + 1, gk);
    sp--;
    if (s_stopped) return 0;
    if (s > best) best = s;
    if (s > alpha) { alpha = s; if (s >= beta) return s; }
  }
  if (inCheck && legal == 0) return -MATE + ply;
  int res = best > alpha ? best : alpha;
  if (e->depth <= 0 || e->pad != tt_gen) {
    int st = res;
    if (st > MATE - MAX_PLY) st += ply; else if (st < -MATE + MAX_PLY) st -= ply;
    if (e->depth < 0 || e->key != k32) e->move = 0;
    e->key = k32; e->score = (i16)st; e->depth = 0; e->pad = tt_gen;
    e->flag = res <= alphaStart ? UPPER : res >= beta ? LOWER : EXACT;
    e->eval = (i16)(stand == -INF ? NO_EVAL : stand);
  }
  return res;
}

static inline int has_npm(const Pos *p, int c) {
  return (p->bb[PC(KNIGHT, c)] | p->bb[PC(BISHOP, c)] | p->bb[PC(ROOK, c)] | p->bb[PC(QUEEN, c)]) != 0;
}

static int in_list(const int *l, int n, int m) { for (int i = 0; i < n; i++) if (l[i] == m) return 1; return 0; }

static int negamax(int depth, int alpha, int beta, int ply, int allowNull, int knownCheck) {
  pv_len[ply] = ply;
  if (((long long)(++s_nodes) & 1023) == 0) check_time();
  if (s_stopped) return 0;
  Pos *pos = &stk[ply];
  if (ply > 0) {
    if (pos->half >= 100 || is_rep(pos) || insufficient(pos)) return draw_score(pos);
    if (alpha < -MATE + ply) alpha = -MATE + ply;
    if (beta > MATE - ply - 1) beta = MATE - ply - 1;
    if (alpha >= beta) return alpha;
  }
  int inCheck = knownCheck >= 0 ? knownCheck : in_check(pos);
  if (inCheck) depth++;
  if (depth <= 0 || ply >= MAX_PLY - 8) return quiesce(alpha, beta, ply, 0, inCheck);

  int pvNode = beta - alpha > 1;
  int ttMove = 0;
  TTE *e = &tt[pos->key & (TT_SIZE - 1)];
  uint32_t k32 = (uint32_t)(pos->key >> 32);
  int skipM = skip_move[ply];
  int ttHit = e->depth >= 0 && e->key == k32;
  if (ttHit) {
    ttMove = e->move;
    if (ply > 0 && !pvNode && !skipM && e->depth >= depth) {
      int s = e->score;
      if (s > MATE - MAX_PLY) s -= ply; else if (s < -MATE + MAX_PLY) s += ply;
      int fl = e->flag;
      if (fl == EXACT) return s;
      if (fl == LOWER && s >= beta) return s;
      if (fl == UPPER && s <= alpha) return s;
    }
  }

  int staticEval = -INF, rawEval = -INF, improving = 0;
  if (!inCheck) {
    int te = ttHit ? e->eval : NO_EVAL;
    rawEval = staticEval = te != NO_EVAL ? te : eval_cached(pos);
#if CORRHIST
    staticEval += corr_t[pos->side][pos->pkey & 16383] / 256;
    if (staticEval > MATE - MAX_PLY - 1) staticEval = MATE - MAX_PLY - 1;
    if (staticEval < -MATE + MAX_PLY + 1) staticEval = -MATE + MAX_PLY + 1;
#endif
    eval_stack[ply] = (i16)staticEval;
    improving = ply >= 2 && eval_stack[ply - 2] > -INF && staticEval > eval_stack[ply - 2];
  } else eval_stack[ply] = -INF;

  if (!inCheck && !pvNode && ply > 0) {
    if (depth == 1 && staticEval + 280 <= alpha) {
      int q = quiesce(alpha, alpha + 1, ply, 0, 0);
      if (s_stopped) return 0;
      if (q <= alpha) return q;
    }
    if (depth <= 6 && staticEval - (improving ? RFP_MARGIN_IMP : RFP_MARGIN) * depth >= beta && iabs(beta) < MATE - 200)
      return staticEval - (improving ? RFP_MARGIN_IMP : RFP_MARGIN) * depth;
    if (allowNull && depth >= 3 && staticEval >= beta && has_npm(pos, pos->side)) {
      int ex = (staticEval - beta) / 200; if (ex > 2) ex = 2;
      int R = 2 + (depth >= 6) + (depth >= 10) + ex;
      make_null(pos, &stk[ply + 1]);
      push_key(pos);
      mv_pc[ply + 1] = 0;
      int s = -negamax(depth - 1 - R, -beta, -beta + 1, ply + 1, 0, 0);
      sp--;
      if (s_stopped) return 0;
      if (s >= beta) return s > MATE - MAX_PLY ? beta : s;
    }
  }

  if (ttMove == 0 && depth >= 5 && !pvNode) depth--;

  int *moves = mbuf[ply], *scores = sbuf[ply];
  int n = gen_moves(pos, moves, 0);
  int prevPc = mv_pc[ply];
  int ctx = prevPc ? (prevPc * 64 + mv_to[ply]) * 1024 : -1;
  int counterMove = prevPc ? counter_t[prevPc * 64 + mv_to[ply]] : 0;
  for (int i = 0; i < n; i++) scores[i] = score_move(pos, moves[i], ttMove, ply, ctx, counterMove);

  U64 pinned = inCheck ? 0 : pinned_mask(pos);
  int alphaOrig = alpha, bestScore = -INF, bestMove = 0, legal = 0, capN = 0, triedN = 0;
  int turnBefore = pos->side;
  (void)turnBefore;
  Pos *child = &stk[ply + 1];

  for (int i = 0; i < n; i++) {
    int bi = i;
    for (int j = i + 1; j < n; j++) if (scores[j] > scores[bi]) bi = j;
    if (bi != i) { int t = moves[i]; moves[i] = moves[bi]; moves[bi] = t; t = scores[i]; scores[i] = scores[bi]; scores[bi] = t; }
    int m = moves[i];
    if (skipM && m == skipM) continue;
    if (ply == 0) {
      if (n_multi_excl && in_list(multi_excl, n_multi_excl, m)) continue;
      if (n_root_excl && in_list(root_excl, n_root_excl, m)) continue;
    }
    int hIdx = hist_index(pos, m);
    int fl = M_FLAGS(m);
    int quiet = !(fl & F_CAP) && !M_PROMO(m);
    int mPc = pos->board[M_FROM(m)] & 15, mTo = M_TO(m);
    int cIdx = ctx >= 0 ? ctx + mPc * 64 + mTo : -1;
    int capI = (fl & F_CAP) ? cap_index(pos, m) : -1;
    int badSee = 0;
#if SEE_PRUNE
    if (!pvNode && !inCheck && depth <= 8 && legal > 0 && bestScore > -MATE + MAX_PLY && !M_PROMO(m))
      badSee = see(pos, m) < (quiet ? -SEE_Q * depth : -SEE_C * depth * depth);
#else
    if (!pvNode && !inCheck && depth <= 6 && legal > 0 && bestScore > -MATE + MAX_PLY) {
      if (quiet) {
        if ((pos->board[M_FROM(m)] & 7) > PAWN && depth <= 5)
          badSee = (PAWN_ATT[pos->side][mTo] & pos->bb[PC(PAWN, pos->side ^ 1)]) != 0;
      } else if (scores[i] < 0) badSee = depth <= 4;
    }
#endif
#if HISTPRUNE
    if (quiet && !pvNode && !inCheck && depth <= 3 && legal > 0 && bestScore > -MATE + MAX_PLY &&
        history_t[hIdx] + (cIdx >= 0 ? cont_t[cIdx] : 0) < -4000 * depth) continue;
#endif
    int ext = 0;
#if SINGULAR
    if (legal == 0 && m == ttMove && ttHit && !skipM && ply > 0 && depth >= 8 && e->flag != UPPER &&
        e->depth >= depth - 3 && iabs(e->score) < MATE - MAX_PLY) {
      int sBeta = e->score - 2 * depth;
      int savedM[256], savedS[256];
      MEMCPY(savedM, moves, n * sizeof(int)); MEMCPY(savedS, scores, n * sizeof(int));
      skip_move[ply] = m;
      int sv = negamax((depth - 1) >> 1, sBeta - 1, sBeta, ply, 0, inCheck);
      skip_move[ply] = 0;
      MEMCPY(moves, savedM, n * sizeof(int)); MEMCPY(scores, savedS, n * sizeof(int));
      pv_len[ply] = ply;
      if (s_stopped) return 0;
      if (sv < sBeta) ext = 1;
      else if (sBeta >= beta) return sBeta;
    }
#endif
    // Yasallık: şahta değilsek, şah hamlesi / geçerken alma / açmazlı taş dışındaki hamleler kesin yasal
    int made = 0;
    if (inCheck || (pos->board[M_FROM(m)] & 7) == KING || (fl & F_EP) || (pinned & BIT(M_FROM(m)))) {
      if (!make_move(pos, child, m)) continue;
      made = 1;
    }
    legal++;
    int givesCheck = made ? in_check(child) : gives_check(pos, m);
    if (givesCheck < 0) { make_move_x(pos, child, m, 0); made = 1; givesCheck = in_check(child); }
    if (badSee && !givesCheck) continue;
    if (quiet && !pvNode && !inCheck && !givesCheck && depth <= 4 && legal > 1 && bestScore > -MATE + MAX_PLY &&
        legal > ((3 + depth * depth) >> (improving ? 0 : 1))) continue;
    if (quiet && !pvNode && !inCheck && !givesCheck && depth <= FUT_DEPTH && legal > 1 &&
        bestScore > -MATE + MAX_PLY && staticEval + FUT_BASE + FUT_MUL * depth <= alpha) continue;
    if (!made) make_move_x(pos, child, m, 0);

    mv_pc[ply + 1] = (uint8_t)mPc;
    mv_to[ply + 1] = (uint8_t)mTo;
    push_key(pos);
    int score;
    if (legal == 1) {
      score = -negamax(depth - 1 + ext, -beta, -alpha, ply + 1, 1, givesCheck);
    } else {
      int r = 0;
      if (depth >= 3 && legal > 1 && !inCheck && !givesCheck && (quiet || scores[i] < 0)) {
        r = LMR_T[depth > 63 ? 63 : depth][legal > 63 ? 63 : legal];
        if (pvNode) r--;
        if (!improving) r++;
        if (m == killers[ply * 2] || m == killers[ply * 2 + 1]) r--;
        if (quiet) r -= (history_t[hIdx] + (cIdx >= 0 ? cont_t[cIdx] : 0)) / LMR_HIST_DIV;
        if (r < 0) r = 0;
        if (r > depth - 2) r = depth - 2;
      }
      score = -negamax(depth - 1 - r, -alpha - 1, -alpha, ply + 1, 1, givesCheck);
      if (score > alpha && r > 0) score = -negamax(depth - 1, -alpha - 1, -alpha, ply + 1, 1, givesCheck);
      if (score > alpha && score < beta) score = -negamax(depth - 1, -beta, -alpha, ply + 1, 1, givesCheck);
    }
    sp--;
    if (s_stopped) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
      if (score > alpha) {
        alpha = score;
        int base = ply * MAX_PLY;
        pv_table[base + ply] = m;
        int cl = pv_len[ply + 1];
        for (int k = ply + 1; k < cl; k++) pv_table[base + k] = pv_table[(ply + 1) * MAX_PLY + k];
        pv_len[ply] = cl;
        if (score >= beta) {
          if (quiet) {
            if (killers[ply * 2] != m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
            int bonus = depth * depth; if (bonus > 400) bonus = 400;
            upd_hist(hIdx, bonus);
            for (int t = 0; t < triedN; t++) upd_hist(tried_q[ply][t], -bonus);
            if (prevPc) counter_t[prevPc * 64 + mv_to[ply]] = m;
            if (cIdx >= 0) upd_cont(cIdx, bonus);
            for (int t = 0; t < triedN; t++) if (tried_c[ply][t] >= 0) upd_cont(tried_c[ply][t], -bonus);
          }
          int cb = depth * depth; if (cb > 400) cb = 400;
          if (capI >= 0) upd_cap(capI, cb);
          for (int t = 0; t < capN; t++) upd_cap(tried_cap[ply][t], -cb);
          break;
        }
      }
    }
    if (quiet && triedN < 64) { tried_c[ply][triedN] = cIdx; tried_q[ply][triedN++] = hIdx; }
    else if (capI >= 0 && capN < 32) tried_cap[ply][capN++] = capI;
  }

  if (legal == 0) {
    if (skipM) return alpha;
    if (ply == 0) return 0;
    return inCheck ? -MATE + ply : 0;
  }
#if CORRHIST
  if (!inCheck && !skipM && (bestMove == 0 || (!(M_FLAGS(bestMove) & F_CAP) && !M_PROMO(bestMove))) &&
      !(bestScore >= beta && bestScore <= staticEval) && !(bestScore <= alphaOrig && bestScore >= staticEval) &&
      iabs(bestScore) < MATE - MAX_PLY) {
    int16_t *c = &corr_t[pos->side][pos->pkey & 16383];
    int diff = (bestScore - staticEval) * 256;
    int w = depth + 1 < 16 ? depth + 1 : 16;
    int v = (*c * (256 - w) + diff * w) / 256;
    if (v > 32 * 256) v = 32 * 256; if (v < -32 * 256) v = -32 * 256;
    *c = (int16_t)v;
  }
#endif
  int stored = bestScore;
  if (stored > MATE - MAX_PLY) stored += ply; else if (stored < -MATE + MAX_PLY) stored -= ply;
  if (!skipM && (e->depth < 0 || e->key != k32 || depth >= e->depth || e->pad != tt_gen)) {
    e->key = k32; e->move = bestMove; e->score = (i16)stored; e->pad = tt_gen;
    e->depth = (int8_t)(depth > 100 ? 100 : depth);
    e->flag = bestScore <= alphaOrig ? UPPER : bestScore >= beta ? LOWER : EXACT;
    e->eval = (i16)(rawEval == -INF ? NO_EVAL : rawEval);
  }
  return bestScore;
}

// Kök arama. Dönüş: en iyi hamle (0 = yasal hamle yok). Bilgi satırları host_info ile bildirilir.
static TLS int s_last_depth, s_best_score;
static int search_root(const Pos *root, double movetime, int maxDepth, double maxNodes, int multipv) {
  stk[0] = *root;
  if (s_tid == 0) tt_gen++;
  s_nodes = 0; s_stopped = 0; s_completed = 0;
  s_start = host_now();
  s_deadline = s_start + movetime;
  s_node_limit = maxNodes > 0 ? maxNodes : 1e18;
  MEMSET(killers, 0, sizeof killers);
  for (int i = 0; i < 2 * 64 * 64; i++) history_t[i] >>= 2;
  for (int i = 0; i < 16 * 64 * 16 * 64; i++) cont_t[i] >>= 2;
  mv_pc[0] = 0;
  int legalM[256], nl = 0, all[256];
  int n = gen_moves(root, all, 0);
  Pos t;
  for (int i = 0; i < n; i++) if (make_move(root, &t, all[i]) && !in_list(root_excl, n_root_excl, all[i])) legalM[nl++] = all[i];
  s_last_depth = 0; s_best_score = 0;
  if (nl == 0) return 0;
  int lines = multipv < 1 ? 1 : multipv > nl ? nl : multipv;
  int bestmove = legalM[0], prevScore = 0;
  for (int depth = 1 + (s_tid & 1); depth <= maxDepth && depth < MAX_PLY - 8; depth++) {
    n_multi_excl = 0;
    for (int k = 0; k < lines; k++) {
      int alpha = -INF, beta = INF, delta = 20;
      int useWindow = k == 0 && lines == 1 && depth >= 5 && iabs(prevScore) < MATE - 400;
      if (useWindow) { alpha = prevScore - delta; if (alpha < -INF) alpha = -INF; beta = prevScore + delta; if (beta > INF) beta = INF; }
      int score = 0;
      for (;;) {
        score = negamax(depth, alpha, beta, 0, 0, -1);
        if (s_stopped) break;
        if (!useWindow || (score > alpha && score < beta)) break;
        if (score <= alpha) { beta = (alpha + beta) >> 1; alpha -= delta; if (alpha < -INF) alpha = -INF; }
        else { beta += delta; if (beta > INF) beta = INF; }
        delta += delta >> 1;
        if (delta > 500) { alpha = -INF; beta = INF; }
      }
      if (s_stopped) break;
      int len = pv_len[0];
      if (len == 0) break;
      int move = pv_table[0];
      multi_excl[n_multi_excl++] = move;
      if (k == 0) { bestmove = move; prevScore = score; s_best_score = score; }
      // PV metni
      int pos_ = 0;
      for (int i = 0; i < len && pos_ < 4000; i++) { char mb[8]; move_uci(pv_table[i], mb); if (i) pv_text[pos_++] = ' '; for (int j = 0; mb[j]; j++) pv_text[pos_++] = mb[j]; }
      pv_text[pos_] = 0;
      double el = host_now() - s_start; if (el < 1) el = 1;
      int isMate = 0, val = score;
      if (score > MATE - MAX_PLY) { isMate = 1; val = (MATE - score + 1) / 2; }
      else if (score < -MATE + MAX_PLY) { isMate = 1; val = -((MATE + score + 1) / 2); }
      if (s_tid == 0) host_info(depth, k + 1, isMate, val, s_nodes, el, pos_);
      if (k == 0 && lines == 1 && score > MATE - MAX_PLY && depth >= 2 * (MATE - score) + 4) {
        s_completed = depth; s_last_depth = depth;
        return in_list(legalM, nl, bestmove) ? bestmove : legalM[0];
      }
    }
    if (s_stopped) break;
    s_completed = depth; s_last_depth = depth;
    if (host_now() >= (s_deadline < ext_deadline ? s_deadline : ext_deadline) || s_nodes >= s_node_limit || ext_stop) break;
    if (s_tid == 0 && ext_soft_ms > 0 && host_now() - s_start >= ext_soft_ms) break;
  }
  if (!in_list(legalM, nl, bestmove)) bestmove = legalM[0];
  return bestmove;
}

// ------------------------------------------------------------------ Dış arayüz (WebAssembly dışa aktarımları)
static char io_buf[16384];
static Pos root_pos;
static int initialized = 0;

API char *cv_io(void) { return io_buf; }
API char *cv_pv(void) { return pv_text; }
API int cv_init(void) {
  if (initialized) return 1;
#ifdef PARAMS_RUNTIME
  hp_refresh();
#endif
  init_attacks(); init_zobrist();
  for (int s = 0; s < 64; s++) CASTLE_MASK[s] = 15;
  CASTLE_MASK[4] &= ~3; CASTLE_MASK[0] &= ~2; CASTLE_MASK[7] &= ~1;
  CASTLE_MASK[60] &= ~12; CASTLE_MASK[56] &= ~8; CASTLE_MASK[63] &= ~4;
  kpk_build();
  search_clear();
  initialized = 1;
  return 1;
}
API void cv_clear(void) { search_clear(); MEMSET(ph_table, 0, sizeof(PawnEntry) << PH_BITS); }

// io_buf: "FEN|hamle1 hamle2 ..." → kök konum + oyun geçmişi (tekrar tespiti için)
API int cv_set_position(void) {
  char *s = io_buf, *bar = s;
  while (*bar && *bar != '|') bar++;
  char save = *bar; *bar = 0;
  Pos p;
  if (!parse_fen(&p, s)) { *bar = save; return 0; }
  *bar = save;
  sp = 0;
  if (save == '|') {
    char *c = bar + 1;
    while (*c) {
      while (*c == ' ') c++;
      if (!*c) break;
      int m = parse_move(&p, c);
      if (!m) return 0;
      Pos q;
      make_move(&p, &q, m);
      if (sp < 2048) keys[sp++] = p.key;
      p = q;
      while (*c && *c != ' ') c++;
    }
  }
  root_pos = p;
  return 1;
}

#if SMP
// Yardımcı iş parçacığının bir araması: ana iş parçacığının kök geçmişini kopyalar, durdurulana dek arar.
static void smp_helper_search(int tid) {
  s_tid = tid;
  td = &td_all[tid];
  ph_table = ph_all[tid];
  for (int i = 0; i < smp_sp; i++) keys[i] = smp_keys[i];
  sp = smp_sp;
  n_root_excl = smp_n_excl;
  for (int i = 0; i < smp_n_excl; i++) root_excl[i] = smp_excl[i];
  search_root(&root_pos, 1e18, smp_maxdepth, 0, 1);
}
static void smp_snapshot(int maxDepth) {
  for (int i = 0; i < sp; i++) smp_keys[i] = keys[i];
  smp_sp = sp; smp_maxdepth = maxDepth;
  smp_n_excl = n_root_excl;
  for (int i = 0; i < n_root_excl; i++) smp_excl[i] = root_excl[i];
  __atomic_store_n(&smp_abort, 0, __ATOMIC_SEQ_CST);
}
#ifdef __wasm__
// WebAssembly: yardımcılar ayrı Worker'larda aynı (paylaşımlı) belleği kullanan örneklerdir. smp_gen artınca
// uyanır (Atomics.wait), cv_helper() ile arar; bitince smp_running azalır.
static int smp_gen = 0, smp_running = 0;
static void smp_start(int maxDepth) {
  smp_snapshot(maxDepth);
  __atomic_store_n(&smp_running, smp_threads - 1, __ATOMIC_SEQ_CST);
  __atomic_fetch_add(&smp_gen, 1, __ATOMIC_SEQ_CST);
  __builtin_wasm_memory_atomic_notify(&smp_gen, (unsigned)(smp_threads - 1));
}
static void smp_finish(void) {
  __atomic_store_n(&smp_abort, 1, __ATOMIC_SEQ_CST);
  // Yardımcılar normalde milisaniyeler içinde durur; biri takılırsa ana iş parçacığı sonsuza dek beklemesin
  for (long spin = 0; __atomic_load_n(&smp_running, __ATOMIC_SEQ_CST) > 0 && spin < 400000000L; spin++) { }
  __atomic_store_n(&smp_running, 0, __ATOMIC_SEQ_CST);
  __atomic_store_n(&smp_abort, 0, __ATOMIC_SEQ_CST);
}
API int *cv_smp_gen(void) { return &smp_gen; }
API void cv_helper(int tid) { smp_helper_search(tid); __atomic_fetch_sub(&smp_running, 1, __ATOMIC_SEQ_CST); }
// Her örnek (iş parçacığı) için kendi TLS bloğu ve yığını: tid 0 = ana. Bloklar sabit alanda (malloc yok).
#define SMP_MAX SMP_TD_MAX
#define SMP_TLS (64 << 10)
#define SMP_STACK (1 << 20)
extern void __wasm_init_tls(void *);
static uint8_t smp_tls_area[SMP_MAX][SMP_TLS] __attribute__((aligned(64)));
static uint8_t smp_stacks[SMP_MAX][SMP_STACK] __attribute__((aligned(16)));
API int cv_tls_ok(void) { return __builtin_wasm_tls_size() <= SMP_TLS; }
API int cv_smp_max(void) { return SMP_MAX; }
API uint8_t *cv_stack_top(int tid) { return smp_stacks[tid] + SMP_STACK; }
API void cv_thread_tls(int tid) { __wasm_init_tls(smp_tls_area[tid]); }
#else
#include <pthread.h>
static pthread_t smp_th[16];
static int smp_ids[16];
static void *smp_thread_main(void *a) { smp_helper_search(*(int *)a); return 0; }
static void smp_start(int maxDepth) {
  smp_snapshot(maxDepth);
  for (int i = 1; i < smp_threads; i++) { smp_ids[i] = i; pthread_create(&smp_th[i], 0, smp_thread_main, &smp_ids[i]); }
}
static void smp_finish(void) {
  __atomic_store_n(&smp_abort, 1, __ATOMIC_SEQ_CST);
  for (int i = 1; i < smp_threads; i++) pthread_join(smp_th[i], 0);
  __atomic_store_n(&smp_abort, 0, __ATOMIC_SEQ_CST);
}
#endif
API void cv_set_threads(int n) { smp_threads = n < 1 ? 1 : n > SMP_TD_MAX ? SMP_TD_MAX : n; }
#else
API void cv_set_threads(int n) { (void)n; }
#endif

// io_buf: kökte aranmayacak hamleler (UCI, boşlukla). Dönüş: derinlik; en iyi hamle io_buf'a yazılır.
API int cv_search(double movetime, int maxDepth, double maxNodes, int multipv) {
  contempt_side = root_pos.side;
  n_root_excl = 0;
  char *c = io_buf;
  while (*c) {
    while (*c == ' ') c++;
    if (!*c) break;
    int m = parse_move(&root_pos, c);
    if (m && n_root_excl < 256) root_excl[n_root_excl++] = m;
    while (*c && *c != ' ') c++;
  }
  int base_sp = sp;
#if SMP
  if (smp_threads > 1) smp_start(maxDepth);
#endif
  int best = search_root(&root_pos, movetime, maxDepth, maxNodes, multipv);
#if SMP
  if (smp_threads > 1) smp_finish();
#endif
  sp = base_sp;
  if (best) move_uci(best, io_buf); else io_buf[0] = 0;
  return s_last_depth;
}
API double cv_nodes(void) { return s_nodes; }
API int cv_eval(void) { return hce_eval(&root_pos); }
API int cv_eval_net(void) { return nnue_on ? nnue_eval_acc(root_pos.acc.v, root_pos.side) : hce_eval(&root_pos); }
API int cv_in_check(void) { return in_check(&root_pos); }
// io_buf'a yasal hamleleri yazar; dönüş sayıları
API int cv_legal(void) {
  int mv[256], n = gen_moves(&root_pos, mv, 0), k = 0, pos_ = 0;
  Pos t;
  for (int i = 0; i < n; i++) if (make_move(&root_pos, &t, mv[i])) {
    char b[8]; move_uci(mv[i], b);
    if (k) io_buf[pos_++] = ' ';
    for (int j = 0; b[j]; j++) io_buf[pos_++] = b[j];
    k++;
  }
  io_buf[pos_] = 0;
  return k;
}
static double perft_rec(Pos *p, int d) {
  int mv[256], n = gen_moves(p, mv, 0);
  double total = 0;
  Pos q;
  for (int i = 0; i < n; i++) { if (!make_move(p, &q, mv[i])) continue; total += d <= 1 ? 1 : perft_rec(&q, d - 1); }
  return total;
}
API double cv_perft(int d) { return perft_rec(&root_pos, d); }
// NNUE: ağ baytları cv_net_buf() adresine yazılır, cv_net_load(uzunluk) çağrılır; 0 = HCE'ye dön
static uint8_t net_buf[2 * (NNUE_IN * NNUE_H + 3 * NNUE_H) + 64];
API uint8_t *cv_net_buf(void) { return net_buf; }
API int cv_net_load(int len) {
  if (len <= 0) { nnue_on = 0; return 1; }
  int ok = nnue_load(net_buf, len);
  if (ok) { nnue_refresh(&root_pos); MEMSET(ec_key, 0, sizeof ec_key); }
  return ok;
}
API int cv_net_size(void) { return (int)sizeof net_buf; }
