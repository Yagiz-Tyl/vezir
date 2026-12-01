// JS motorunun ayarlı değerlendirme tablolarını C başlığına döker (cengine/gen/params.h).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { PARAMS as P, PST_ADJ_MG, PST_ADJ_EG } from '../../src/engine/eval.ts';
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
const BASE_MG: number[][] = [], BASE_EG: number[][] = [];
for (let t = 0; t < 7; t++) { BASE_MG.push(new Array(64).fill(0)); BASE_EG.push(new Array(64).fill(0)); }
const pawnRankMg = [0, -2, 0, 6, 16, 32, 56, 0];
const pawnRankEg = [0, 0, 6, 14, 28, 50, 85, 0];
const kingFile = [8, 16, 6, -6, -10, 4, 22, 12];
for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
  const i = r * 8 + f;
  const dx = Math.abs(f - 3.5), dy = Math.abs(r - 3.5);
  const cen = 7 - (dx + dy);
  const centerFile = f === 3 || f === 4, nearCenter = f === 2 || f === 5;
  const pawnFile = centerFile ? [0, -8, 4, 12, 6, 0, 0, 0][r] : nearCenter ? [0, 0, 2, 5, 3, 0, 0, 0][r] : 0;
  BASE_MG[PAWN][i] = pawnRankMg[r] + pawnFile; BASE_EG[PAWN][i] = pawnRankEg[r];
  BASE_MG[KNIGHT][i] = Math.round(cen * 9 - 28); BASE_EG[KNIGHT][i] = Math.round(cen * 7 - 22);
  BASE_MG[BISHOP][i] = Math.round(cen * 4 - 12) + (r === 0 ? -8 : 0); BASE_EG[BISHOP][i] = Math.round(cen * 3 - 8);
  BASE_MG[ROOK][i] = (centerFile ? 6 : 0) + (r === 6 ? 12 : 0); BASE_EG[ROOK][i] = r === 6 ? 10 : 0;
  BASE_MG[QUEEN][i] = Math.round(cen * 2 - 6); BASE_EG[QUEEN][i] = Math.round(cen * 3 - 8);
  BASE_MG[KING][i] = kingFile[f] - (r === 0 ? 0 : 20 * r); BASE_EG[KING][i] = Math.round(cen * 8 - 24);
}
const names = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];
const PST_MG: number[][] = [new Array(64).fill(0)], PST_EG: number[][] = [new Array(64).fill(0)];
for (let t = 1; t < 7; t++) {
  const sm = P['pst_' + names[t] + '_mg'], se = P['pst_' + names[t] + '_eg'];
  PST_MG.push(Array.from({ length: 64 }, (_, i) => Math.round((BASE_MG[t][i] * sm) / 100) + PST_ADJ_MG[t][i]));
  PST_EG.push(Array.from({ length: 64 }, (_, i) => Math.round((BASE_EG[t][i] * se) / 100) + PST_ADJ_EG[t][i]));
}
let out = '// ÜRETİLDİ: cengine/gen/gen-params.ts — elle düzenleme.\n';
out += `static const int MG_VALUE[7] = {0, 82, ${P.mat_N_mg}, ${P.mat_B_mg}, ${P.mat_R_mg}, ${P.mat_Q_mg}, 0};\n`;
out += `static const int EG_VALUE[7] = {0, ${P.mat_P_eg}, ${P.mat_N_eg}, ${P.mat_B_eg}, ${P.mat_R_eg}, ${P.mat_Q_eg}, 0};\n`;
out += `static const short PST_MG[7][64] = {${PST_MG.map((a) => '{' + a.join(',') + '}').join(',\n')}};\n`;
out += `static const short PST_EG[7][64] = {${PST_EG.map((a) => '{' + a.join(',') + '}').join(',\n')}};\n`;
out += `static const int PASSED_MG_S[8] = {0, ${[1, 2, 3, 4, 5, 6].map((r) => P['pass_mg_' + r]).join(', ')}, 0};\n`;
out += `static const int PASSED_EG_S[8] = {0, ${[1, 2, 3, 4, 5, 6].map((r) => P['pass_eg_' + r]).join(', ')}, 0};\n`;
out += `static const int ATT_W[7] = {0, 0, ${P.attw_N}, ${P.attw_B}, ${P.attw_R}, ${P.attw_Q}, 0};\n`;
for (const [k, v] of Object.entries(P)) out += `#define P_${k} (${v})\n`;
// LMR tablosu (JS: floor(0.6 + ln(d) ln(i) / 2.0))
out += 'static const signed char LMR_T[64][64] = {';
for (let d = 0; d < 64; d++) {
  const row: number[] = [];
  for (let i = 0; i < 64; i++) row.push(i < 1 || d < 1 ? 0 : Math.max(0, Math.floor(0.6 + (Math.log(d) * Math.log(i)) / 2.0)));
  out += '{' + row.join(',') + '}' + (d < 63 ? ',' : '');
}
out += '};\n';
// Çalışma zamanında ayarlanabilir sürüm (Texel ayar aracı için): cengine/params_rt.h
const keys = Object.keys(P);
let rt = '// ÜRETİLDİ: cengine/gen/gen-params.ts — ayar aracı için çalışma zamanı parametreleri.\n#define PARAMS_RUNTIME 1\n';
rt += `enum { ${keys.map((k) => 'HP_' + k).join(', ')}, HP_N };\n`;
rt += `static const char *HP_NAME[HP_N] = {${keys.map((k) => '"' + k + '"').join(', ')}};\n`;
rt += `static int HP[HP_N] = {${keys.map((k) => P[k]).join(', ')}};\n`;
for (const k of keys) rt += `#define P_${k} (HP[HP_${k}])\n`;
rt += `static const short BASE_MG[7][64] = {${BASE_MG.map((a) => '{' + a.join(',') + '}').join(',\n')}};\n`;
rt += `static const short BASE_EG[7][64] = {${BASE_EG.map((a) => '{' + a.join(',') + '}').join(',\n')}};\n`;
rt += `static short ADJ_MG[7][64] = {{0},${[1,2,3,4,5,6].map((t) => '{' + Array.from(PST_ADJ_MG[t]).join(',') + '}').join(',\n')}};\n`;
rt += `static short ADJ_EG[7][64] = {{0},${[1,2,3,4,5,6].map((t) => '{' + Array.from(PST_ADJ_EG[t]).join(',') + '}').join(',\n')}};\n`;
rt += `static int MG_VALUE[7], EG_VALUE[7], PASSED_MG_S[8], PASSED_EG_S[8], ATT_W[7];\nstatic short PST_MG[7][64], PST_EG[7][64];\n`;
rt += `static int iround(double x) { double y = x + 0.5; int i = (int)y; if (y < i) i--; return i; } /* JS Math.round */\n`;
rt += `static void hp_refresh(void) {\n  int v[7] = {0, 82, P_mat_N_mg, P_mat_B_mg, P_mat_R_mg, P_mat_Q_mg, 0}, e[7] = {0, P_mat_P_eg, P_mat_N_eg, P_mat_B_eg, P_mat_R_eg, P_mat_Q_eg, 0};\n  int sm[7] = {0, P_pst_P_mg, P_pst_N_mg, P_pst_B_mg, P_pst_R_mg, P_pst_Q_mg, P_pst_K_mg}, se[7] = {0, P_pst_P_eg, P_pst_N_eg, P_pst_B_eg, P_pst_R_eg, P_pst_Q_eg, P_pst_K_eg};\n  for (int t = 0; t < 7; t++) { MG_VALUE[t] = v[t]; EG_VALUE[t] = e[t]; for (int i = 0; i < 64; i++) { PST_MG[t][i] = t ? (short)(iround(BASE_MG[t][i] * sm[t] / 100.0) + ADJ_MG[t][i]) : 0; PST_EG[t][i] = t ? (short)(iround(BASE_EG[t][i] * se[t] / 100.0) + ADJ_EG[t][i]) : 0; } }\n  int pm[8] = {0, P_pass_mg_1, P_pass_mg_2, P_pass_mg_3, P_pass_mg_4, P_pass_mg_5, P_pass_mg_6, 0}, pe[8] = {0, P_pass_eg_1, P_pass_eg_2, P_pass_eg_3, P_pass_eg_4, P_pass_eg_5, P_pass_eg_6, 0};\n  for (int r = 0; r < 8; r++) { PASSED_MG_S[r] = pm[r]; PASSED_EG_S[r] = pe[r]; }\n  int aw[7] = {0, 0, P_attw_N, P_attw_B, P_attw_R, P_attw_Q, 0}; for (int t = 0; t < 7; t++) ATT_W[t] = aw[t];\n}\n`;
rt += out.slice(out.indexOf('static const signed char LMR_T'));
require('node:fs').writeFileSync(new URL('../params_rt.h', import.meta.url), rt);
process.stdout.write(out);
