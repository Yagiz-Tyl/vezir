// Lazy SMP ölçümü: aynı motorun N1 iş parçacıklı ve N2 iş parçacıklı sürümlerini sabit süreyle oynatır.
//   gcc -O3 -march=native -DSMP=1 smpmatch.c -lpthread -lm -o smpmatch
//   CV_NET=nets/cv-nnue-1.nnue ./smpmatch <çift sayısı> <ms> <n1> <n2> [tohum]
// Aynı süreçte oynadıkları için her hamleden önce tablolar temizlenir (iki taraf için de eşit).
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include "engine.c"

static int load_net(const char *path) {
  FILE *f = fopen(path, "rb"); if (!f) return 0;
  int n = (int)fread(net_buf, 1, sizeof net_buf, f); fclose(f);
  return cv_net_load(n);
}
static char moves_buf[16384];
static int setpos(const char *moves) {
  snprintf(io_buf, sizeof io_buf, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1|%s", moves);
  return cv_set_position();
}
static U64 rs = 1;
static U64 rnd(void) { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return rs; }

// Dönüş: beyaz açısından 1 / 0.5 / 0
static double play(const char *opening, int threadsW, int threadsB, double ms) {
  strcpy(moves_buf, opening);
  U64 hist[1024]; int nh = 0;
  int bigW = 0, drawish = 0;
  for (int ply = 0; ply < 400; ply++) {
    setpos(moves_buf);
    hist[nh++] = root_pos.key;
    int reps = 0; for (int i = 0; i < nh - 1; i++) if (hist[i] == root_pos.key) reps++;
    if (reps >= 2 || root_pos.half >= 100 || insufficient(&root_pos)) return 0.5;
    if (cv_legal() == 0) return cv_in_check() ? (root_pos.side == 0 ? 0.0 : 1.0) : 0.5;
    setpos(moves_buf);
    cv_clear();
    cv_set_threads(root_pos.side == 0 ? threadsW : threadsB);
    io_buf[0] = 0;
    cv_search(ms, 64, 0, 1);
    char mv[8]; strcpy(mv, io_buf);
    if (!mv[0]) return 0.5;
    int sc = s_best_score; // sıradaki taraf açısından
    int scW = root_pos.side == 0 ? sc : -sc;
    if (abs(scW) > 1000) { if (++bigW >= 4) return scW > 0 ? 1.0 : 0.0; } else bigW = 0;
    if (ply > 80 && abs(sc) < 10) { if (++drawish >= 10) return 0.5; } else drawish = 0;
    size_t l = strlen(moves_buf);
    snprintf(moves_buf + l, sizeof moves_buf - l, "%s%s", l ? " " : "", mv);
  }
  return 0.5;
}

int main(int argc, char **argv) {
  cv_init();
  if (getenv("CV_NET") && !load_net(getenv("CV_NET"))) { fprintf(stderr, "ağ yüklenemedi\n"); return 1; }
  int pairs = argc > 1 ? atoi(argv[1]) : 50;
  double ms = argc > 2 ? atof(argv[2]) : 100;
  int n1 = argc > 3 ? atoi(argv[3]) : 1, n2 = argc > 4 ? atoi(argv[4]) : 2;
  rs = argc > 5 ? strtoull(argv[5], 0, 10) : 12345;
  double score2 = 0; int games = 0, w = 0, d = 0, l = 0;
  for (int pr = 0; pr < pairs; pr++) {
    // Rastgele 8 yarım hamlelik açılış
    char op[256] = "";
    for (int k = 0; k < 8; k++) {
      setpos(op);
      int n = cv_legal(); if (n == 0) break;
      char list[4096]; strcpy(list, io_buf);
      int pick = (int)(rnd() % (U64)n);
      char *t = strtok(list, " "); for (int i = 0; i < pick && t; i++) t = strtok(0, " ");
      size_t len = strlen(op); snprintf(op + len, sizeof op - len, "%s%s", len ? " " : "", t);
    }
    for (int sw = 0; sw < 2; sw++) {
      double r = sw == 0 ? play(op, n2, n1, ms) : 1.0 - play(op, n1, n2, ms); // r: n2 tarafının puanı
      score2 += r; games++;
      if (r == 1) w++; else if (r == 0) l++; else d++;
    }
    double p = score2 / games;
    double elo = (p <= 0 || p >= 1) ? 0 : -400 * log10(1 / p - 1);
    // Hata payı (üçlü sonuç varyansı)
    double var = (w * pow(1 - p, 2) + d * pow(0.5 - p, 2) + l * pow(0 - p, 2)) / games;
    double se = sqrt(var / games);
    double lo = p - 1.96 * se, hi = p + 1.96 * se;
    double eLo = (lo <= 0) ? -999 : -400 * log10(1 / lo - 1), eHi = (hi >= 1) ? 999 : -400 * log10(1 / hi - 1);
    printf("%d oyun: %d iş parçacığı  +%d -%d =%d  Elo %+.0f (%+.0f … %+.0f)\n", games, n2, w, l, d, elo, eLo, eHi);
    fflush(stdout);
  }
  return 0;
}
