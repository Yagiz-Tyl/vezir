// NNUE: (768 → H) × 2 bakış açısı → CReLU → 1. Akümülatör hamle yapılırken artımlı güncellenir.
// Ağ dosyası biçimi (küçük uçlu): "CVN1", int32 H, int16 W1[768*H], int16 B1[H], int16 W2[2H], int32 B2.
// Nicemleme: QA = 255 (ilk katman), QB = 64 (çıkış); değerlendirme = çıkış * 400 / (QA * QB) santipiyon.
#ifndef NNUE_H
#define NNUE_H 256
#endif
#ifndef NNUE_BUCKETS
#define NNUE_BUCKETS 1   // şah kovası sayısı (1, 2 veya 4); 1'den büyükse NNUE_HM=1 gerekir
#endif
#ifndef NNUE_HM
#define NNUE_HM 0        // yatay ayna: kendi şahı e-h dosyalarındaysa tahta aynalanır
#endif
#define NNUE_IN (768 * NNUE_BUCKETS)
#define NNUE_QA 255
#define NNUE_QB 64
#ifndef NNUE_SCALE
#define NNUE_SCALE 154  // ağlar SK=2,6 ile eğitilir (hedef sigmoid(2,6·puan/400)); 400/2,6 ≈ 154 → çıktı el yapımı santipiyon ölçeğinde
#endif

typedef struct { i16 v[2][NNUE_H] __attribute__((aligned(16))); } Acc;
typedef struct { int n_add, n_sub; int add_pc[2], add_sq[2], sub_pc[2], sub_sq[2]; } NnueDelta;
#define NNUE_ADD(d, pc, sq) do { (d).add_pc[(d).n_add] = (pc); (d).add_sq[(d).n_add++] = (sq); } while (0)
#define NNUE_SUB(d, pc, sq) do { (d).sub_pc[(d).n_sub] = (pc); (d).sub_sq[(d).n_sub++] = (sq); } while (0)

static int nnue_on = 0;
static i16 NN_W1[NNUE_IN * NNUE_H] __attribute__((aligned(16)));
static i16 NN_B1[NNUE_H] __attribute__((aligned(16)));
static i16 NN_W2[2 * NNUE_H] __attribute__((aligned(16)));
static int32_t NN_B2;

// Kova haritası (aynalanmış yarı tahta: yatay*4 + dosya a..d)
static const uint8_t KB_MAP[32] = {
#if NNUE_BUCKETS == 4
  0, 0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3
#elif NNUE_BUCKETS == 2
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1
#else
  0
#endif
};
// Bakış açısının şah bağlamı: (kova * 768) | (ayna xor << 16)
static inline int nn_kctx(int persp, int ksq) {
  int s = persp == WHITE ? ksq : (ksq ^ 56);
  int flip = (NNUE_HM && (s & 7) >= 4) ? 7 : 0;
  s ^= flip;
  int b = NNUE_BUCKETS == 1 ? 0 : KB_MAP[(s >> 3) * 4 + (s & 7)];
  return (b * 768) | (flip << 16);
}
static inline int nn_feat(int persp, int pc, int sq, int kc) {
  int c = pc >> 3, t = pc & 7;
  int s = (persp == WHITE ? sq : (sq ^ 56)) ^ (kc >> 16);
  return (kc & 0xFFFF) + ((c == persp ? 0 : 1) * 6 + (t - 1)) * 64 + s;
}

static inline void acc_add(i16 *a, int f) { const i16 *w = NN_W1 + f * NNUE_H; for (int i = 0; i < NNUE_H; i++) a[i] += w[i]; }
static inline void acc_sub(i16 *a, int f) { const i16 *w = NN_W1 + f * NNUE_H; for (int i = 0; i < NNUE_H; i++) a[i] -= w[i]; }

static void nnue_refresh_persp(i16 *a, const uint8_t *board, int persp, int kc) {
  for (int i = 0; i < NNUE_H; i++) a[i] = NN_B1[i];
  for (int s = 0; s < 64; s++) if (board[s]) acc_add(a, nn_feat(persp, board[s], s, kc));
}
static void nnue_refresh_impl(i16 acc[2][NNUE_H], const uint8_t *board, const int *ksq) {
  for (int persp = 0; persp < 2; persp++) nnue_refresh_persp(acc[persp], board, persp, nn_kctx(persp, ksq[persp]));
}
#define nnue_refresh(p) do { if (nnue_on) nnue_refresh_impl((p)->acc.v, (p)->board, (p)->ksq); } while (0)

