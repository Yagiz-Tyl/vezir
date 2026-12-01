// Texel ayarı: el yapımı değerlendirmenin parametrelerini oyun sonuçlarına göre ayarlar (koordinat inişi).
//   texel <çıktı.h> <en çok konum> veri1.bin [veri2.bin ...]
// Çıktı: params.h biçiminde başlık (PARAMS_H ile derlenip aday motor yapılır).
#include <math.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#define PARAMS_H "params_rt.h"
#define NO_PAWN_CACHE 1
#define TT_BITS 10
#include "engine.c"

typedef struct { U64 occ; uint8_t pcs[16]; int16_t score; int8_t result; uint8_t stm; uint8_t pad[4]; } Rec;
static Rec *R; static long NR, NTRAIN;
static double K = 1.0;
#define THREADS 2

static void rec_pos(const Rec *r, Pos *p) {
  MEMSET(p, 0, __builtin_offsetof(Pos, acc));
  U64 o = r->occ; int k = 0;
  while (o) {
    int s = lsb(o); o &= o - 1;
    int code = (r->pcs[k >> 1] >> ((k & 1) * 4)) & 15; k++;
    int c = code >= 6, t = code % 6 + 1;
    put(p, PC(t, c), s);
    if (t == KING) p->ksq[c] = s;
  }
  p->side = r->stm; p->ep = -1;
}
typedef struct { long from, to; double sum; } Job;
static void *job(void *a) {
  Job *j = a; double sum = 0; Pos p;
  for (long i = j->from; i < j->to; i++) {
    rec_pos(&R[i], &p);
    int e = hce_eval(&p);
    double ew = p.side == WHITE ? e : -e;
    double pr = 1.0 / (1.0 + exp(-K * ew / 400.0));
    double t = R[i].result * 0.5;
    sum += (pr - t) * (pr - t);
  }
  j->sum = sum; return 0;
}
static double loss(long from, long to) {
  pthread_t th[THREADS]; Job jb[THREADS];
  for (int k = 0; k < THREADS; k++) { jb[k].from = from + (to - from) * k / THREADS; jb[k].to = from + (to - from) * (k + 1) / THREADS; pthread_create(&th[k], 0, job, &jb[k]); }
  double s = 0; for (int k = 0; k < THREADS; k++) { pthread_join(th[k], 0); s += jb[k].sum; }
  return s / (to - from);
}
static double tl(void) { hp_refresh(); return loss(0, NTRAIN); }

int main(int argc, char **argv) {
  if (argc < 4) { fprintf(stderr, "kullanım: texel çıktı.h enCok veri.bin...\n"); return 2; }
  long maxn = atol(argv[2]);
  long cap = 0;
  for (int i = 3; i < argc; i++) { FILE *f = fopen(argv[i], "rb"); if (!f) continue; fseek(f, 0, SEEK_END); cap += ftell(f) / 32; fclose(f); }
  R = malloc(cap * sizeof(Rec));
  for (int i = 3; i < argc; i++) { FILE *f = fopen(argv[i], "rb"); if (!f) continue; NR += fread(R + NR, sizeof(Rec), cap - NR, f); fclose(f); }
  U64 rs = 0x9E3779B97F4A7C15ULL;
  for (long i = NR - 1; i > 0; i--) { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; long j = rs % (i + 1); Rec t = R[i]; R[i] = R[j]; R[j] = t; }
  if (NR > maxn) NR = maxn;
  NTRAIN = NR - NR / 10;
  cv_init();
  // K uyumu
  double bestK = 1, bestL = 1e9;
  for (double k = 0.5; k <= 4.0; k += 0.05) { K = k; double l = tl(); if (l < bestL) { bestL = l; bestK = k; } }
  K = bestK;
  hp_refresh();
  double base = tl(), vbase = loss(NTRAIN, NR);
  fprintf(stderr, "%ld konum, K=%.2f, eğitim kaybı %.6f, doğrulama %.6f\n", NR, K, base, vbase);
  int step[HP_N];
  for (int i = 0; i < HP_N; i++) { int a = HP[i] < 0 ? -HP[i] : HP[i]; step[i] = a / 8 > 1 ? a / 8 : 1; }
  for (int sweep = 0; sweep < 8; sweep++) {
    int improved = 0;
    for (int i = 0; i < HP_N; i++) {
      for (int dir = 1; dir >= -1; dir -= 2) {
        int moved = 0;
        for (;;) {
          int old = HP[i];
          HP[i] = old + dir * step[i];
          double l = tl();
          if (l < base - 1e-9) { base = l; moved = 1; improved++; }
          else { HP[i] = old; break; }
        }
        if (moved) break;
      }
      if (step[i] > 1) step[i] = (step[i] + 1) / 2;
    }
    hp_refresh();
    double v = loss(NTRAIN, NR);
    fprintf(stderr, "tur %d: eğitim %.6f, doğrulama %.6f (%d iyileşme)\n", sweep + 1, base, v, improved);
    if (!improved) break;
    // ara çıktı
    FILE *o = fopen(argv[1], "w");
    for (int k = 0; k < HP_N; k++) fprintf(o, "%s %d\n", HP_NAME[k], HP[k]);
    fclose(o);
  }
  return 0;
}
