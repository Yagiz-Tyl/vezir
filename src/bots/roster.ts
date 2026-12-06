// Bot kadrosu: Osmanlı sarayından rütbeler. En zayıftan en güçlüye; her botun kendi arama ayarı, portresi ve
// konuşma karakteri (arketip) vardır. Puanlar YAKLAŞIK: botlar insanlara karşı henüz kalibre edilmedi,
// yalnız kendi aralarında sıralama ölçüldü (tools/seviye-maci.ts).
import type { LevelSpec } from '../play/botLevel.ts';

/** Konuşma karakteri: aynı arketipteki botlar replik havuzunu paylaşır, selamlaması kendine özgüdür. */
export type Archetype = 'cirak' | 'asker' | 'alim' | 'saray';

export type Headwear = 'takke' | 'hotoz' | 'bork' | 'kavuk' | 'sarik' | 'fes' | 'kallavi' | 'tac' | 'yasmak' | 'kalpak';
export type Beard = 'none' | 'mustache' | 'short' | 'full' | 'long';

export interface PortraitSpec {
  skin: string;
  head: Headwear;
  headColor: string;
  /** Başlığın ikinci rengi (sarık sargısı, taç taşı vb.) */
  headAccent: string;
  robe: string;
  trim: string;
  beard: Beard;
  hair: string;
  /** Arka plan çini rengi */
  tile: string;
  plume?: boolean;
  /** Kürk yaka rengi (yüksek rütbeler) */
  fur?: string;
}

export interface BotDef {
  id: string;
  /** Kişi adı (dile göre değişmez; "Sultan" gibi unvansız olanlarda boş) */
  name: string;
  /** Yaklaşık puan (gösterim için) */
  rating: number;
  archetype: Archetype;
  spec: LevelSpec;
  portrait: PortraitSpec;
}

const S = (nodes: number, multipv: number, marginCp: number, temperature: number, blunderChance: number, blunderCp: number, untimedMs: number, seesMate = true): LevelSpec => ({
  nodes, multipv, marginCp, temperature, blunderChance, blunderCp, untimedMs, seesMate,
});

const SKIN = { a: '#e9c3a0', b: '#d9a982', c: '#c48d68', d: '#a8714f' };

