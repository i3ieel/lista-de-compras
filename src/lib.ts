// Lista de Compras (beta) — tipos e regras puras: itens com
// preço/quantidade/unidade automática, totais, ordenação, finalizar
// compra, sugestões do histórico e leitura de etiqueta.
export interface Item {
  id: string;
  name: string;
  price: number; // reais
  qty: number;
  size: string; // ex.: "5", "500", "1"
  unit: string; // ex.: "kg", "g", "L", "ml", "un"
  bought: boolean;
  createdAt: number;
}
export interface ShopList {
  id: string;
  name: string;
  items: Item[];
  createdAt: number;
  finishedAt: number | null; // null = aberta
  color?: string; // cor própria da lista (id em LIST_COLORS)
  icon?: string; // ícone próprio da lista (nome em src/icons.tsx)
  cardStyle?: string; // efeito do cartão na tela inicial (LIST_CARD_STYLES)
}

/** Cores/ícones que cada lista pode ter (Casa, Churrasco, Trabalho…). */
export const LIST_COLORS: { id: string; label: string; hex: string }[] = [
  { id: 'verde', label: 'Verde', hex: '#2e7d32' },
  { id: 'azul', label: 'Azul', hex: '#1565c0' },
  { id: 'roxo', label: 'Roxo', hex: '#6a3fb5' },
  { id: 'laranja', label: 'Laranja', hex: '#c25e10' },
  { id: 'rosa', label: 'Rosa', hex: '#b0307a' },
  { id: 'vermelho', label: 'Vermelho', hex: '#b3261e' },
  { id: 'marrom', label: 'Marrom', hex: '#6d4c2f' },
  { id: 'cinza', label: 'Cinza', hex: '#5f6f5c' },
  { id: 'turquesa', label: 'Turquesa', hex: '#00838f' },
  { id: 'amarelo', label: 'Amarelo', hex: '#b58900' },
  { id: 'preto', label: 'Preto', hex: '#263238' },
  { id: 'vinho', label: 'Vinho', hex: '#7b1e3b' },
];
export const LIST_ICONS: { id: string; label: string }[] = [
  { id: 'basket', label: 'Cesta' },
  { id: 'cart', label: 'Carrinho' },
  { id: 'tree', label: 'Casa' },
  { id: 'bonfire', label: 'Churrasco' },
  { id: 'wallet', label: 'Trabalho' },
  { id: 'tag', label: 'Ofertas' },
  { id: 'sun', label: 'Dia a dia' },
  { id: 'sparkles', label: 'Festa' },
  { id: 'home', label: 'Casa' },
  { id: 'heart', label: 'Favoritos' },
  { id: 'star', label: 'Especial' },
  { id: 'coffee', label: 'Café da manhã' },
  { id: 'gift', label: 'Presentes' },
  { id: 'briefcase', label: 'Trabalho' },
];
/** Efeitos decorativos do cartão da lista na tela inicial.
 *  'brilho' e 'confete' têm animação discreta; os demais são padrão
 *  parado. Todos respeitam movimento reduzido/animações desligadas. */
export const LIST_CARD_STYLES: { id: string; label: string }[] = [
  { id: 'nenhum', label: 'Simples' },
  { id: 'brilho', label: 'Brilho suave' },
  { id: 'ondas', label: 'Ondas' },
  { id: 'pontos', label: 'Pontinhos' },
  { id: 'listras', label: 'Listras' },
  { id: 'confete', label: 'Confete' },
];
export const listCardStyleId = (l: ShopList): string =>
  LIST_CARD_STYLES.some((s) => s.id === l.cardStyle) ? String(l.cardStyle) : 'nenhum';
export const listColorHex = (l: ShopList): string =>
  LIST_COLORS.find((c) => c.id === l.color)?.hex ?? LIST_COLORS[0].hex;
export const listIconId = (l: ShopList): string =>
  LIST_ICONS.some((i) => i.id === l.icon) ? String(l.icon) : 'basket';
