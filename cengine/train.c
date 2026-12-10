// NNUE eğitici: (768 → H) × 2 → CReLU → 1, Adam, iş parçacıklı. Veri: datagen.c kayıtları (32 bayt).
//   train <çıktı.nnue> <epok> <lambda> <veri1.bin> [veri2.bin ...]
// Bellek: varsayılan olarak tüm veri belleğe alınır (konum başına ~40 bayt; 16 GB'ta ~190 M konum sınırı).
// Akışlı mod (STREAM=1, ya da veri 200 M konumu aşınca kendiliğinden): veri diskten parça parça okunur, bellekte
// yalnız karıştırma tamponu (BUF_M milyon konum, varsayılan 32 M ≈ 1,3 GB) ve doğrulama örneği (en çok 4 M) durur.
// Her epokta parçaların sırası karışır, tampona 8 rastgele parça dolar ve tampon içinde karıştırılır.
// Doğrulama her iki modda da konumların ~%2'si; akışlı modda hangi konumun ayrıldığı sabittir (konum sırasının özeti).
// Hedef: lambda * sigmoid(puan/400) + (1-lambda) * sonuç (sıradaki taraf açısından). Çıkış = değerlendirme / 400.
#define _LARGEFILE64_SOURCE 1
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#ifndef H
#define H 256
#endif
#ifndef BUCKETS
#define BUCKETS 1
#endif
#ifndef HM
#define HM 0
#endif
#define IN (768 * BUCKETS)
static const unsigned char KB_MAP[32] = {
#if BUCKETS == 4
  0, 0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3
#elif BUCKETS == 2
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1
#else
  0
#endif
};
static inline int kctx(int persp, int ksq) {
  int s = persp == 0 ? ksq : (ksq ^ 56);
  int flip = (HM && (s & 7) >= 4) ? 7 : 0;
  s ^= flip;
  int b = BUCKETS == 1 ? 0 : KB_MAP[(s >> 3) * 4 + (s & 7)];
  return (b * 768) | (flip << 16);
}
#ifndef THREADS
#define THREADS 2
#endif
#define BATCH 16384

typedef struct { uint64_t occ; uint8_t pcs[16]; int16_t score; int8_t result; uint8_t stm; uint8_t pad[4]; } Rec;

static Rec *data; static long ndata, ntrain;
static float W1[IN * H], B1[H], W2[2 * H], B2;
static float mW1[IN * H], vW1[IN * H], mB1[H], vB1[H], mW2[2 * H], vW2[2 * H], mB2, vB2;
static float LAMBDA = 0.75f;
static float SK = 1.0f; // puan ölçeği: hedef = sigmoid(SK * puan / 400); çıkarımda NNUE_SCALE = 400 / SK

typedef struct { float gW1[IN * H], gB1[H], gW2[2 * H], gB2; double loss; long *idx; int from, to; } Work;
static Work work[THREADS];

static int features(const Rec *r, int *us, int *them, int flip) {
  uint64_t o = r->occ; int k = 0, sq[32], code[32], ksq[2] = {0, 0};
  while (o) {
    int s = __builtin_ctzll(o); o &= o - 1;
    s ^= flip;  // yatay ayna artırımı (rok hakkı girdilerde yok; simetri geçerli)
    int c = (r->pcs[k >> 1] >> ((k & 1) * 4)) & 15;
    sq[k] = s; code[k] = c;
    if (c % 6 == 5) ksq[c >= 6] = s;
    k++;
  }
  int kw = kctx(0, ksq[0]), kb = kctx(1, ksq[1]);
  for (int i = 0; i < k; i++) {
    int s = sq[i], color = code[i] >= 6, t = code[i] % 6;
    int fw = (kw & 0xFFFF) + (color * 6 + t) * 64 + (s ^ (kw >> 16));              // beyaz bakışı
    int fb = (kb & 0xFFFF) + ((1 - color) * 6 + t) * 64 + ((s ^ 56) ^ (kb >> 16)); // siyah bakışı
    if (r->stm == 0) { us[i] = fw; them[i] = fb; } else { us[i] = fb; them[i] = fw; }
  }
  return k;
}

