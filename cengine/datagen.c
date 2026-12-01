// Yerel veri üretici: datagen <çıktı.bin> <tohum> <oyun> [düğüm=5000]
#include <stdio.h>
#include <stdlib.h>
#define TT_BITS 18
#include "engine.c"
int main(int argc, char **argv) {
  if (argc < 4) { fprintf(stderr, "kullanım: datagen çıktı.bin tohum oyun [düğüm]\n"); return 2; }
  FILE *out = fopen(argv[1], "ab");
  cv_init();
  cv_dg_seed(atof(argv[2]));
  int games = atoi(argv[3]);
  double nodes = argc > 4 ? atof(argv[4]) : 5000, t0 = host_now();
  long total = 0;
  for (int g = 0; g < games; g++) {
    int n = dg_play_game(nodes);
    fwrite(dg_recs, sizeof(DgRec), n, out);
    total += n;
    if ((g + 1) % 20 == 0) { fflush(out); fprintf(stderr, "\r%d oyun, %ld konum, %.0f konum/sn   ", g + 1, total, total * 1000.0 / (host_now() - t0)); }
  }
  fclose(out);
  return 0;
}