export interface AppData {
  lists: ShopList[];
}
export const emptyData = (): AppData => ({ lists: [] });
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
      arr.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')); break;
    case 'price-asc':
      arr.sort((a, b) => a.price - b.price); break;
    case 'price-desc':
      arr.sort((a, b) => b.price - a.price); break;
    case 'qty-desc':
      arr.sort((a, b) => b.qty - a.qty); break;
    default:
      arr.sort((a, b) => a.createdAt - b.createdAt);
  }
  // Comprado vai para o fim, mantendo a ordenação escolhida.
  return [...arr.filter((i) => !i.bought), ...arr.filter((i) => i.bought)];
}

export interface ItemSuggestion {
  name: string; price: number; size: string; unit: string; uses: number;
}
const normName = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Itens já usados nas listas (abertas e finalizadas), para sugerir
 *  enquanto digita: nome, último preço e unidade conhecidos. */
export function itemSuggestions(data: AppData, query: string): ItemSuggestion[] {
  const q = normName(query);
  if (q.length < 2) return [];
  const byName = new Map<string, ItemSuggestion & { at: number }>();
  for (const list of data.lists) {
    for (const i of list.items) {
      const key = normName(i.name);
      if (!key.includes(q) || key === q) continue;
      const cur = byName.get(key);
      if (!cur) {
        byName.set(key, { name: i.name, price: i.price, size: i.size, unit: i.unit, uses: 1, at: i.createdAt });
      } else {
        cur.uses += 1;
        if (i.createdAt >= cur.at) { cur.price = i.price; cur.size = i.size; cur.unit = i.unit; cur.at = i.createdAt; }
      }
    }
  }
  return [...byName.values()]
    .sort((a, b) => b.uses - a.uses || b.at - a.at)
    .slice(0, 5)
    .map(({ at, ...s }) => s);
}

/** Normaliza dados vindos da nuvem/local (versões antigas não quebram). */
export function normalizeData(raw: any): AppData {
  const lists: ShopList[] = Array.isArray(raw?.lists)
    ? raw.lists.filter((l: any) => l && typeof l.name === 'string').map((l: any) => ({
        id: String(l.id ?? uid()),
        name: l.name,
        createdAt: Number(l.createdAt) || Date.now(),
        finishedAt: l.finishedAt ? Number(l.finishedAt) : null,
        color: LIST_COLORS.some((c) => c.id === l.color) ? l.color : undefined,
        icon: LIST_ICONS.some((i) => i.id === l.icon) ? l.icon : undefined,
        cardStyle: LIST_CARD_STYLES.some((s) => s.id === l.cardStyle) ? l.cardStyle : undefined,
        items: Array.isArray(l.items)
          ? l.items.filter((i: any) => i && typeof i.name === 'string').map((i: any) => ({
              id: String(i.id ?? uid()),
              name: i.name,
              price: Number(i.price) || 0,
              qty: Number(i.qty) || 1,
              size: String(i.size ?? ''),
              unit: String(i.unit ?? 'un'),
              bought: !!i.bought,
              createdAt: Number(i.createdAt) || Date.now(),
            }))
          : [],
      }))
    : [];
  // Dados antigos podem trazer campos removidos (ex.: código de
  // barras); eles são simplesmente ignorados, sem quebrar as listas.
  return { lists };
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
  const withSymbol = [...raw.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/gi)]
    .map((m) => parseMoney(m[1])).filter((v): v is number => v != null);
  const plain = [...raw.matchAll(/\b(\d{1,3}(?:\.\d{3})*,\d{2})\b/g)]
    .map((m) => parseMoney(m[1])).filter((v): v is number => v != null && v > 0);
  const prices = withSymbol.length ? withSymbol : plain;
  const price = prices.length ? Math.max(...prices) : null;
  const lines = raw.split(/\r?\n/).map((l) => l.trim())
    .filter((l) => l.length >= 3 && !/R\$/i.test(l)
      && !/^(pre[çc]o|oferta|promo[çc][ãa]o|unidade|kg|g|l|ml)$/i.test(l));
  const name = lines.sort((a, b) => b.length - a.length)[0] ?? '';
  const det = detectUnit(name);
  return { name, price, size: det.size, unit: det.unit };
}