static inline float sigm(float x) { return 1.0f / (1.0f + expf(-x)); }

static int g_epoch = 0;
static double sample(const Rec *r, Work *w, int train) {
  int us[32], them[32];
  int flip = (train && !HM) ? (int)((((uintptr_t)r >> 5) * 2654435761u >> 13 ^ (unsigned)g_epoch) & 1) * 7 : 0;
  int n = features(r, us, them, flip);
  float hu[H], ht[H];
  for (int j = 0; j < H; j++) { hu[j] = B1[j]; ht[j] = B1[j]; }
  for (int k = 0; k < n; k++) {
    const float *a = W1 + us[k] * H, *b = W1 + them[k] * H;
    for (int j = 0; j < H; j++) { hu[j] += a[j]; ht[j] += b[j]; }
  }
  float out = B2;
  for (int j = 0; j < H; j++) {
    float au = hu[j] < 0 ? 0 : hu[j] > 1 ? 1 : hu[j];
    float at = ht[j] < 0 ? 0 : ht[j] > 1 ? 1 : ht[j];
    out += au * W2[j] + at * W2[H + j];
  }
  float scoreStm = r->stm == 0 ? r->score : -r->score;
  float res = r->result * 0.5f; if (r->stm == 1) res = 1.0f - res;
  float t = LAMBDA * sigm(scoreStm * SK / 400.0f) + (1 - LAMBDA) * res;
  float p = sigm(out);
  double loss = (double)(p - t) * (p - t);
  if (!train) return loss;
  float g = 2.0f * (p - t) * p * (1 - p);
  w->gB2 += g;
  float du[H], dt[H];
  for (int j = 0; j < H; j++) {
    float au = hu[j] < 0 ? 0 : hu[j] > 1 ? 1 : hu[j];
    float at = ht[j] < 0 ? 0 : ht[j] > 1 ? 1 : ht[j];
    w->gW2[j] += g * au; w->gW2[H + j] += g * at;
    du[j] = (hu[j] > 0 && hu[j] < 1) ? g * W2[j] : 0;
    dt[j] = (ht[j] > 0 && ht[j] < 1) ? g * W2[H + j] : 0;
    w->gB1[j] += du[j] + dt[j];
  }
  for (int k = 0; k < n; k++) {
    float *a = w->gW1 + us[k] * H, *b = w->gW1 + them[k] * H;
    for (int j = 0; j < H; j++) { a[j] += du[j]; b[j] += dt[j]; }
  }
  return loss;
}

static void *run(void *arg) {
  Work *w = arg;
  memset(w->gW1, 0, sizeof w->gW1); memset(w->gB1, 0, sizeof w->gB1); memset(w->gW2, 0, sizeof w->gW2); w->gB2 = 0; w->loss = 0;
  for (int i = w->from; i < w->to; i++) w->loss += sample(w->idx ? &data[w->idx[i]] : &data[i], w, 1);
  return 0;
}

static void adam(float *p, float *m, float *v, float g, float lr, float b1t, float b2t) {
  *m = 0.9f * *m + 0.1f * g;
  *v = 0.999f * *v + 0.001f * g * g;
  float mh = *m / (1 - b1t), vh = *v / (1 - b2t);
  *p -= lr * mh / (sqrtf(vh) + 1e-8f);
}

static uint64_t rs = 0x2545F4914F6CDD1DULL;
static uint64_t rnd(void) { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return rs; }
static float frand(float a) { return ((rnd() >> 11) * (1.0 / 9007199254740992.0) * 2 - 1) * a; }

