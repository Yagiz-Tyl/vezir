// KPK oyun sonu tablosu (src/engine/kpk.ts'nin karşılığı). Kareler 0..63.
enum { KPK_UNKNOWN = 0, KPK_WIN = 1, KPK_DRAW = 2, KPK_INVALID = 3 };
static uint8_t kpk_t[2 * 24 * 64 * 64];
static int kpk_list[2 * 24 * 64 * 64];
static int kpk_built = 0;

static inline int kpk_near(int a, int b) { return iabs((a & 7) - (b & 7)) <= 1 && iabs((a >> 3) - (b >> 3)) <= 1; }
static inline int kpk_index(int stm, int wk, int bk, int p) {
  if ((p & 7) > 3) { wk ^= 7; bk ^= 7; p ^= 7; }
  int pi = ((p >> 3) - 1) * 4 + (p & 7);
  return ((stm * 24 + pi) * 64 + wk) * 64 + bk;
}
static inline int kpk_patt(int p, int sq) { return (sq >> 3) == (p >> 3) + 1 && iabs((sq & 7) - (p & 7)) == 1; }

static void kpk_build(void) {
  int ns = 0;
  for (int stm = 0; stm < 2; stm++) for (int pr = 1; pr <= 6; pr++) for (int pf = 0; pf < 4; pf++) {
    int p = pr * 8 + pf;
    for (int wk = 0; wk < 64; wk++) for (int bk = 0; bk < 64; bk++) {
      int i = kpk_index(stm, wk, bk, p);
      if (wk == bk || wk == p || bk == p || kpk_near(wk, bk) || (stm == 0 && kpk_patt(p, bk))) { kpk_t[i] = KPK_INVALID; continue; }
      kpk_t[i] = KPK_UNKNOWN;
      kpk_list[ns++] = (stm << 18) | (p << 12) | (wk << 6) | bk;
    }
  }
  int changed = 1;
  while (changed) {
    changed = 0;
    for (int q = 0; q < ns; q++) {
      int code = kpk_list[q];
      int stm = code >> 18, p = (code >> 12) & 63, wk = (code >> 6) & 63, bk = code & 63;
      int i = kpk_index(stm, wk, bk, p);
      if (kpk_t[i] != KPK_UNKNOWN) continue;
      int res;
      if (stm == 0) {
        int anyWin = 0, anyUnk = 0;
        U64 km = KING_ATT[wk];
        while (km && !anyWin) {
          int to = lsb(km); km &= km - 1;
          if (to == p || kpk_near(to, bk)) continue;
          int r = kpk_t[kpk_index(1, to, bk, p)];
          if (r == KPK_WIN) anyWin = 1; else if (r == KPK_UNKNOWN) anyUnk = 1;
        }
        int one = p + 8;
        if (!anyWin && one != wk && one != bk) {
          if ((one >> 3) == 7) {
            if (!(kpk_near(one, bk) && !kpk_near(one, wk))) anyWin = 1;
          } else {
            int r = kpk_t[kpk_index(1, wk, bk, one)];
            if (r == KPK_WIN) anyWin = 1; else if (r == KPK_UNKNOWN) anyUnk = 1;
            if ((p >> 3) == 1) {
              int two = p + 16;
              if (two != wk && two != bk) { r = kpk_t[kpk_index(1, wk, bk, two)]; if (r == KPK_WIN) anyWin = 1; else if (r == KPK_UNKNOWN) anyUnk = 1; }
            }
          }
        }
        res = anyWin ? KPK_WIN : anyUnk ? KPK_UNKNOWN : KPK_DRAW;
      } else {
        int inChk = kpk_patt(p, bk);
        int any = 0, anyDraw = 0, anyUnk = 0;
        U64 km = KING_ATT[bk];
        while (km && !anyDraw) {
          int to = lsb(km); km &= km - 1;
          if (kpk_near(to, wk) || (to != p && kpk_patt(p, to))) continue;
          any = 1;
          if (to == p) { anyDraw = 1; continue; }
          int r = kpk_t[kpk_index(0, wk, to, p)];
          if (r == KPK_DRAW) anyDraw = 1; else if (r == KPK_UNKNOWN) anyUnk = 1;
        }
        if (!any) res = inChk ? KPK_WIN : KPK_DRAW;
        else res = anyDraw ? KPK_DRAW : anyUnk ? KPK_UNKNOWN : KPK_WIN;
      }
      if (res != KPK_UNKNOWN) { kpk_t[i] = (uint8_t)res; changed = 1; }
    }
  }
  for (int q = 0; q < ns; q++) {
    int code = kpk_list[q];
    int i = kpk_index(code >> 18, (code >> 6) & 63, code & 63, (code >> 12) & 63);
    if (kpk_t[i] == KPK_UNKNOWN) kpk_t[i] = KPK_DRAW;
  }
  kpk_built = 1;
}

static int kpk_wins(int strongWhite, int sk, int wk, int pawn, int strongToMove) {
  if (!kpk_built) kpk_build();
  if (!strongWhite) { sk ^= 56; wk ^= 56; pawn ^= 56; }
  return kpk_t[kpk_index(strongToMove ? 0 : 1, sk, wk, pawn)] == KPK_WIN;
}