export const BOTS: readonly BotDef[] = [
  {
    id: 'acemi', name: 'Cemil', rating: 250, archetype: 'cirak',
    spec: S(300, 8, 420, 260, 0.4, 1500, 900, false),
    portrait: { skin: SKIN.a, head: 'takke', headColor: '#c2453a', headAccent: '#e9b949', robe: '#4f7cb8', trim: '#e9d8b0', beard: 'none', hair: '#4a2f1f', tile: '#3c8fa0' },
  },
  {
    id: 'cariye', name: 'Gülbahar', rating: 400, archetype: 'cirak',
    spec: S(600, 7, 320, 190, 0.3, 1000, 1000, false),
    portrait: { skin: SKIN.a, head: 'hotoz', headColor: '#d9667c', headAccent: '#f2d27a', robe: '#8e4a8c', trim: '#f2d27a', beard: 'none', hair: '#2b1a14', tile: '#c9876a' },
  },
  {
    id: 'bostanci', name: 'Rüstem', rating: 550, archetype: 'cirak',
    spec: S(1_000, 6, 240, 140, 0.24, 750, 1200, false),
    portrait: { skin: SKIN.c, head: 'kalpak', headColor: '#b8322c', headAccent: '#7a1f1a', robe: '#3d6e4a', trim: '#d8c07a', beard: 'mustache', hair: '#2a1d16', tile: '#5f9c5a' },
  },
  {
    id: 'yeniceri', name: 'Hasan', rating: 700, archetype: 'asker',
    spec: S(1_500, 5, 180, 90, 0.18, 450, 1500),
    portrait: { skin: SKIN.b, head: 'bork', headColor: '#f1ead9', headAccent: '#c9a043', robe: '#b23a2e', trim: '#e0b54e', beard: 'mustache', hair: '#20150f', tile: '#2f6fa3', plume: true },
  },
  {
    id: 'katip', name: 'Nuri', rating: 850, archetype: 'alim',
    spec: S(3_000, 5, 130, 65, 0.12, 350, 1600),
    portrait: { skin: SKIN.a, head: 'sarik', headColor: '#f0ead8', headAccent: '#5e8f8a', robe: '#4c5f8e', trim: '#d9c48a', beard: 'short', hair: '#5b4232', tile: '#7aa6b4' },
  },
  {
    id: 'kalfa', name: 'Dilruba', rating: 1000, archetype: 'alim',
    spec: S(6_000, 4, 100, 50, 0.08, 260, 1800),
    portrait: { skin: SKIN.b, head: 'yasmak', headColor: '#2f8f8a', headAccent: '#f0e3c0', robe: '#2a5d78', trim: '#e2b45a', beard: 'none', hair: '#1d1310', tile: '#b0556a' },
  },
  {
    id: 'sipahi', name: 'Murad', rating: 1150, archetype: 'asker',
    spec: S(12_000, 4, 70, 35, 0.05, 200, 2000),
    portrait: { skin: SKIN.c, head: 'sarik', headColor: '#e9e0c9', headAccent: '#b8322c', robe: '#26634f', trim: '#e0b54e', beard: 'full', hair: '#1b120d', tile: '#a8843a', plume: true },
  },
  {
    id: 'kadi', name: 'Ömer', rating: 1300, archetype: 'alim',
    spec: S(25_000, 3, 50, 25, 0.03, 150, 2200),
    portrait: { skin: SKIN.a, head: 'kallavi', headColor: '#f4efe2', headAccent: '#3f7b66', robe: '#2c3d5c', trim: '#c9a96a', beard: 'long', hair: '#d9d4c9', tile: '#4a7f7a' },
  },
  {
    id: 'reis', name: 'Kemal', rating: 1450, archetype: 'asker',
    spec: S(45_000, 3, 35, 18, 0.02, 110, 2400),
    portrait: { skin: SKIN.d, head: 'kavuk', headColor: '#f0e6cf', headAccent: '#2c5aa0', robe: '#1f4f86', trim: '#e9c25a', beard: 'full', hair: '#3a2518', tile: '#2c7f9f' },
  },
  {
    id: 'aga', name: 'İbrahim', rating: 1600, archetype: 'asker',
    spec: S(80_000, 2, 25, 12, 0.01, 80, 2600),
    portrait: { skin: SKIN.b, head: 'bork', headColor: '#e9dfc6', headAccent: '#d9a441', robe: '#7a1f2b', trim: '#e9c25a', beard: 'full', hair: '#2b1a12', tile: '#8c3b3b', plume: true },
  },
  {
    id: 'defterdar', name: 'Selim', rating: 1750, archetype: 'alim',
    spec: S(150_000, 2, 15, 8, 0, 0, 3000),
    portrait: { skin: SKIN.a, head: 'kavuk', headColor: '#f4efe2', headAccent: '#7c5a2c', robe: '#5a4a2a', trim: '#e2c36a', beard: 'short', hair: '#6a5a4a', tile: '#b89448', fur: '#8a6a48' },
  },
  {
    id: 'pasa', name: 'Mehmed', rating: 1900, archetype: 'saray',
    spec: S(300_000, 2, 10, 5, 0, 0, 3500),
    portrait: { skin: SKIN.c, head: 'kavuk', headColor: '#f6f1e4', headAccent: '#b8322c', robe: '#9b2d2a', trim: '#f0c95e', beard: 'full', hair: '#3b3b3b', tile: '#c45b3c', plume: true, fur: '#6b4a32' },
  },
  {
    id: 'vezir', name: 'Lütfi', rating: 2050, archetype: 'saray',
    spec: S(600_000, 2, 5, 3, 0, 0, 4000),
    portrait: { skin: SKIN.b, head: 'kallavi', headColor: '#fbf7ec', headAccent: '#d9a441', robe: '#1f6f63', trim: '#f0c95e', beard: 'long', hair: '#8a8580', tile: '#1f8f8a', plume: true, fur: '#efe6d2' },
  },
  {
    id: 'valide', name: 'Nevcihan', rating: 2200, archetype: 'saray',
    spec: S(1_500_000, 1, 0, 1, 0, 0, 4500),
    portrait: { skin: SKIN.a, head: 'tac', headColor: '#e2b04a', headAccent: '#c2304a', robe: '#5b2a6e', trim: '#f0c95e', beard: 'none', hair: '#2a1712', tile: '#7a3f8f', fur: '#e8dcc4' },
  },
  {
    id: 'sultan', name: '', rating: 2350, archetype: 'saray',
    spec: S(0, 1, 0, 1, 0, 0, 5000),
    portrait: { skin: SKIN.b, head: 'sarik', headColor: '#fbf7ec', headAccent: '#d9a441', robe: '#8f1d2c', trim: '#f2cd60', beard: 'full', hair: '#22160f', tile: '#d9a441', plume: true, fur: '#f3ead6' },
  },
];

export type BotId = (typeof BOTS)[number]['id'];

export const botById = (id: string): BotDef => BOTS.find((b) => b.id === id) ?? BOTS[3];
export const botIndex = (id: string): number => Math.max(0, BOTS.findIndex((b) => b.id === id));