static void save(const char *path) {
  FILE *f = fopen(path, "wb");
  int32_t h = H;
  if (BUCKETS == 1 && !HM) { fwrite("CVN1", 1, 4, f); fwrite(&h, 4, 1, f); }
  else { fwrite("CVN2", 1, 4, f); int32_t b = BUCKETS, m = HM; fwrite(&h, 4, 1, f); fwrite(&b, 4, 1, f); fwrite(&m, 4, 1, f); }
  for (int i = 0; i < IN * H; i++) { float x = roundf(W1[i] * 255); if (x > 32767) x = 32767; if (x < -32767) x = -32767; int16_t q = (int16_t)x; fwrite(&q, 2, 1, f); }
  for (int i = 0; i < H; i++) { int16_t q = (int16_t)roundf(B1[i] * 255); fwrite(&q, 2, 1, f); }
  for (int i = 0; i < 2 * H; i++) { float x = roundf(W2[i] * 64); if (x > 32767) x = 32767; if (x < -32767) x = -32767; int16_t q = (int16_t)x; fwrite(&q, 2, 1, f); }
  int32_t b2 = (int32_t)roundf(B2 * 255 * 64); fwrite(&b2, 4, 1, f);
  fclose(f);
}

static long step = 0;
/** data[off ...) üzerinde tam yığınlar (BATCH) halinde eğitir; idx verilirse data[idx[i]] sırasıyla. Toplam kaybı döndürür. */
static double train_range(long *idx, long n, float lr) {
  double tl = 0;
  for (long b = 0; b + BATCH <= n; b += BATCH) {
    pthread_t th[THREADS];
    for (int k = 0; k < THREADS; k++) {
      work[k].idx = idx ? idx : NULL;
      work[k].from = (int)(b + (long)BATCH * k / THREADS); work[k].to = (int)(b + (long)BATCH * (k + 1) / THREADS);
      pthread_create(&th[k], 0, run, &work[k]);
    }
    for (int k = 0; k < THREADS; k++) pthread_join(th[k], 0);
    step++;
    float b1t = powf(0.9f, step), b2t = powf(0.999f, step), inv = 1.0f / BATCH;
    for (int k = 1; k < THREADS; k++) {
      for (int i = 0; i < IN * H; i++) work[0].gW1[i] += work[k].gW1[i];
      for (int i = 0; i < H; i++) work[0].gB1[i] += work[k].gB1[i];
      for (int i = 0; i < 2 * H; i++) work[0].gW2[i] += work[k].gW2[i];
      work[0].gB2 += work[k].gB2; work[0].loss += work[k].loss;
    }
    tl += work[0].loss;
    for (int i = 0; i < IN * H; i++) { float g = work[0].gW1[i] * inv; if (g != 0) adam(&W1[i], &mW1[i], &vW1[i], g, lr, b1t, b2t); if (W1[i] > 1.98f) W1[i] = 1.98f; if (W1[i] < -1.98f) W1[i] = -1.98f; }
    for (int i = 0; i < H; i++) adam(&B1[i], &mB1[i], &vB1[i], work[0].gB1[i] * inv, lr, b1t, b2t);
    for (int i = 0; i < 2 * H; i++) adam(&W2[i], &mW2[i], &vW2[i], work[0].gW2[i] * inv, lr, b1t, b2t);
    adam(&B2, &mB2, &vB2, work[0].gB2 * inv, lr, b1t, b2t);
  }
  return tl;
}

static void init_weights(void) {
  for (int i = 0; i < IN * H; i++) W1[i] = frand(0.15f);
  for (int j = 0; j < H; j++) B1[j] = 0.5f;
  for (int j = 0; j < 2 * H; j++) W2[j] = frand(0.05f);
}
static float epoch_lr(int ep, int epochs) {
  return (getenv("LR") ? (float)atof(getenv("LR")) : 0.001f) * (ep >= epochs * 0.75 ? 0.1f : ep >= epochs * 0.5 ? 0.3f : 1.0f);
}

