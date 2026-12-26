// Lista de Compras (beta) — tipos e regras puras, reaproveitadas da base
// do site: itens com preço/quantidade/unidade automática, totais,
// ordenação, finalizar compra e aprendizado de código de barras.
export interface Item {
  id: string;
  name: string;
  price: number; // reais
  qty: number;
  size: string; // ex.: "5", "500", "1"
  unit: string; // ex.: "kg", "g", "L", "ml", "un"
  bought: boolean;
  barcode?: string;
  createdAt: number;
}
export interface ShopList {
  id: string;
  name: string;
  items: Item[];
  createdAt: number;
  finishedAt: number | null; // null = aberta
}
export interface LearnedProduct {
  barcode: string;
  name: string;
  size: string;
  unit: string;
  lastPrice: number | null;
  updatedAt: number;
}
export interface AppData {
  lists: ShopList[];
  learned: Record<string, LearnedProduct>;
}
export const emptyData = (): AppData => ({ lists: [], learned: {} });
export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

export const fmtBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtDate = (ts: number) =>
  new Date(ts).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric',
  }).replace('.', '');
export const fmtDateTime = (ts: number) =>
  `${fmtDate(ts)} · ${new Date(ts).toLocaleTimeString('pt-BR', {
    hour: '2-digit', minute: '2-digit',
  })}`;

/** "12,90" | "R$ 1.234,56" | "12.90" -> número; null se não der. */
export function parseMoney(text: string): number | null {
  const t = String(text ?? '').replace(/[^\d.,]/g, '').trim();
  if (!t) return null;
  let norm = t;
  if (t.includes(',')) norm = t.replace(/\./g, '').replace(',', '.');
  const v = Number(norm);
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
}

/** Detecta tamanho/unidade no nome: "Arroz 5 kg", "Leite 1L", "Queijo 500g". */
export function detectUnit(name: string): { size: string; unit: string } {
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|mg|l|ml|un|unidades?|pacotes?|caixas?)\b/i
    .exec(name ?? '');
  if (!m) return { size: '', unit: 'un' };
  let unit = m[2].toLowerCase();
  if (unit === 'l') unit = 'L';
  if (unit.startsWith('unidade')) unit = 'un';
  if (unit.startsWith('pacote')) unit = 'pacote';
  if (unit.startsWith('caixa')) unit = 'caixa';
  return { size: m[1].replace('.', ','), unit };
}

export const itemTotal = (i: Item) => i.price * i.qty;
export const listTotal = (l: ShopList) =>
  l.items.reduce((s, i) => s + itemTotal(i), 0);
export const boughtTotal = (l: ShopList) =>
  l.items.filter((i) => i.bought).reduce((s, i) => s + itemTotal(i), 0);

export type SortMode = 'added' | 'alpha' | 'price-asc' | 'price-desc' | 'qty-desc';
export const SORT_LABELS: Record<SortMode, string> = {
  added: 'Ordem de adição',
  alpha: 'Alfabética',
  'price-asc': 'Menor preço',
  'price-desc': 'Maior preço',
  'qty-desc': 'Maior quantidade',
};
export function sortItems(items: Item[], mode: SortMode): Item[] {
  const arr = [...items];
  switch (mode) {
    case 'alpha':
      return arr.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    case 'price-asc':
      return arr.sort((a, b) => a.price - b.price);
    case 'price-desc':
      return arr.sort((a, b) => b.price - a.price);
    case 'qty-desc':
      return arr.sort((a, b) => b.qty - a.qty);
    default:
      return arr.sort((a, b) => a.createdAt - b.createdAt);
  }
}

