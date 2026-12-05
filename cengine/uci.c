// Vezir UCI motoru (yerel, çok iş parçacıklı): Cute Chess, Arena, CCRL testleri gibi UCI arayüzleriyle oynar.
// Derleme: cengine/build-uci.sh (Linux ve Windows .exe; NNUE ağı dosyanın içine gömülür).
// Ana iş parçacığı komutları işler ve arar; okuyucu iş parçacığı arama sırasında "stop", "ponderhit",
// "isready" ve "quit" komutlarını hemen karşılar (engine.c'deki ext_stop / ext_deadline ile).
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <pthread.h>
#include "engine.c"
#include "gen/uci-net.h" // uci_net[], uci_net_len (build-uci.sh üretir)

#define VERSION "Vezir 2026.12"
#define AUTHOR "Yagiz-Tyl (github.com/Yagiz-Tyl/vezir)"

static pthread_mutex_t out_mx = PTHREAD_MUTEX_INITIALIZER;
static void out(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
#include <stdarg.h>
static void out(const char *fmt, ...) {
  va_list ap; va_start(ap, fmt);
  pthread_mutex_lock(&out_mx);
  vprintf(fmt, ap); fputc('\n', stdout); fflush(stdout);
  pthread_mutex_unlock(&out_mx);
  va_end(ap);
}

static void print_info(int d, int k, int mate, int v, double n, double t, int l) {
  (void)k; (void)l;
  out("info depth %d score %s %d nodes %.0f time %.0f nps %.0f pv %s", d, mate ? "mate" : "cp", v, n, t, n * 1000 / (t < 1 ? 1 : t), pv_text);
}

// ---- Komut kuyruğu (okuyucu → ana iş parçacığı)
#define QMAX 256
static char *queue_[QMAX];
static int q_head = 0, q_len = 0;
static pthread_mutex_t q_mx = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t q_cv = PTHREAD_COND_INITIALIZER;
static volatile int searching = 0, pondering = 0, infinite_ = 0, waiting_release = 0, quitting = 0;
static double ponder_budget = 0, ponder_started = 0, ponder_soft = 0, s_start_main = 0;

static void push_line(const char *s) {
  pthread_mutex_lock(&q_mx);
  if (q_len < QMAX) { queue_[(q_head + q_len) % QMAX] = strdup(s); q_len++; }
  pthread_cond_broadcast(&q_cv);
  pthread_mutex_unlock(&q_mx);
}
static char *pop_line(void) {
  pthread_mutex_lock(&q_mx);
  while (q_len == 0) pthread_cond_wait(&q_cv, &q_mx);
  char *s = queue_[q_head]; q_head = (q_head + 1) % QMAX; q_len--;
  pthread_mutex_unlock(&q_mx);
  return s;
}
static int starts(const char *s, const char *w) { size_t n = strlen(w); return !strncmp(s, w, n) && (s[n] == 0 || s[n] == ' '); }

/** Rakibin süresinde düşünme isabeti: normal bütçeden önceden düşünülen süre düşülür, en az %20'si (bottaki kural). */
static double ponderhit_extra(double budget, double pondered) {
  double e = budget - pondered;
  if (e > budget) e = budget;
  if (e < budget * 0.2) e = budget * 0.2;
  return e;
}

static void *reader(void *arg) {
  (void)arg;
  char line[16384];
  while (fgets(line, sizeof line, stdin)) {
    line[strcspn(line, "\r\n")] = 0;
    char *s = line; while (*s == ' ' || *s == '\t') s++;
    pthread_mutex_lock(&q_mx);
    int busy = searching;
    if (busy && starts(s, "stop")) { ext_stop = 1; pondering = 0; infinite_ = 0; pthread_cond_broadcast(&q_cv); pthread_mutex_unlock(&q_mx); continue; }
    if (busy && starts(s, "ponderhit")) {
      if (pondering) { pondering = 0; ext_deadline = host_now() + ponderhit_extra(ponder_budget, host_now() - ponder_started); if (ponder_soft > 0) ext_soft_ms = host_now() - s_start_main + ponderhit_extra(ponder_soft, host_now() - ponder_started); }
      pthread_cond_broadcast(&q_cv); pthread_mutex_unlock(&q_mx); continue;
    }
    if (busy && starts(s, "isready")) { pthread_mutex_unlock(&q_mx); out("readyok"); continue; }
    if (starts(s, "quit")) { quitting = 1; ext_stop = 1; pondering = 0; infinite_ = 0; pthread_cond_broadcast(&q_cv); }
    pthread_mutex_unlock(&q_mx);
    push_line(s);
    if (quitting) return 0;
  }
  push_line("quit"); // giriş kapandı
  return 0;
}

// ---- Seçenekler ve durum
static int opt_threads = 1, opt_overhead = 50, opt_ponder = 0, opt_tm_new = 0, opt_contempt = 0;
static char pos_fen[256] = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
static char *pos_moves = 0; // boşlukla ayrılmış UCI hamleleri
static int pos_ply = 0;

static void set_position(const char *s) {
  const char *p = s + 8; while (*p == ' ') p++;
  if (starts(p, "startpos")) { strcpy(pos_fen, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"); p += 8; }
  else if (starts(p, "fen")) {
    p += 3; while (*p == ' ') p++;
    const char *e = strstr(p, " moves");
    size_t n = e ? (size_t)(e - p) : strlen(p); if (n >= sizeof pos_fen) n = sizeof pos_fen - 1;
    memcpy(pos_fen, p, n); pos_fen[n] = 0; p += n;
  }
  free(pos_moves); pos_moves = 0; pos_ply = 0;
  const char *m = strstr(p, "moves");
  if (m) {
    m += 5; while (*m == ' ') m++;
    pos_moves = strdup(m);
    for (const char *c = m; *c; ) { while (*c == ' ') c++; if (!*c) break; pos_ply++; while (*c && *c != ' ') c++; }
  }
}
static int load_root(void) {
  snprintf(io_buf, sizeof io_buf, "%s|%s", pos_fen, pos_moves ? pos_moves : "");
  return cv_set_position();
}

/** Hamle başına süre (ms): botun thinkTime kuralı + movestogo desteği. */
static double think_time(double remaining, double inc, int ply, int movestogo) {
  double movesLeft = 40 - ply / 4; if (movesLeft < 25) movesLeft = 25;
  if (movestogo > 0 && movestogo + 1 < movesLeft) movesLeft = movestogo + 1;
  double t = remaining / movesLeft + inc * 0.75 - opt_overhead;
  if (movestogo != 1 && t > remaining * 0.1) t = remaining * 0.1;
  if (movestogo == 1 && t > remaining * 0.5) t = remaining * 0.5;
  if (remaining < 20000) { double t2 = remaining / 40 + inc * 0.5 - opt_overhead; if (t2 < t) t = t2; }
  return t < 10 ? 10 : t;
}
/** Yeni süre planı (bottaki timePlan "new" ile aynı): yumuşak sınır + sert sınır. */
static void time_plan_new(double remaining, double inc, int ply, int movestogo, double *soft, double *hard) {
  double movesLeft = 35 - ply / 5; if (movesLeft < 20) movesLeft = 20;
  if (movestogo > 0 && movestogo + 1 < movesLeft) movesLeft = movestogo + 1;
  double s = remaining / movesLeft + inc * 0.8 - opt_overhead;
  if (remaining < 20000) { double s2 = remaining / 30 + inc * 0.6 - opt_overhead; if (s2 < s) s = s2; }
  if (s < 20) s = 20;
  double h = s * 2.5, cap = remaining * (movestogo == 1 ? 0.6 : 0.25) - opt_overhead;
  if (h > cap) h = cap;
  if (h < 30) h = 30;
  if (s > h) s = h;
  *soft = s; *hard = h;
}

static double num_after(const char *s, const char *key, double def) {
  size_t n = strlen(key);
  for (const char *p = s; (p = strstr(p, key)); p += n)
    if ((p == s || p[-1] == ' ') && (p[n] == ' ')) return atof(p + n + 1);
  return def;
}

static void go(const char *s) {
  if (!load_root()) { out("info string gecersiz konum"); out("bestmove 0000"); return; }
  int white = root_pos.side == 0;
  double wtime = num_after(s, "wtime", -1), btime = num_after(s, "btime", -1);
  double winc = num_after(s, "winc", 0), binc = num_after(s, "binc", 0);
  int movestogo = (int)num_after(s, "movestogo", 0);
  double movetime = num_after(s, "movetime", -1);
  int depth = (int)num_after(s, "depth", 64);
  double nodes = num_after(s, "nodes", 0);
  int isPonder = strstr(s, " ponder") || !strncmp(s, "go ponder", 9);
  int isInf = strstr(s, "infinite") != 0;
  double rem = white ? wtime : btime, inc = white ? winc : binc;
  double budget, soft = 0;
  if (movetime > 0) budget = movetime - opt_overhead;
  else if (rem < 0) budget = 1e18;
  else if (opt_tm_new) time_plan_new(rem, inc, pos_ply, movestogo, &soft, &budget);
  else budget = think_time(rem, inc, pos_ply, movestogo);
  if (budget < 1) budget = 1;

  pthread_mutex_lock(&q_mx);
  ext_stop = 0; ext_deadline = 1e300;
  cv_set_soft(isPonder || isInf ? 0 : soft);
  cv_set_contempt(opt_contempt);
  pondering = isPonder; infinite_ = isInf;
  ponder_budget = budget; ponder_soft = soft; ponder_started = s_start_main = host_now();
  searching = 1;
  pthread_mutex_unlock(&q_mx);

  io_buf[0] = 0;
  double mt = (isPonder || isInf) ? 1e18 : budget;
  cv_search(mt, depth < 1 ? 1 : depth > 64 ? 64 : depth, nodes, 1);
  char best[16]; strncpy(best, io_buf, sizeof best - 1); best[sizeof best - 1] = 0;
  char ponder[16] = "";
  { // PV'nin ikinci hamlesi: rakibin beklenen cevabı
    const char *p = pv_text; size_t bl = strlen(best);
    if (bl && !strncmp(p, best, bl) && p[bl] == ' ') { p += bl + 1; size_t n = strcspn(p, " "); if (n > 0 && n < sizeof ponder) { memcpy(ponder, p, n); ponder[n] = 0; } }
  }
  // "go infinite" / "go ponder" erken biterse (mat bulundu, en büyük derinlik) bestmove ancak stop/ponderhit ile verilir
  pthread_mutex_lock(&q_mx);
  while ((infinite_ || pondering) && !ext_stop && !quitting) pthread_cond_wait(&q_cv, &q_mx);
  searching = 0;
  pthread_mutex_unlock(&q_mx);
  if (!best[0]) out("bestmove 0000");
  else if (ponder[0]) out("bestmove %s ponder %s", best, ponder);
  else out("bestmove %s", best);
}

static void setoption(const char *s) {
  const char *n = strstr(s, "name "), *v = strstr(s, " value ");
  if (!n) return;
  n += 5;
  char name[64]; size_t len = v ? (size_t)(v - n) : strlen(n); if (len >= sizeof name) len = sizeof name - 1;
  memcpy(name, n, len); name[len] = 0;
  for (char *c = name; *c; c++) if (*c >= 'A' && *c <= 'Z') *c += 32;
  const char *val = v ? v + 7 : "";
  if (!strcmp(name, "threads")) { opt_threads = atoi(val); cv_set_threads(opt_threads); }
  else if (!strcmp(name, "move overhead")) opt_overhead = atoi(val);
  else if (!strcmp(name, "ponder")) opt_ponder = !strcmp(val, "true");
  else if (!strcmp(name, "clear hash")) cv_clear();
  else if (!strcmp(name, "timemanager")) opt_tm_new = !strcmp(val, "new");
  else if (!strcmp(name, "contempt")) opt_contempt = atoi(val);
  // Hash: tablo boyutu derlemede sabit (TT_BITS); arayüzler gönderdiği için kabul edilir ve yok sayılır
}

int main(void) {
  setvbuf(stdout, 0, _IOFBF, 1 << 16);
  cv_init();
  memcpy(net_buf, uci_net, uci_net_len);
  if (!cv_net_load((int)uci_net_len)) { out("info string NNUE agi yuklenemedi, el yapimi degerlendirme kullaniliyor"); }
  native_info = print_info;
  cv_set_threads(1);
  pthread_t rt;
  pthread_create(&rt, 0, reader, 0);
  for (;;) {
    char *s = pop_line();
    if (starts(s, "uci")) {
      out("id name " VERSION);
      out("id author " AUTHOR);
      out("option name Hash type spin default %d min 1 max 65536", (int)((sizeof(TTE) << TT_BITS) >> 20));
      out("option name Threads type spin default 1 min 1 max %d", SMP_TD_MAX);
      out("option name Ponder type check default false");
      out("option name Move Overhead type spin default 50 min 0 max 5000");
      out("option name Clear Hash type button");
      out("option name TimeManager type combo default old var old var new");
      out("option name Contempt type spin default 0 min -200 max 200");
      out("uciok");
    } else if (starts(s, "isready")) out("readyok");
    else if (starts(s, "ucinewgame")) cv_clear();
    else if (starts(s, "position")) set_position(s);
    else if (starts(s, "go")) go(s);
    else if (starts(s, "setoption")) setoption(s);
    else if (starts(s, "quit")) { free(s); break; }
    // stop/ponderhit arama dışında gelirse yok sayılır
    free(s);
  }
  fflush(stdout);
  _Exit(0);
}