// ---- akışlı mod
typedef struct { int file; long off, n; } Chunk; // off/n: kayıt cinsinden
static uint64_t mix64(uint64_t x) { x += 0x9E3779B97F4A7C15ULL; x = (x ^ (x >> 30)) * 0xBF58476D1CE4E5B9ULL; x = (x ^ (x >> 27)) * 0x94D049BB133111EBULL; return x ^ (x >> 31); }
/** Doğrulamaya ayrılan konumlar: dosya ve kayıt sırasının özeti, ~1/50 (her epokta aynı). */
static inline int held_out(int file, long i) { return mix64(((uint64_t)file << 40) ^ (uint64_t)i) % 50 == 0; }

static int train_stream(char **files, int nfiles, const char *out, int epochs) {
  long bufCap = (long)((getenv("BUF_M") ? atof(getenv("BUF_M")) : 32.0) * 1e6);
  if (bufCap < 4L * BATCH) bufCap = 4L * BATCH;
  long chunkN = bufCap / 8; // tampon = 8 rastgele parça
  long valCap = getenv("VAL_M") ? (long)(atof(getenv("VAL_M")) * 1e6) : 4000000L;
  // Parçalar
  int nch = 0, capch = 1024; Chunk *ch = malloc(capch * sizeof(Chunk)); long total = 0;
  for (int f = 0; f < nfiles; f++) {
    FILE *fp = fopen(files[f], "rb"); if (!fp) { fprintf(stderr, "açılamadı: %s\n", files[f]); continue; }
    fseek(fp, 0, SEEK_END); long n = (long)(ftello64(fp) / (long long)sizeof(Rec)); fclose(fp);
    total += n;
    for (long o = 0; o < n; o += chunkN) {
      if (nch == capch) { capch *= 2; ch = realloc(ch, capch * sizeof(Chunk)); }
      ch[nch++] = (Chunk){ f, o, n - o < chunkN ? n - o : chunkN };
    }
  }
  data = malloc((size_t)bufCap * sizeof(Rec));
  Rec *val = malloc((size_t)valCap * sizeof(Rec)); long nval = 0, nheld = 0;
  if (!data || !val) { fprintf(stderr, "bellek yetmedi (BUF_M küçült)\n"); return 1; }
  // Doğrulama örneği: dosyalar bir kez baştan sona okunur
  for (int c = 0; c < nch && nval < valCap; c++) {
    FILE *fp = fopen(files[ch[c].file], "rb"); if (!fp) continue;
    fseeko64(fp, (long long)ch[c].off * sizeof(Rec), SEEK_SET);
    long got = (long)fread(data, sizeof(Rec), ch[c].n, fp); fclose(fp);
    for (long i = 0; i < got && nval < valCap; i++) if (held_out(ch[c].file, ch[c].off + i)) val[nval++] = data[i];
  }
  nheld = total / 50;
  fprintf(stderr, "AKIŞLI: %ld konum (~%ld eğitim), %d parça × en çok %ld, tampon %ld konum (%.1f GB), doğrulama %ld, H=%d, kova=%d, ayna=%d, lambda=%.2f\n",
          total, total - nheld, nch, chunkN, bufCap, bufCap * (double)sizeof(Rec) / 1e9, nval, H, BUCKETS, HM, LAMBDA);
  init_weights();
  int *order = malloc(nch * sizeof(int));
  for (int c = 0; c < nch; c++) order[c] = c;
  for (int ep = 0; ep < epochs; ep++) {
    g_epoch = ep;
    float lr = epoch_lr(ep, epochs);
    for (int i = nch - 1; i > 0; i--) { int j = (int)(rnd() % (i + 1)); int t = order[i]; order[i] = order[j]; order[j] = t; }
    double tl = 0; long used = 0; time_t t0 = time(0);
    for (int c = 0; c < nch;) {
      long n = 0;
      while (c < nch && n + ch[order[c]].n <= bufCap) { // tampona sığdığı kadar parça
        Chunk k = ch[order[c++]];
        FILE *fp = fopen(files[k.file], "rb"); if (!fp) continue;
        fseeko64(fp, (long long)k.off * sizeof(Rec), SEEK_SET);
        long got = (long)fread(data + n, sizeof(Rec), k.n, fp); fclose(fp);
        long w = n; // doğrulamaya ayrılanları yerinde ayıkla (w ≤ n + i olduğundan güvenli)
        for (long i = 0; i < got; i++) if (!held_out(k.file, k.off + i)) data[w++] = data[n + i];
        n = w;
      }
      ndata = n;
      for (long i = n - 1; i > 0; i--) { long j = (long)(rnd() % (uint64_t)(i + 1)); Rec t = data[i]; data[i] = data[j]; data[j] = t; }
      tl += train_range(NULL, n, lr);
      used += n / BATCH * BATCH;
    }
    double vl = 0;
    for (long i = 0; i < nval; i++) vl += sample(&val[i], 0, 0);
    fprintf(stderr, "epok %d: eğitim kaybı %.6f, doğrulama %.6f, lr %.5f, %lds\n", ep + 1, tl / (used ? used : 1), vl / (nval ? nval : 1), lr, (long)(time(0) - t0));
    save(out);
  }
  return 0;
}