/** Normaliza dados vindos da nuvem/local (versões antigas não quebram). */
export function normalizeData(raw: any): AppData {
  const lists: ShopList[] = Array.isArray(raw?.lists)
    ? raw.lists.filter((l: any) => l && typeof l.name === 'string').map((l: any) => ({
        id: String(l.id ?? uid()),
        name: l.name,
        createdAt: Number(l.createdAt) || Date.now(),
        finishedAt: l.finishedAt ? Number(l.finishedAt) : null,
        items: Array.isArray(l.items)
          ? l.items.filter((i: any) => i && typeof i.name === 'string').map((i: any) => ({
              id: String(i.id ?? uid()),
              name: i.name,
              price: Number(i.price) || 0,
              qty: Number(i.qty) || 1,
              size: String(i.size ?? ''),
              unit: String(i.unit ?? 'un'),
              bought: !!i.bought,
              barcode: i.barcode ? String(i.barcode) : undefined,
              createdAt: Number(i.createdAt) || Date.now(),
            }))
          : [],
      }))
    : [];
  const learned: Record<string, LearnedProduct> = {};
  if (raw?.learned && typeof raw.learned === 'object') {
    for (const [k, v] of Object.entries<any>(raw.learned)) {
      if (v && typeof v.name === 'string') {
        learned[k] = {
          barcode: k, name: v.name, size: String(v.size ?? ''),
          unit: String(v.unit ?? 'un'),
          lastPrice: v.lastPrice == null ? null : Number(v.lastPrice),
          updatedAt: Number(v.updatedAt) || 0,
        };
      }
    }
  }
  return { lists, learned };
}

// ---------- Código de barras: Open Food Facts (+ irmãos) ----------
export interface BarcodeHit {
  name: string; size: string; unit: string; source: 'aprendido' | 'banco';
}
const OFF_HOSTS = [
  'https://world.openfoodfacts.org',
  'https://world.openproductsfacts.org',
  'https://world.openbeautyfacts.org',
];
export async function lookupBarcodeOnline(code: string): Promise<BarcodeHit | null> {
  for (const host of OFF_HOSTS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch(
        `${host}/api/v2/product/${encodeURIComponent(code)}.json` +
          '?fields=product_name,product_name_pt,brands,quantity,product_quantity,product_quantity_unit',
        { headers: { 'user-agent': 'ListaDeComprasBeta/0.1 (Gabriel)' }, signal: ctrl.signal },
      ).finally(() => clearTimeout(timer));
      if (!res.ok) continue;
      const j: any = await res.json().catch(() => null);
      const p = j?.product;
      if (!p) continue;
      const base = String(p.product_name_pt || p.product_name || '').trim();
      if (!base) continue;
      const brand = String(p.brands || '').split(',')[0].trim();
      const qtyText = String(p.quantity || '').trim();
      let name = brand && !base.toLowerCase().includes(brand.toLowerCase())
        ? `${base} ${brand}` : base;
      if (qtyText && !name.toLowerCase().includes(qtyText.toLowerCase())) {
        name = `${name} ${qtyText}`;
      }
      const det = detectUnit(name);
      return { name, size: det.size, unit: det.unit, source: 'banco' };
    } catch { /* tenta o próximo banco */ }
  }
  return null;
}

// ---------- Etiqueta: texto lido -> nome/preço/unidade ----------
export interface LabelHit { name: string; price: number | null; size: string; unit: string }
/**
 * Interpreta o texto cru de uma etiqueta de prateleira. O preço é o
 * maior valor no padrão R$ (preço cheio costuma ser o maior da etiqueta
 * quando há preço por kg junto); o nome é a linha de texto mais longa
 * sem preço. Sem inventar: se não achar, devolve null/vazio para o
 * preenchimento manual.
 */
export function parseLabelText(text: string): LabelHit {
  const raw = String(text ?? '');
  const prices = [...raw.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/gi)]
    .map((m) => parseMoney(m[1])).filter((v): v is number => v != null);
  const price = prices.length ? Math.max(...prices) : null;
  const lines = raw.split(/\r?\n/).map((l) => l.trim())
    .filter((l) => l.length >= 3 && !/R\$/i.test(l)
      && !/^(pre[çc]o|oferta|promo[çc][ãa]o|unidade|kg|g|l|ml)$/i.test(l));
  const name = lines.sort((a, b) => b.length - a.length)[0] ?? '';
  const det = detectUnit(name);
  return { name, price, size: det.size, unit: det.unit };
}
