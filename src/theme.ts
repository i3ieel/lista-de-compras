// Temas da Lista de Compras nativa: paletas clara/escura por festividade,
// escolha salva no aparelho e tema automático que nunca fica "sem tema"
// quando há uma festividade próxima (regra do Gabriel).
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeId =
  | 'padrao'
  | 'natal'
  | 'ano-novo'
  | 'carnaval'
  | 'pascoa'
  | 'festa-junina'
  | 'halloween';

export type ThemeChoice = 'automatico' | ThemeId;

export interface Palette {
  bg: string; // fundo da tela
  card: string; // superfície principal (cards)
  cardAlt: string; // superfície alternativa / destaque suave
  ink: string; // texto principal
  mut: string; // texto secundário
  accent: string; // cor de destaque / botões
  accentDark: string; // destaque forte (títulos, ícones)
  onAccent: string; // texto sobre o botão de destaque
  gold: string; // cor secundária festiva
  goldSoft: string; // fundo suave da cor secundária
  line: string; // bordas e divisores
  soft: string; // fundo suave do destaque
  danger: string; // excluir / erro
  veil: string; // véu sobre a paisagem (legibilidade)
}

export const THEME_LIST: {
  id: ThemeChoice;
  name: string;
  greeting: string;
  icon: string;
}[] = [
  { id: 'automatico', name: 'Padrão', greeting: '', icon: 'auto' },
  { id: 'padrao', name: 'Padrão fixo', greeting: 'Boas compras!', icon: 'basket' },
  { id: 'natal', name: 'Natal', greeting: 'Boas festas!', icon: 'tree' },
  { id: 'ano-novo', name: 'Ano Novo', greeting: 'Feliz Ano Novo!', icon: 'sparkles' },
  { id: 'carnaval', name: 'Carnaval', greeting: 'É Carnaval!', icon: 'confetti' },
  { id: 'pascoa', name: 'Páscoa', greeting: 'Feliz Páscoa!', icon: 'egg' },
  { id: 'festa-junina', name: 'Festa Junina', greeting: 'É Festa Junina!', icon: 'bonfire' },
  { id: 'halloween', name: 'Halloween', greeting: 'Buuu! É Halloween!', icon: 'moon' },
];

