// Yerel komut satırı: perft, eval, bench, search (geliştirme ve doğrulama için)
#include <stdio.h>
#include <stdlib.h>
#include "engine.c"

static void print_info(int d, int k, int mate, int v, double n, double t, int l) {
  (void)l; fprintf(stderr, "info depth %d multipv %d score %s %d nodes %.0f time %.0f nps %.0f pv %s\n", d, k, mate ? "mate" : "cp", v, n, t, n * 1000 / t, pv_text);
}
static int setpos(const char *fen, const char *moves) {
  snprintf(io_buf, sizeof io_buf, "%s|%s", fen, moves ? moves : "");
  return cv_set_position();
}
static int load_net(const char *path) {
  FILE *f = fopen(path, "rb"); if (!f) return 0;
  int n = (int)fread(net_buf, 1, sizeof net_buf, f); fclose(f);
  return cv_net_load(n);
}
int main(int argc, char **argv) {
  cv_init();
  if (getenv("CV_NET") && !load_net(getenv("CV_NET"))) { fprintf(stderr, "ağ yüklenemedi\n"); return 1; }
  if (argc >= 4 && !strcmp(argv[1], "perft")) {
    if (!setpos(argv[2], argc > 4 ? argv[4] : 0)) { puts("bad fen"); return 1; }
    printf("%.0f\n", cv_perft(atoi(argv[3]))); return 0;
  }
  if (argc >= 2 && !strcmp(argv[1], "evalfile")) { // stdin: FEN satırları → değerlendirme
    char line[512];
    while (fgets(line, sizeof line, stdin)) {
      line[strcspn(line, "\r\n")] = 0;
      if (!setpos(line, 0)) { puts("ERR"); continue; }
      printf("%d\n", argc >= 3 ? cv_eval_net() : cv_eval());
    }
    return 0;
  }
  if (argc >= 4 && !strcmp(argv[1], "search")) {
    native_info = print_info;
    if (!setpos(argv[2], argc > 4 ? argv[4] : 0)) { puts("bad fen"); return 1; }
    io_buf[0] = 0;
    double t0 = host_now();
    int d = cv_search(atof(argv[3]), 64, 0, 1);
    printf("bestmove %s depth %d nodes %.0f nps %.0f\n", io_buf, d, cv_nodes(), cv_nodes() * 1000 / (host_now() - t0));
    return 0;
  }
  if (argc >= 2 && !strcmp(argv[1], "bench")) { // sabit derinlikte birkaç konum: hız ölçümü
    const char *fens[] = {
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      "r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/P3BPPP/R2QKB1R w KQ - 0 9",
      "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
      "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
      "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10",
    };
    int depth = argc >= 3 ? atoi(argv[2]) : 12;
    double nodes = 0, t0 = host_now();
    for (int i = 0; i < 5; i++) { cv_clear(); setpos(fens[i], 0); io_buf[0] = 0; cv_search(1e9, depth, 0, 1); nodes += cv_nodes(); printf("%s → %s\n", fens[i], io_buf); }
    double el = host_now() - t0;
    printf("nodes %.0f time %.0f ms nps %.0f\n", nodes, el, nodes * 1000 / el);
    return 0;
  }
  fprintf(stderr, "kullanım: cli perft FEN derinlik [hamleler] | evalfile | search FEN ms [hamleler] | bench [derinlik]\n");
  return 2;
}