static inline void nnue_apply_persp(i16 *a, const NnueDelta *d, int persp, int kc) {
  if (d->n_add == 1 && d->n_sub == 1) {
    const i16 *wa = NN_W1 + nn_feat(persp, d->add_pc[0], d->add_sq[0], kc) * NNUE_H;
    const i16 *ws = NN_W1 + nn_feat(persp, d->sub_pc[0], d->sub_sq[0], kc) * NNUE_H;
    for (int i = 0; i < NNUE_H; i++) a[i] += wa[i] - ws[i];
  } else if (d->n_add == 1 && d->n_sub == 2) {
    const i16 *wa = NN_W1 + nn_feat(persp, d->add_pc[0], d->add_sq[0], kc) * NNUE_H;
    const i16 *ws = NN_W1 + nn_feat(persp, d->sub_pc[0], d->sub_sq[0], kc) * NNUE_H;
    const i16 *ws2 = NN_W1 + nn_feat(persp, d->sub_pc[1], d->sub_sq[1], kc) * NNUE_H;
    for (int i = 0; i < NNUE_H; i++) a[i] += wa[i] - ws[i] - ws2[i];
  } else {
    for (int k = 0; k < d->n_add; k++) acc_add(a, nn_feat(persp, d->add_pc[k], d->add_sq[k], kc));
    for (int k = 0; k < d->n_sub; k++) acc_sub(a, nn_feat(persp, d->sub_pc[k], d->sub_sq[k], kc));
  }
}
// Şah bağlamı (kova/ayna) değiştiyse o bakış açısı baştan hesaplanır, değilse artımlı güncellenir
#define nnue_update(p, q, d, kingMove) do { if (nnue_on) nnue_update_impl((p), (q), (d)); } while (0)
#define nnue_update_impl(p, q, d) do { \
  for (int persp_ = 0; persp_ < 2; persp_++) { \
    int kcn_ = nn_kctx(persp_, (q)->ksq[persp_]); \
    if (kcn_ != nn_kctx(persp_, (p)->ksq[persp_])) nnue_refresh_persp((q)->acc.v[persp_], (q)->board, persp_, kcn_); \
    else nnue_apply_persp((q)->acc.v[persp_], (d), persp_, kcn_); \
  } } while (0)

#ifdef __wasm_simd128__
#include <wasm_simd128.h>
static int nnue_eval_acc(i16 acc[2][NNUE_H], int side) {
  const v128_t zero = wasm_i16x8_splat(0), qa = wasm_i16x8_splat(NNUE_QA);
  v128_t s0 = wasm_i32x4_splat(0), s1 = wasm_i32x4_splat(0);
  const i16 *us = acc[side], *them = acc[side ^ 1];
  for (int i = 0; i < NNUE_H; i += 8) {
    v128_t a = wasm_i16x8_min(wasm_i16x8_max(wasm_v128_load(us + i), zero), qa);
    v128_t b = wasm_i16x8_min(wasm_i16x8_max(wasm_v128_load(them + i), zero), qa);
    s0 = wasm_i32x4_add(s0, wasm_i32x4_dot_i16x8(a, wasm_v128_load(NN_W2 + i)));
    s1 = wasm_i32x4_add(s1, wasm_i32x4_dot_i16x8(b, wasm_v128_load(NN_W2 + NNUE_H + i)));
  }
  v128_t s = wasm_i32x4_add(s0, s1);
  int32_t sum = wasm_i32x4_extract_lane(s, 0) + wasm_i32x4_extract_lane(s, 1) + wasm_i32x4_extract_lane(s, 2) + wasm_i32x4_extract_lane(s, 3);
  int64_t out = (int64_t)sum + NN_B2;
  return (int)(out * NNUE_SCALE / (NNUE_QA * NNUE_QB));
}
#else
static int nnue_eval_acc(i16 acc[2][NNUE_H], int side) {
  const i16 *us = acc[side], *them = acc[side ^ 1];
  int32_t sum = 0;
  for (int i = 0; i < NNUE_H; i++) {
    int v = us[i] < 0 ? 0 : us[i] > NNUE_QA ? NNUE_QA : us[i];
    sum += v * NN_W2[i];
  }
  for (int i = 0; i < NNUE_H; i++) {
    int v = them[i] < 0 ? 0 : them[i] > NNUE_QA ? NNUE_QA : them[i];
    sum += v * NN_W2[NNUE_H + i];
  }
  int64_t out = (int64_t)sum + NN_B2;
  return (int)(out * NNUE_SCALE / (NNUE_QA * NNUE_QB));
}
#endif

// Ağı bayt dizisinden yükler; başarıda 1. "CVN1": int32 H (kova 1, ayna yok); "CVN2": int32 H, int32 kova, int32 ayna.
static int nnue_load(const uint8_t *buf, int len) {
  if (len < 8 || buf[0] != 'C' || buf[1] != 'V' || buf[2] != 'N' || (buf[3] != '1' && buf[3] != '2')) return 0;
  int v2 = buf[3] == '2';
  int h = buf[4] | (buf[5] << 8) | (buf[6] << 16) | (buf[7] << 24);
  int b = 1, hm = 0, off = 8;
  if (v2) { b = buf[8] | (buf[9] << 8); hm = buf[12]; off = 16; }
  int need = off + 2 * (NNUE_IN * NNUE_H + NNUE_H + 2 * NNUE_H) + 4;
  if (h != NNUE_H || b != NNUE_BUCKETS || hm != NNUE_HM || len < need) return 0;
  const uint8_t *q = buf + off;
  for (int i = 0; i < NNUE_IN * NNUE_H; i++, q += 2) NN_W1[i] = (i16)(q[0] | (q[1] << 8));
  for (int i = 0; i < NNUE_H; i++, q += 2) NN_B1[i] = (i16)(q[0] | (q[1] << 8));
  for (int i = 0; i < 2 * NNUE_H; i++, q += 2) NN_W2[i] = (i16)(q[0] | (q[1] << 8));
  NN_B2 = (int32_t)(q[0] | (q[1] << 8) | (q[2] << 16) | ((uint32_t)q[3] << 24));
  nnue_on = 1;
  return 1;
}
