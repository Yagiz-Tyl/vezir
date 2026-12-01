// NNUE eğitim verisi üretimi (yerel datagen.c ve WebAssembly dışa aktarımı ortak kullanır).
// Kayıt (32 bayt): u64 doluluk, 16 bayt taş kodları (doluluk sırasıyla 4'er bit: renk*6 + tür-1),
//                  i16 puan (beyaz açısından), i8 sonuç (0 siyah kazandı, 1 berabere, 2 beyaz kazandı), u8 sıra, 4 bayt boş.
typedef struct { U64 occ; uint8_t pcs[16]; int16_t score; int8_t result; uint8_t stm; uint8_t pad[4]; } DgRec;
static DgRec dg_recs[1024];
static U64 dg_rs = 88172645463325252ULL;
static U64 dg_rnd(void) { dg_rs ^= dg_rs << 13; dg_rs ^= dg_rs >> 7; dg_rs ^= dg_rs << 17; return dg_rs; }

static void dg_pack(const Pos *p, int scoreWhite, DgRec *r) {
  MEMSET(r, 0, sizeof *r);
  r->occ = p->all;
  U64 o = p->all; int k = 0;
  while (o) { int s = lsb(o); o &= o - 1; int pc = p->board[s]; int code = (pc >> 3) * 6 + (pc & 7) - 1; r->pcs[k >> 1] |= (uint8_t)(code << ((k & 1) * 4)); k++; }
  r->score = (int16_t)scoreWhite; r->stm = (uint8_t)p->side;
}

// Bir oyun oynar; kayıtlar dg_recs'e yazılır. Dönüş: kayıt sayısı (oyun atlandıysa 0).
static int dg_play_game(double nodes) {
  search_clear();
  Pos p;
  parse_fen(&p, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  sp = 0;
  int randPlies = 8 + (int)(dg_rnd() % 2);
  for (int i = 0; i < randPlies; i++) {
    int mv[256], n = gen_moves(&p, mv, 0), lm[256], nl = 0; Pos q;
    for (int j = 0; j < n; j++) if (make_move(&p, &q, mv[j])) lm[nl++] = mv[j];
    if (!nl) return 0;
    make_move(&p, &q, lm[dg_rnd() % nl]); keys[sp++] = p.key; p = q;
  }
  int base = sp;
  if (!search_root(&p, 1e12, 64, 2000, 1)) return 0;
  sp = base;
  if (iabs(s_best_score) > 400) return 0;
  int nrec = 0, result = 1, winStreak = 0, winSign = 0, drawStreak = 0;
  for (int ply = 0; ; ply++) {
    if (p.half >= 100 || insufficient(&p) || is_rep(&p) || ply >= 400) { result = 1; break; }
    base = sp;
    int m = search_root(&p, 1e12, 64, nodes, 1);
    sp = base;
    if (!m) { result = in_check(&p) ? (p.side == WHITE ? 0 : 2) : 1; break; }
    int sc = s_best_score, scW = p.side == WHITE ? sc : -sc;
    if (!in_check(&p) && !(M_FLAGS(m) & F_CAP) && !M_PROMO(m) && iabs(sc) < 3000 && nrec < 1024) dg_pack(&p, scW, &dg_recs[nrec++]);
    int sign = scW >= 2000 ? 1 : scW <= -2000 ? -1 : 0;
    if (sign && sign == winSign) winStreak++; else { winStreak = sign ? 1 : 0; winSign = sign; }
    if (winStreak >= 6) { result = winSign > 0 ? 2 : 0; break; }
    drawStreak = (ply >= 80 && iabs(scW) <= 8) ? drawStreak + 1 : 0;
    if (drawStreak >= 12) { result = 1; break; }
    Pos q; make_move(&p, &q, m); keys[sp++] = p.key; p = q;
    if (sp > 2000) { result = 1; break; }
  }
  for (int i = 0; i < nrec; i++) dg_recs[i].result = (int8_t)result;
  return nrec;
}

API void cv_dg_seed(double seed) { dg_rs = (U64)seed * 2654435761ULL + 88172645463325252ULL; if (!dg_rs) dg_rs = 1; }
API int cv_dg_game(double nodes) { return dg_play_game(nodes); }
API DgRec *cv_dg_buf(void) { return dg_recs; }