// ---------- categorias automáticas (ordem dos corredores) ----------
export interface Category { id: string; label: string; icon: string; words: string[] }
export const CATEGORIES: Category[] = [
  { id: 'hortifruti', label: 'Hortifruti', icon: 'tree', words: ['banana','maca','laranja','limao','tomate','cebola','alho','batata','cenoura','alface','couve','mamao','abacaxi','melancia','uva','morango','pera','manga','abobora','pepino','pimentao','cheiro verde','salsa','fruta','verdura','legume'] },
  { id: 'padaria', label: 'Padaria', icon: 'sun', words: ['pao','bolo','broa','croissant','torrada','biscoito','bolacha','rosca'] },
  { id: 'carnes', label: 'Carnes e frios', icon: 'bonfire', words: ['carne','frango','peixe','linguica','salsicha','presunto','mortadela','bacon','costela','picanha','alcatra','patinho','moida','pernil','camarao','salame','hamburguer'] },
  { id: 'laticinios', label: 'Laticínios e ovos', icon: 'egg', words: ['leite','queijo','iogurte','manteiga','margarina','requeijao','ovo','creme de leite','leite condensado','nata','coalhada'] },
  { id: 'mercearia', label: 'Mercearia', icon: 'basket', words: ['arroz','feijao','macarrao','farinha','acucar','sal','oleo','azeite','cafe','molho','extrato','milho','ervilha','atum','sardinha','aveia','granola','mel','vinagre','tempero','fermento','chocolate','pipoca','fuba','lentilha','grao'] },
  { id: 'bebidas', label: 'Bebidas', icon: 'cart', words: ['refrigerante','suco','agua','cerveja','vinho','energetico','cha','guarana','coca','soda','isotonico'] },
  { id: 'congelados', label: 'Congelados', icon: 'moon', words: ['sorvete','pizza congelada','lasanha congelada','nuggets','batata frita congelada','acai','polpa'] },
  { id: 'limpeza', label: 'Limpeza', icon: 'sparkles', words: ['detergente','sabao','amaciante','desinfetante','agua sanitaria','esponja','papel higienico','papel toalha','saco de lixo','alcool','limpador','vassoura','rodo','pano'] },
  { id: 'higiene', label: 'Higiene e beleza', icon: 'eye', words: ['shampoo','condicionador','sabonete','creme dental','pasta de dente','escova de dente','desodorante','fio dental','absorvente','fralda','barbear','protetor solar','hidratante'] },
  { id: 'pet', label: 'Pet', icon: 'checkCircle', words: ['racao','areia de gato','petisco','coleira'] },
  { id: 'outros', label: 'Outros', icon: 'tag', words: [] },
];
export function categoryFor(name: string): Category {
  const n = ` ${normName(name)} `;
  for (const c of CATEGORIES) {
    if (c.words.some((w) => n.includes(w))) return c;
  }
  return CATEGORIES[CATEGORIES.length - 1];
}
export interface ItemGroup { category: Category; items: Item[] }
/** Agrupa na ordem dos corredores, mantendo a ordenação escolhida
 *  dentro de cada categoria; comprados vão para o grupo final. */
export function groupItems(items: Item[], mode: SortMode): ItemGroup[] {
  const sorted = sortItems(items, mode);
  const open = sorted.filter((i) => !i.bought);
  const bought = sorted.filter((i) => i.bought);
  const groups: ItemGroup[] = [];
  for (const c of CATEGORIES) {
    const inCat = open.filter((i) => categoryFor(i.name).id === c.id);
    if (inCat.length) groups.push({ category: c, items: inCat });
  }
  if (bought.length) {
    groups.push({
      category: { id: 'carrinho', label: 'No carrinho', icon: 'cart', words: [] },
      items: bought,
    });
  }
  return groups;
}
