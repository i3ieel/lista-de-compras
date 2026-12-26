// Personalizações da Lista de Compras: tudo que o usuário pode ajustar
// em Configurações > Personalização, salvo no aparelho. Os padrões são
// os gostos do Gabriel (tema pela festividade, paisagem animada,
// animações leves, captura automática de etiqueta ligada).
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Palette } from './theme';
import type { SortMode } from './lib';

export type Appearance = 'sistema' | 'claro' | 'escuro';
export type AccentChoice = 'tema' | 'verde' | 'azul' | 'roxo' | 'laranja' | 'rosa';
export type Intensity = 'suave' | 'normal' | 'viva';
export type UiAnimations = 'completas' | 'reduzidas' | 'sem';
export type CaptureSensitivity = 'cuidadosa' | 'normal' | 'rapida';
export type Density = 'compacta' | 'normal' | 'confortavel';
export type FontSize = 'pequena' | 'normal' | 'grande';

export interface Prefs {
  appearance: Appearance;
  accent: AccentChoice;
  scenery: boolean; // paisagem de fundo
  sceneryAnimation: boolean; // animação da paisagem
  sceneryIntensity: Intensity;
  uiAnimations: UiAnimations;
  greetingAnimation: boolean;
  density: Density;
  fontSize: FontSize;
  autoCapture: boolean; // captura automática de etiqueta
  captureSensitivity: CaptureSensitivity;
  vibration: boolean;
  suggestions: boolean; // sugestões de itens já comprados
  defaultSort: SortMode;
  confirmFinish: boolean; // confirmar ao finalizar compra
  groupCategories: boolean; // agrupar por corredores do mercado
  markSound: boolean; // som ao marcar item
  backgroundPhotoUri: string | null; // foto da galeria como fundo
}

export const DEFAULT_PREFS: Prefs = {
  appearance: 'sistema',
  accent: 'tema',
  scenery: true,
  sceneryAnimation: true,
  sceneryIntensity: 'normal',
  uiAnimations: 'completas',
  greetingAnimation: true,
  density: 'normal',
  fontSize: 'normal',
  autoCapture: true,
  captureSensitivity: 'normal',
  vibration: true,
  suggestions: true,
  defaultSort: 'added',
  confirmFinish: true,
  groupCategories: true,
  markSound: true,
  backgroundPhotoUri: null,
};

const PREFS_KEY = 'lista-compras:prefs:v1';

const oneOf = <T extends string>(v: unknown, valid: readonly T[], fallback: T): T =>
  valid.includes(v as T) ? (v as T) : fallback;
const bool = (v: unknown, fallback: boolean): boolean =>
  typeof v === 'boolean' ? v : fallback;

/** Normaliza qualquer coisa salva (versões antigas não quebram). */
export function normalizePrefs(raw: any): Prefs {
  const d = DEFAULT_PREFS;
  if (!raw || typeof raw !== 'object') return { ...d };
  return {
    appearance: oneOf(raw.appearance, ['sistema', 'claro', 'escuro'] as const, d.appearance),
    accent: oneOf(raw.accent, ['tema', 'verde', 'azul', 'roxo', 'laranja', 'rosa'] as const, d.accent),
    scenery: bool(raw.scenery, d.scenery),
    sceneryAnimation: bool(raw.sceneryAnimation, d.sceneryAnimation),
    sceneryIntensity: oneOf(raw.sceneryIntensity, ['suave', 'normal', 'viva'] as const, d.sceneryIntensity),
    uiAnimations: oneOf(raw.uiAnimations, ['completas', 'reduzidas', 'sem'] as const, d.uiAnimations),
    greetingAnimation: bool(raw.greetingAnimation, d.greetingAnimation),
    density: oneOf(raw.density, ['compacta', 'normal', 'confortavel'] as const, d.density),
    fontSize: oneOf(raw.fontSize, ['pequena', 'normal', 'grande'] as const, d.fontSize),
    autoCapture: bool(raw.autoCapture, d.autoCapture),
    captureSensitivity: oneOf(raw.captureSensitivity, ['cuidadosa', 'normal', 'rapida'] as const, d.captureSensitivity),
    vibration: bool(raw.vibration, d.vibration),
    suggestions: bool(raw.suggestions, d.suggestions),
    defaultSort: oneOf(raw.defaultSort,
      ['added', 'alpha', 'price-asc', 'price-desc', 'qty-desc'] as const, d.defaultSort),
    confirmFinish: bool(raw.confirmFinish, d.confirmFinish),
    groupCategories: bool(raw.groupCategories, d.groupCategories),
    markSound: bool(raw.markSound, d.markSound),
    backgroundPhotoUri: typeof raw.backgroundPhotoUri === 'string'
      && raw.backgroundPhotoUri ? raw.backgroundPhotoUri : null,
  };
}

export async function loadPrefs(): Promise<Prefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    return raw ? normalizePrefs(JSON.parse(raw)) : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function savePrefs(prefs: Prefs): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Sem persistência o app continua com as escolhas em memória.
  }
}

// Cor de destaque escolhida por cima da paleta do tema. 'tema' mantém
// a cor da festividade; as outras trocam accent/accentDark/soft.
const ACCENTS: Record<Exclude<AccentChoice, 'tema'>, {
  light: Pick<Palette, 'accent' | 'accentDark' | 'onAccent' | 'soft'>;
  dark: Pick<Palette, 'accent' | 'accentDark' | 'onAccent' | 'soft'>;
}> = {
  verde: {
    light: { accent: '#2e7d32', accentDark: '#1b5220', onAccent: '#ffffff', soft: '#e0f0da' },
    dark: { accent: '#66bb6a', accentDark: '#a5d6a7', onAccent: '#0d2b10', soft: '#1d3620' },
  },
  azul: {
    light: { accent: '#1565c0', accentDark: '#0d47a1', onAccent: '#ffffff', soft: '#dbeafe' },
    dark: { accent: '#64b5f6', accentDark: '#bbdefb', onAccent: '#082f57', soft: '#173a5e' },
  },
  roxo: {
    light: { accent: '#6a3fb5', accentDark: '#47267d', onAccent: '#ffffff', soft: '#eadffa' },
    dark: { accent: '#b39ddb', accentDark: '#dccdf5', onAccent: '#2a1650', soft: '#35245c' },
  },
  laranja: {
    light: { accent: '#c25e10', accentDark: '#7c3c08', onAccent: '#ffffff', soft: '#fbe6d2' },
    dark: { accent: '#f09543', accentDark: '#fbc793', onAccent: '#2b1805', soft: '#452c12' },
  },
  rosa: {
    light: { accent: '#b0307a', accentDark: '#701c4e', onAccent: '#ffffff', soft: '#fbe0ee' },
    dark: { accent: '#ec6aa8', accentDark: '#f7b8d4', onAccent: '#2b0f1e', soft: '#40203a' },
  },
};

export function applyAccent(palette: Palette, accent: AccentChoice, dark: boolean): Palette {
  if (accent === 'tema') return palette;
  const a = ACCENTS[accent][dark ? 'dark' : 'light'];
  return { ...palette, ...a };
}

/** Escala de fonte aplicada aos textos principais. */
export const fontScale = (size: FontSize): number =>
  size === 'pequena' ? 0.92 : size === 'grande' ? 1.12 : 1;

/** Espaçamento das páginas conforme a densidade escolhida. */
export const densityGap = (density: Density): number =>
  density === 'compacta' ? 10 : density === 'confortavel' ? 18 : 14;
