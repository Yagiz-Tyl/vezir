// Elle yazılmış değerlendirme: src/engine/eval.ts'nin bitboard'lu birebir karşılığı (eşitlik testi: tools/c-eval-eq).
static const int PHASE_WEIGHT[7] = {0, 0, 1, 1, 2, 4, 0};
static const int CONN_RF[8] = {0, 0, 1, 2, 3, 5, 8, 0};
#define FILE_H (FILE_A << 7)

static inline int cheb64(int a, int b) { int df = iabs((a & 7) - (b & 7)), dr = iabs((a >> 3) - (b >> 3)); return df > dr ? df : dr; }

#define PH_BITS 14
typedef struct { U64 key; i16 mg, eg; uint16_t pass; uint16_t used; } PawnEntry;
#if SMP
#ifndef SMP_TD_MAX
#define SMP_TD_MAX 4 // iş parçacığı sayısı üst sınırı (WASM SMP ve yerel UCI derlemeleri 12 ile derlenir)
#endif
static PawnEntry ph_all[SMP_TD_MAX][1 << PH_BITS];
static TLS PawnEntry *ph_table = ph_all[0];
#else
static PawnEntry ph_table[1 << PH_BITS];
#endif

static int hce_eval(const Pos *p) {
  const uint8_t *b = p->board;
  int mg = 0, eg = 0, phase = 0, np = 0, npw = 0;
  int pawnCount[2][10], pawnMinRank[2][10], pawnMaxRank[2][10];
  for (int i = 0; i < 10; i++) { pawnCount[0][i] = pawnCount[1][i] = 0; pawnMinRank[0][i] = pawnMinRank[1][i] = 8; pawnMaxRank[0][i] = pawnMaxRank[1][i] = -1; }
  int pawns[2] = {0, 0}, bishops[2] = {0, 0}, knights[2] = {0, 0}, rooks[2] = {0, 0}, npm[2] = {0, 0};
  int pawnsOnColor[2][2] = {{0, 0}, {0, 0}};
  int psq0 = -1, pcol0 = 0;

  for (int c = 0; c < 2; c++) {
    for (int t = PAWN; t <= KING; t++) {
      U64 bb = p->bb[PC(t, c)];
      while (bb) {
        int sq = lsb(bb); bb &= bb - 1;
        int r = sq >> 3, f = sq & 7;
        int rr = c == WHITE ? r : 7 - r;
        int i = rr * 8 + f;
        if (c == WHITE) { mg += MG_VALUE[t] + PST_MG[t][i]; eg += EG_VALUE[t] + PST_EG[t][i]; }
        else { mg -= MG_VALUE[t] + PST_MG[t][i]; eg -= EG_VALUE[t] + PST_EG[t][i]; }
        phase += PHASE_WEIGHT[t];
        if (t == PAWN) {
          npw++; psq0 = sq; pcol0 = c;
          pawns[c]++;
          pawnsOnColor[c][(r + f) & 1]++;
          pawnCount[c][f + 1]++;
          if (rr < pawnMinRank[c][f + 1]) pawnMinRank[c][f + 1] = rr;
          if (rr > pawnMaxRank[c][f + 1]) pawnMaxRank[c][f + 1] = rr;
        } else if (t != KING) {
          npm[c] += MG_VALUE[t];
          np++;
          if (t == BISHOP) bishops[c]++;
          else if (t == KNIGHT) knights[c]++;
          else if (t == ROOK) rooks[c]++;
        }
      }
    }
  }

  // KPK
  if (np == 0 && npw == 1) {
    int pc = pcol0, strongWhite = pc == WHITE;
    int win = kpk_wins(strongWhite, p->ksq[pc], p->ksq[pc ^ 1], psq0, p->side == pc);
    if (!win) return 0;
    int rr = strongWhite ? psq0 >> 3 : 7 - (psq0 >> 3);
    int v = 700 + 30 * rr;
    return p->side == pc ? v : -v;
  }

  U64 wp = p->bb[PC(PAWN, WHITE)], bp = p->bb[PC(PAWN, BLACK)];
  U64 pawnAtt[2];
  pawnAtt[WHITE] = ((wp & ~FILE_A) << 7) | ((wp & ~FILE_H) << 9);
  pawnAtt[BLACK] = ((bp & ~FILE_A) >> 9) | ((bp & ~FILE_H) >> 7);

  U64 zone[2], chkN[2], chkD[2], chkO[2];
  for (int c = 0; c < 2; c++) {
    int k = p->ksq[c], kf = k & 7, kr = k >> 3;
    zone[c] = KING_ATT[k] | BIT(k);
    int fr = kr + (c == WHITE ? 2 : -2);
    if (fr >= 0 && fr < 8) for (int d = -1; d <= 1; d++) { int ff = kf + d; if (ff >= 0 && ff < 8) zone[c] |= BIT(fr * 8 + ff); }
    chkN[c] = KNIGHT_ATT[k];
    chkD[c] = bishop_att(k, p->all);
    chkO[c] = rook_att(k, p->all);
  }

  int thrMinor[2] = {0, 0}, thrRook[2] = {0, 0}, hang[2] = {0, 0}, safeChk[2] = {0, 0};
  int attackers[2] = {0, 0}, units[2] = {0, 0};
  for (int c = 0; c < 2; c++) {
    int e = c ^ 1;
    U64 zoneE = zone[e], pawnE = pawnAtt[e];
    U64 eRQ = p->bb[PC(ROOK, e)] | p->bb[PC(QUEEN, e)];
    U64 eQ = p->bb[PC(QUEEN, e)];
    U64 eNBRQ = p->bb[PC(KNIGHT, e)] | p->bb[PC(BISHOP, e)] | eRQ;
    for (int t = KNIGHT; t <= QUEEN; t++) {
      U64 bb = p->bb[PC(t, c)];
      while (bb) {
        int sq = lsb(bb); bb &= bb - 1;
        int mob = 0, hits = 0;
        if (t == KNIGHT) {
          U64 att = KNIGHT_ATT[sq];
          hits = popcnt(att & zoneE);
          U64 eo = att & p->occ[e];
          thrMinor[c] += popcnt(eo & eRQ);
          hang[c] += popcnt(eo & eNBRQ & ~pawnE);
          U64 good = att & ~p->occ[c] & ~pawnE;
          safeChk[c] += P_schk_N * popcnt(good & chkN[e]);
          mob = popcnt(good);
        } else {
          int cw = t == QUEEN ? P_schk_Q : t == BISHOP ? P_schk_B : P_schk_R;
          for (int pass = 0; pass < 2; pass++) {
            if (pass == 0 ? t == ROOK : t == BISHOP) continue;
            U64 att = pass == 0 ? bishop_att(sq, p->all) : rook_att(sq, p->all);
            hits += popcnt(att & zoneE);
            U64 eo = att & p->occ[e];
            mob += popcnt(eo);
            if (t == BISHOP) thrMinor[c] += popcnt(eo & eRQ);
            else if (t == ROOK) thrRook[c] += popcnt(eo & eQ);
            hang[c] += popcnt(eo & eNBRQ & ~pawnE);
            U64 good = att & ~p->all & ~pawnE;
            mob += popcnt(good);
            safeChk[c] += cw * popcnt(good & (pass == 0 ? chkD[e] : chkO[e]));
          }
        }
        int dmg = 0, deg = 0;
        if (t == KNIGHT) {
          dmg = (mob - 4) * P_mob_N_mg; deg = (mob - 4) * P_mob_N_eg;
          int rr = c == WHITE ? sq >> 3 : 7 - (sq >> 3);
          if (rr >= 3 && rr <= 5 && (pawnAtt[c] & BIT(sq))) {
            int f = sq & 7, safe = 1;
            for (int df = -1; df <= 1; df += 2) {
              int ff = f + df + 1;
              if (ff < 1 || ff > 8) continue;
              if (pawnCount[e][ff] && 7 - pawnMinRank[e][ff] > rr) safe = 0;
            }
            if (safe) { dmg += P_outpost_mg; deg += P_outpost_eg; }
          }
        } else if (t == BISHOP) { dmg = (mob - 6) * P_mob_B_mg; deg = (mob - 6) * P_mob_B_eg; }
        else if (t == ROOK) { dmg = (mob - 7) * P_mob_R_mg; deg = (mob - 7) * P_mob_R_eg; }
        else { dmg = (mob - 14) * P_mob_Q_mg; deg = (mob - 14) * P_mob_Q_eg; }
        if (pawnAtt[e] & BIT(sq)) { dmg -= P_threat_mg; deg -= P_threat_eg; }
        if (t == BISHOP) {
          int n = pawnsOnColor[c][((sq >> 3) + (sq & 7)) & 1];
          dmg -= n * P_badbish_mg; deg -= n * P_badbish_eg;
        } else if (t == ROOK) {
          int rr7 = c == WHITE ? sq >> 3 : 7 - (sq >> 3);
          int ek = p->ksq[e];
          if (rr7 == 6 && (c == WHITE ? ek >> 3 : 7 - (ek >> 3)) == 7) { dmg += P_rook7_mg; deg += P_rook7_eg; }
        }
        if (c == WHITE) { mg += dmg; eg += deg; } else { mg -= dmg; eg -= deg; }
        if (hits > 0) { attackers[c]++; units[c] += ATT_W[t] + hits; }
      }
    }
  }

  mg += (thrMinor[0] - thrMinor[1]) * P_thrminor_mg + (thrRook[0] - thrRook[1]) * P_thrrook_mg + (hang[0] - hang[1]) * P_hang_mg;
  eg += (thrMinor[0] - thrMinor[1]) * P_thrminor_eg + (thrRook[0] - thrRook[1]) * P_thrrook_eg + (hang[0] - hang[1]) * P_hang_eg;
  mg += safeChk[0] - safeChk[1];

  for (int c = 0; c < 2; c++) {
    int a = c ^ 1;
    if (attackers[a] >= 2) {
      int pen = (units[a] * units[a] * P_kingatt) >> 3;
      if (pen > 220) pen = 220;
      if (c == WHITE) mg -= pen; else mg += pen;
    }
  }

  for (int c = 0; c < 2; c++) {
    int adj = knights[c] * (pawns[c] - 5) * P_npawn_adj - rooks[c] * (pawns[c] - 5) * P_rpawn_adj;
    if (c == WHITE) { mg += adj; eg += adj; } else { mg -= adj; eg -= adj; }
  }

  if (bishops[WHITE] >= 2) { mg += P_bpair_mg; eg += P_bpair_eg; }
  if (bishops[BLACK] >= 2) { mg -= P_bpair_mg; eg -= P_bpair_eg; }

  // Piyon yapısı (önbellekli)
  int passMask;
  PawnEntry *pe = &ph_table[p->pkey & ((1 << PH_BITS) - 1)];
#ifdef NO_PAWN_CACHE
  if (0) {
#else
  if (pe->used && pe->key == p->pkey) {
#endif
    mg += pe->mg; eg += pe->eg; passMask = pe->pass;
  } else {
    int pmg0 = 0, peg0 = 0;
    passMask = 0;
    for (int c = 0; c < 2; c++) {
      int sign = c == WHITE ? 1 : -1, o = c ^ 1;
      for (int f = 0; f < 8; f++) {
        int n = pawnCount[c][f + 1];
        if (!n) continue;
        if (n > 1) { pmg0 -= sign * P_doubled_mg * (n - 1); peg0 -= sign * P_doubled_eg * (n - 1); }
        if (!pawnCount[c][f] && !pawnCount[c][f + 2]) { pmg0 -= sign * P_isolated_mg; peg0 -= sign * P_isolated_eg; }
        int rank = pawnMaxRank[c][f + 1], passed = 1;
        for (int df = -1; df <= 1 && passed; df++) {
          int ff = f + df + 1;
          if (pawnCount[o][ff] && 7 - pawnMinRank[o][ff] > rank) passed = 0;
        }
        if (passed) passMask |= 1 << (f + 8 * c);
      }
    }
    for (int c = 0; c < 2; c++) {
      int e = c ^ 1, sign = c == WHITE ? 1 : -1;
      U64 own = p->bb[PC(PAWN, c)], bb = own;
      while (bb) {
        int sq = lsb(bb); bb &= bb - 1;
        int f = sq & 7, rr = c == WHITE ? sq >> 3 : 7 - (sq >> 3);
        int supported = (pawnAtt[c] & BIT(sq)) != 0;
        int phalanx = (f < 7 && (own & BIT(sq + 1))) || (f > 0 && (own & BIT(sq - 1)));
        if (supported || phalanx) {
          int rf = CONN_RF[rr] * (supported && phalanx ? 3 : 2);
          pmg0 += sign * ((P_connected_mg * rf) >> 2);
          peg0 += sign * ((P_connected_eg * rf) >> 2);
        } else if (rr < 6) {
          int behindL = pawnCount[c][f] && pawnMinRank[c][f] <= rr;
          int behindR = pawnCount[c][f + 2] && pawnMinRank[c][f + 2] <= rr;
          if (!behindL && !behindR) {
            int ahead = sq + (c == WHITE ? 8 : -8);
            if (pawnAtt[e] & BIT(ahead)) { pmg0 -= sign * P_backward_mg; peg0 -= sign * P_backward_eg; }
          }
        }
      }
    }
#ifndef NO_PAWN_CACHE
    pe->key = p->pkey; pe->mg = (i16)pmg0; pe->eg = (i16)peg0; pe->pass = (uint16_t)passMask; pe->used = 1;
#else
    (void)pe;
#endif
    mg += pmg0; eg += peg0;
  }

  // Geçer piyonlar
  for (int c = 0; c < 2 && passMask; c++) {
    int bits = (passMask >> (8 * c)) & 255;
    if (!bits) continue;
    int sign = c == WHITE ? 1 : -1, o = c ^ 1;
    int ownK = p->ksq[c], oppK = p->ksq[o];
    int dir = c == WHITE ? 8 : -8;
    for (int f = 0; f < 8; f++) {
      if (!((bits >> f) & 1)) continue;
      int rank = pawnMaxRank[c][f + 1];
      int pmg = PASSED_MG_S[rank], peg = PASSED_EG_S[rank];
      int sq = (c == WHITE ? rank : 7 - rank) * 8 + f;
      int ahead = sq + dir;
      if (rank < 7 && b[ahead]) { pmg = (pmg * 2) >> 2; peg = (peg * 2) >> 2; }
      else if (rank >= 3) {
        int promo = (c == WHITE ? 56 : 0) + f;
        peg += (cheb64(oppK, promo) - cheb64(ownK, promo)) * rank;
      }
      if (pawnAtt[c] & BIT(sq)) { pmg += P_psup_mg; peg += P_psup_eg; }
      {
        int s2 = sq - dir;
        while (s2 >= 0 && s2 < 64 && !b[s2]) s2 -= dir;
        if (s2 >= 0 && s2 < 64 && b[s2] == PC(ROOK, c)) { pmg += P_rbehind_mg; peg += P_rbehind_eg; }
      }
      if (npm[o] == 0 && P_unstop != 0) {
        int promo = (c == WHITE ? 56 : 0) + f, free = 1;
        for (int s2 = sq + dir; free && s2 >= 0 && s2 < 64; s2 += dir) if (b[s2]) free = 0;
        if (free) {
          int dist = 7 - rank;
          if (rank == 1) dist--;
          int kd = cheb64(oppK, promo) - (p->side == o ? 1 : 0);
          if (dist < kd) peg += P_unstop;
        }
      }
      mg += sign * pmg;
      eg += sign * peg;
    }
  }

  // Kaleler açık / yarı açık dosyada
  for (int c = 0; c < 2; c++) {
    U64 bb = p->bb[PC(ROOK, c)];
    int sign = c == WHITE ? 1 : -1;
    while (bb) {
      int sq = lsb(bb); bb &= bb - 1;
      int f = sq & 7;
      if (!pawnCount[c][f + 1]) {
        int open = !pawnCount[c ^ 1][f + 1];
        mg += sign * (open ? P_rookopen_mg : P_rooksemi_mg);
        eg += sign * (open ? P_rookopen_eg : P_rooksemi_eg);
      }
    }
  }

  // Şah dosyaları + piyon fırtınası
  for (int c = 0; c < 2; c++) {
    int kf = p->ksq[c] & 7, pen = 0, o2 = c ^ 1;
    for (int f = kf - 1; f <= kf + 1; f++) {
      if (f < 0 || f > 7) continue;
      if (!pawnCount[c][f + 1]) pen += pawnCount[c ^ 1][f + 1] ? P_kfile_semi : P_kfile_open;
      int ar = pawnMaxRank[o2][f + 1];
      if (ar == 3) pen += P_storm_3; else if (ar == 4) pen += P_storm_4; else if (ar == 5) pen += P_storm_5;
    }
    mg += c == WHITE ? -pen : pen;
  }

  // Piyon kalkanı
  for (int c = 0; c < 2; c++) {
    int ksq = p->ksq[c];
    int kr = c == WHITE ? ksq >> 3 : 7 - (ksq >> 3);
    if (kr > 1) continue;
    int kf = ksq & 7, dir = c == WHITE ? 8 : -8, shield = 0;
    int own = PC(PAWN, c);
    for (int df = -1; df <= 1; df++) {
      int f = kf + df;
      if (f < 0 || f > 7) continue;
      int s1 = ksq + df + dir, s2 = s1 + dir;
      if (b[s1] == own) shield += 2;
      else if (s2 >= 0 && s2 < 64 && b[s2] == own) shield += 1;
    }
    mg += (c == WHITE ? 1 : -1) * shield * P_shield;
  }

  if (phase > 24) phase = 24;
  int score = (mg * phase + eg * (24 - phase)) / 24;

  if (np == 2 && bishops[0] == 1 && bishops[1] == 1) {
    int c0 = lsb(p->bb[PC(BISHOP, WHITE)]), c1 = lsb(p->bb[PC(BISHOP, BLACK)]);
    if ((((c0 >> 3) + (c0 & 7)) & 1) != (((c1 >> 3) + (c1 & 7)) & 1)) score = (score * 5) / 8;
  }

  int strong = score > 0 ? WHITE : BLACK, weak = strong ^ 1;
  if (pawns[strong] == 0) {
    if (npm[strong] <= 370 && pawns[weak] == 0) score = 0;
    else if (npm[strong] - npm[weak] < 450) score = score / 4;
  }
  if (pawns[weak] == 0 && npm[weak] <= 370 && npm[strong] - npm[weak] >= 450 && score != 0) {
    int wk = p->ksq[weak], sk = p->ksq[strong];
    int wf = wk & 7, wr = wk >> 3, sf = sk & 7, sr = sk >> 3;
    int df = 3 - wf > wf - 4 ? 3 - wf : wf - 4;
    int dr = 3 - wr > wr - 4 ? 3 - wr : wr - 4;
    int bonus = 10 * (df + dr) + 4 * (14 - (iabs(wf - sf) + iabs(wr - sr)));
    score += strong == WHITE ? bonus : -bonus;
  }
  return (p->side == WHITE ? score : -score) + P_tempo;
}