const PALETTES: Record<ThemeId, { light: Palette; dark: Palette }> = {
  padrao: {
    light: {
      bg: '#f4f7ee', card: '#ffffff', cardAlt: '#eef5e2', ink: '#1d2a1a',
      mut: '#5d6b58', accent: '#2e7d32', accentDark: '#1b5220',
      onAccent: '#ffffff', gold: '#b7791f', goldSoft: '#fbf0d3',
      line: '#d9e4cb', soft: '#e0f0da', danger: '#b3261e',
      veil: 'rgba(244,247,238,0.82)',
    },
    dark: {
      bg: '#10160f', card: '#1b241a', cardAlt: '#232f21', ink: '#eef4ea',
      mut: '#a9b8a4', accent: '#66bb6a', accentDark: '#a5d6a7',
      onAccent: '#0d2b10', gold: '#e3b64f', goldSoft: '#38300f',
      line: '#31402e', soft: '#1d3620', danger: '#f28b82',
      veil: 'rgba(16,22,15,0.84)',
    },
  },
  natal: {
    light: {
      bg: '#f3f6ef', card: '#ffffff', cardAlt: '#fdf6ec', ink: '#20301f',
      mut: '#5f6f5c', accent: '#14663c', accentDark: '#0a3d24',
      onAccent: '#ffffff', gold: '#c62828', goldSoft: '#fde8e8',
      line: '#d8e2d2', soft: '#d9efdd', danger: '#b3261e',
      veil: 'rgba(243,246,239,0.82)',
    },
    // Escuro natalino como o do site: verde bem escuro com marrom quente.
    dark: {
      bg: '#12211a', card: '#1d2f24', cardAlt: '#2b2118', ink: '#f4f1e6',
      mut: '#b3bfae', accent: '#43b581', accentDark: '#9fe3bb',
      onAccent: '#06231a', gold: '#ef6a5e', goldSoft: '#3d1d1a',
      line: '#33473a', soft: '#173d27', danger: '#f28b82',
      veil: 'rgba(18,33,26,0.85)',
    },
  },
  'ano-novo': {
    light: {
      bg: '#f7f5ee', card: '#ffffff', cardAlt: '#fbf6e3', ink: '#2b2617',
      mut: '#6e6650', accent: '#8a6d1d', accentDark: '#5c4a12',
      onAccent: '#ffffff', gold: '#c9930a', goldSoft: '#fcf0cd',
      line: '#e6dec6', soft: '#f3ead0', danger: '#b3261e',
      veil: 'rgba(247,245,238,0.82)',
    },
    dark: {
      bg: '#100f1c', card: '#1d1b30', cardAlt: '#262240', ink: '#f6f1de',
      mut: '#b0abc4', accent: '#e8b33c', accentDark: '#f5d78a',
      onAccent: '#2a2005', gold: '#f5c542', goldSoft: '#3a2f14',
      line: '#353154', soft: '#2c2850', danger: '#f28b82',
      veil: 'rgba(16,15,28,0.85)',
    },
  },
  carnaval: {
    light: {
      bg: '#fdf4f8', card: '#ffffff', cardAlt: '#fff8ef', ink: '#33182a',
      mut: '#77596b', accent: '#b0307a', accentDark: '#701c4e',
      onAccent: '#ffffff', gold: '#d97e06', goldSoft: '#fdeeda',
      line: '#f0d5e2', soft: '#fbe0ee', danger: '#b3261e',
      veil: 'rgba(253,244,248,0.82)',
    },
    dark: {
      bg: '#1c0f22', card: '#2a1834', cardAlt: '#352040', ink: '#faeef6',
      mut: '#c4a9bd', accent: '#ec6aa8', accentDark: '#f7b8d4',
      onAccent: '#2b0f1e', gold: '#ffb03a', goldSoft: '#3d2a10',
      line: '#46304e', soft: '#40203a', danger: '#f28b82',
      veil: 'rgba(28,15,34,0.85)',
    },
  },
  pascoa: {
    light: {
      bg: '#f6f8f1', card: '#ffffff', cardAlt: '#fdf6ec', ink: '#26331f',
      mut: '#64715c', accent: '#5b8c3e', accentDark: '#3a5c27',
      onAccent: '#ffffff', gold: '#c95f92', goldSoft: '#fdeef4',
      line: '#dde6cf', soft: '#e4f0d8', danger: '#b3261e',
      veil: 'rgba(246,248,241,0.82)',
    },
    dark: {
      bg: '#141b16', card: '#202b22', cardAlt: '#2a2433', ink: '#f0f4e9',
      mut: '#aebba9', accent: '#93c46d', accentDark: '#c4e3a8',
      onAccent: '#16260c', gold: '#f0a8c4', goldSoft: '#38222e',
      line: '#354537', soft: '#263d1c', danger: '#f28b82',
      veil: 'rgba(20,27,22,0.85)',
    },
  },
  'festa-junina': {
    light: {
      bg: '#fdf6e9', card: '#ffffff', cardAlt: '#fffaf0', ink: '#33220f',
      mut: '#7a6547', accent: '#c25e10', accentDark: '#7c3c08',
      onAccent: '#ffffff', gold: '#b7791f', goldSoft: '#fcf0cd',
      line: '#eeddc2', soft: '#fbe6d2', danger: '#b3261e',
      veil: 'rgba(253,246,233,0.82)',
    },
    dark: {
      bg: '#1d130b', card: '#2c1f13', cardAlt: '#382818', ink: '#faf0dd',
      mut: '#c2ab8d', accent: '#f09543', accentDark: '#fbc793',
      onAccent: '#2b1805', gold: '#f5c542', goldSoft: '#3d2f10',
      line: '#4a3823', soft: '#452c12', danger: '#f28b82',
      veil: 'rgba(29,19,11,0.85)',
    },
  },
  halloween: {
    light: {
      bg: '#f8f3ec', card: '#ffffff', cardAlt: '#fdf8ef', ink: '#2e2138',
      mut: '#6f5f7d', accent: '#c25e10', accentDark: '#4a2c5a',
      onAccent: '#ffffff', gold: '#7a4a9e', goldSoft: '#efe6f7',
      line: '#e6d9c8', soft: '#fbe6d2', danger: '#b3261e',
      veil: 'rgba(248,243,236,0.82)',
    },
    dark: {
      bg: '#150f1c', card: '#231832', cardAlt: '#2c1e3e', ink: '#f4ecfa',
      mut: '#b3a3c4', accent: '#f09543', accentDark: '#cba6ec',
      onAccent: '#2b1805', gold: '#b07fe0', goldSoft: '#2e1f45',
      line: '#3d2c52', soft: '#452c12', danger: '#f28b82',
      veil: 'rgba(21,15,28,0.85)',
    },
  },
};

