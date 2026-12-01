// Açılış kitabı: SAN hatlarından konum-ağacı kurar. Hamle seçimi iki biçimde yapılır:
//  • tohumsuz  → en yüksek ağırlıklı hamle (her zaman aynı, kararlı)
//  • tohumlu   → ağırlıklı rastgele; aynı (tohum, konum) için hep aynı sonuç.
//    Yeni oyun yeni tohum alır → her oyun farklı açılışla başlar, oyun içinde ise karar değişmez.
import { Position } from '../chess/position.ts';
import { moveToUci, parseSan } from '../chess/notation.ts';
import { moveToSan } from '../chess/notation.ts';
import { START_FEN } from '../chess/types.ts';
import { BOOK_LINES } from './lines.ts';

export interface BookMove {
  uci: string;
  san: string;
  weight: number;
}

export interface BookNode {
  moves: BookMove[];
  name?: string;
  eco?: string;
}

export interface BookPick {
  uci: string;
  san: string;
  name?: string;
  eco?: string;
  alternatives: BookMove[];
}

export class OpeningBook {
  private readonly nodes = new Map<string, BookNode>();
  readonly errors: string[] = [];

  constructor(lines = BOOK_LINES) {
    for (const line of lines) this.add(line.san, line.weight, line.name, line.eco);
  }

  private add(sanLine: string, weight: number, name: string, eco: string): void {
    const pos = Position.fromFen(START_FEN);
    const sans = sanLine.split(/\s+/).filter(Boolean);
    for (let i = 0; i < sans.length; i++) {
      const m = parseSan(pos, sans[i]);
      if (m === null) {
        this.errors.push(`${name}: "${sans[i]}" (${i + 1}. ply) yasadışı — hat: ${sanLine}`);
        return;
      }
      const key = pos.key();
      let node = this.nodes.get(key);
      if (!node) {
        node = { moves: [] };
        this.nodes.set(key, node);
      }
      const uci = moveToUci(m);
      const san = moveToSan(pos, m);
      const ex = node.moves.find((x) => x.uci === uci);
      if (ex) ex.weight += weight;
      else node.moves.push({ uci, san, weight });
      pos.makeMove(m);
      // Ad: bir düğüme ilk ulaşan hat adını verir (ortak dallar genel hatlarla önceden adlandırılır)
      const nk = pos.key();
      let next = this.nodes.get(nk);
      if (!next) {
        next = { moves: [] };
        this.nodes.set(nk, next);
      }
      if (!next.name) {
        next.name = name;
        next.eco = eco;
      }
    }
  }

  get size(): number {
    return this.nodes.size;
  }

  node(pos: Position): BookNode | undefined {
    return this.nodes.get(pos.key());
  }

  /** Bu konumun açılış adı (kitapta kayıtlıysa). */
  nameOf(pos: Position): { name: string; eco: string } | null {
    const n = this.nodes.get(pos.key());
    return n?.name ? { name: n.name, eco: n.eco ?? '' } : null;
  }

  /** Konum için kitap hamlesi; `seed` verilirse çeşitlilik için ağırlıklı rastgele, yoksa en ağır hamle. */
  pick(pos: Position, seed?: number): BookPick | null {
    const n = this.nodes.get(pos.key());
    if (!n || n.moves.length === 0) return null;
    const sorted = [...n.moves].sort((a, b) => b.weight - a.weight);
    let chosen = sorted[0];
    if (seed !== undefined && sorted.length > 1) {
      const total = sorted.reduce((s, x) => s + x.weight, 0);
      let r = hash01(seed, pos.key()) * total;
      for (const m of sorted) {
        r -= m.weight;
        if (r < 0) { chosen = m; break; }
      }
    }
    const after = pos.clone();
    const mv = parseSan(after, chosen.san);
    let name: string | undefined;
    let eco: string | undefined;
    if (mv !== null) {
      after.makeMove(mv);
      const nn = this.nodes.get(after.key());
      name = nn?.name;
      eco = nn?.eco;
    }
    return { uci: chosen.uci, san: chosen.san, name, eco, alternatives: sorted.filter((x) => x !== chosen) };
  }

  /** Oyun boyunca görülen en son açılış adı (kitaptan çıkıldıktan sonra da korunur). */
  nameForGame(positions: Position[]): { name: string; eco: string } | null {
    let last: { name: string; eco: string } | null = null;
    for (const p of positions) {
      const n = this.nameOf(p);
      if (n) last = n;
    }
    return last;
  }
}

/** (tohum, anahtar) → [0,1): deterministik karma (FNV-1a + karıştırma). */
export function hash01(seed: number, key: string): number {
  let h = 2166136261 ^ (seed >>> 0);
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

let shared: OpeningBook | null = null;
export function getBook(): OpeningBook {
  if (!shared) shared = new OpeningBook();
  return shared;
}
