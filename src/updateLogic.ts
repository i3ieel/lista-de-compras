// Lógica pura da decisão do card de atualização (testável sem aparelho).
// Regra do Gabriel: card 100% garantido — aparece ao abrir/voltar se
// houver versão maior, só some ao atualizar ou ao fechar de propósito
// naquela versão; versão ainda maior reaparece; falha de rede tenta
// de novo com espera crescente, nunca desiste calado na primeira.

export interface ParsedVersion { parts: [number, number, number]; beta: number | null }

export const parseVersion = (v: string): ParsedVersion | null => {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/i.exec(String(v ?? '').trim());
  if (!m) return null;
  return {
    parts: [Number(m[1]), Number(m[2]), Number(m[3])],
    beta: m[4] === undefined ? null : Number(m[4]),
  };
};

export const compareVersions = (a: string, b: string): number | null => {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) {
    if (x.parts[i] !== y.parts[i]) return x.parts[i] - y.parts[i];
  }
  if (x.beta === null && y.beta === null) return 0;
  if (x.beta === null) return 1;
  if (y.beta === null) return -1;
  return x.beta - y.beta;
};

export const isNewerVersion = (candidate: string, current: string): boolean =>
  (compareVersions(candidate, current) ?? 0) > 0;

/** Maior versão entre candidatas válidas, ou null. */
export const pickNewestVersion = (versions: (string | null | undefined)[]): string | null => {
  let best: string | null = null;
  for (const v of versions) {
    if (!v || !parseVersion(v)) continue;
    if (!best || isNewerVersion(v, best)) best = v;
  }
  return best;
};

/**
 * Decide se o card aparece.
 * - found: maior versão encontrada nas fontes (ou null)
 * - dismissed: versão fechada de propósito com "Depois" (ou null)
 * - fromNotification: toque na notificação sempre mostra (a pessoa
 *   pediu), mesmo se tinha dispensado aquela versão.
 */
export const shouldShowUpdateCard = (args: {
  foundVersion: string | null;
  currentVersion: string;
  dismissedVersion: string | null;
  fromNotification?: boolean;
}): boolean => {
  const { foundVersion, currentVersion, dismissedVersion, fromNotification } = args;
  if (!foundVersion || !isNewerVersion(foundVersion, currentVersion)) return false;
  if (fromNotification) return true;
  if (dismissedVersion && !isNewerVersion(foundVersion, dismissedVersion)) return false;
  return true;
};

/** Esperas entre tentativas quando a conferência falha (ms). */
export const UPDATE_RETRY_DELAYS_MS = [3000, 8000, 20000, 45000, 90000];

/**
 * Precisa tentar de novo? Sim se alguma fonte falhou e ainda não
 * achamos versão nova confirmada pelas duas fontes. Se achou versão
 * nova, mostra já (não espera a outra fonte). Se as duas fontes
 * responderam "nada novo", encerra.
 */
export const shouldRetryCheck = (args: {
  foundVersion: string | null;
  sourcesOk: number;
  sourcesTotal: number;
  attempt: number;
}): boolean => {
  if (args.foundVersion) return false;
  if (args.sourcesOk >= args.sourcesTotal) return false;
  return args.attempt < UPDATE_RETRY_DELAYS_MS.length;
};