export function paletteFor(theme: ThemeId, dark: boolean): Palette {
  const def = PALETTES[theme] ?? PALETTES.padrao;
  return dark ? def.dark : def.light;
}

export function greetingFor(theme: ThemeId): string {
  return THEME_LIST.find((t) => t.id === theme)?.greeting ?? 'Boas compras!';
}

/** Domingo de Páscoa do ano (Computus gregoriano). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = março, 4 = abril
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

const DAY_MS = 86400000;
const startOfDay = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const addDays = (d: Date, days: number): Date =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

interface FestivityWindow {
  theme: ThemeId;
  start: Date; // primeiro dia da janela (inclusive)
  end: Date; // último dia da janela (inclusive)
}

/** Janelas de todas as festividades de um ano (Ano Novo vira o ano). */
function windowsForYear(year: number): FestivityWindow[] {
  const easter = easterSunday(year);
  const carnivalTuesday = addDays(easter, -47);
  return [
    { theme: 'ano-novo', start: new Date(year, 11, 26), end: new Date(year + 1, 0, 6) },
    { theme: 'carnaval', start: addDays(carnivalTuesday, -14), end: addDays(carnivalTuesday, 2) },
    { theme: 'pascoa', start: addDays(easter, -21), end: addDays(easter, 2) },
    { theme: 'festa-junina', start: new Date(year, 5, 1), end: new Date(year, 6, 15) },
    { theme: 'halloween', start: new Date(year, 9, 24), end: new Date(year, 9, 31) },
    { theme: 'natal', start: new Date(year, 11, 1), end: new Date(year, 11, 25) },
  ];
}

/**
 * Tema da festividade mais próxima (regra do Gabriel): dentro da janela de
 * uma festividade, é ela; fora, se faltarem até 45 dias para a próxima
 * janela começar, já entra no clima dela; senão, 'padrao'.
 * Ex.: 11/dez = natal, 27/dez = ano-novo, janeiro = carnaval,
 * 20/ago = padrao, 10/set = halloween (44 dias para 24/out).
 */
export function nearestFestivityTheme(date: Date = new Date()): ThemeId {
  const today = startOfDay(date);
  const year = date.getFullYear();
  // Ano anterior e seguinte entram porque o Ano Novo atravessa a virada e a
  // "próxima festividade" de dezembro pode ser o Carnaval do ano seguinte.
  const windows = [
    ...windowsForYear(year - 1),
    ...windowsForYear(year),
    ...windowsForYear(year + 1),
  ].sort((a, b) => startOfDay(a.start) - startOfDay(b.start));

  for (const w of windows) {
    if (today >= startOfDay(w.start) && today <= startOfDay(w.end)) {
      return w.theme;
    }
  }
  const next = windows.find((w) => startOfDay(w.start) > today);
  if (next) {
    const daysUntil = Math.round((startOfDay(next.start) - today) / DAY_MS);
    if (daysUntil <= 45) return next.theme;
  }
  return 'padrao';
}

export function resolveTheme(choice: ThemeChoice, date: Date = new Date()): ThemeId {
  return choice === 'automatico' ? nearestFestivityTheme(date) : choice;
}

const THEME_CHOICE_KEY = 'lista-compras:theme-choice:v1';
const VALID_CHOICES: ThemeChoice[] = [
  'automatico', 'padrao', 'natal', 'ano-novo', 'carnaval', 'pascoa',
  'festa-junina', 'halloween',
];

export async function loadThemeChoice(): Promise<ThemeChoice> {
  try {
    const raw = await AsyncStorage.getItem(THEME_CHOICE_KEY);
    return VALID_CHOICES.includes(raw as ThemeChoice)
      ? (raw as ThemeChoice)
      : 'automatico';
  } catch {
    return 'automatico';
  }
}

export async function saveThemeChoice(choice: ThemeChoice): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_CHOICE_KEY, choice);
  } catch {
    // Sem persistência o app continua com a escolha em memória.
  }
}