int main(int argc, char **argv) {
  if (argc < 5) { fprintf(stderr, "kullanım: train çıktı.nnue epok lambda veri.bin...\n"); return 2; }
  int epochs = atoi(argv[2]);
  LAMBDA = (float)atof(argv[3]);
  if (getenv("SK")) SK = (float)atof(getenv("SK"));
  long cap = 0;
  for (int i = 4; i < argc; i++) { FILE *f = fopen(argv[i], "rb"); if (!f) continue; fseeko64(f, 0, SEEK_END); cap += (long)(ftello64(f) / (long long)sizeof(Rec)); fclose(f); }
  const char *st = getenv("STREAM");
  if (st ? atoi(st) != 0 : cap > 200000000L) return train_stream(argv + 4, argc - 4, argv[1], epochs);
  data = malloc((size_t)cap * sizeof(Rec));
  if (!data) { fprintf(stderr, "bellek yetmedi: %ld konum; STREAM=1 ile akışlı modu kullan\n", cap); return 1; }
  for (int i = 4; i < argc; i++) { FILE *f = fopen(argv[i], "rb"); if (!f) continue; ndata += fread(data + ndata, sizeof(Rec), cap - ndata, f); fclose(f); }
  // Karıştır, %2 doğrulama
  for (long i = ndata - 1; i > 0; i--) { long j = rnd() % (i + 1); Rec t = data[i]; data[i] = data[j]; data[j] = t; }
  ntrain = ndata - ndata / 50;
  fprintf(stderr, "%ld konum (%ld eğitim), H=%d, kova=%d, ayna=%d, lambda=%.2f\n", ndata, ntrain, H, BUCKETS, HM, LAMBDA);
  init_weights();
  long *idx = malloc(ntrain * sizeof(long));
  if (!idx) { fprintf(stderr, "bellek yetmedi; STREAM=1 ile akışlı modu kullan\n"); return 1; }
  for (long i = 0; i < ntrain; i++) idx[i] = i;
  for (int ep = 0; ep < epochs; ep++) {
    g_epoch = ep;
    float lr = epoch_lr(ep, epochs);
    for (long i = ntrain - 1; i > 0; i--) { long j = rnd() % (i + 1); long t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    time_t t0 = time(0);
    double tl = train_range(idx, ntrain, lr);
    double vl = 0;
    for (long i = ntrain; i < ndata; i++) vl += sample(&data[i], 0, 0);
    fprintf(stderr, "epok %d: eğitim kaybı %.6f, doğrulama %.6f, lr %.5f, %lds\n", ep + 1, tl / (ntrain / BATCH * BATCH), vl / (ndata - ntrain), lr, (long)(time(0) - t0));
    save(argv[1]);
  }
  return 0;
}
