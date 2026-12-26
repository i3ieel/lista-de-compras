// Atualização dentro do aplicativo — Lista de Compras (beta).
//
// O app consulta as releases do GitHub (i3ieel/lista-de-compras) ao
// abrir e em segundo plano a cada 15 minutos. Como este app está em
// beta, as versões têm sufixo -beta.N (ex.: 0.1.0-beta.1) e as
// releases podem vir marcadas como prerelease no GitHub: prerelease
// COM -beta é aceita (é o canal beta até sair a estável); draft é
// sempre rejeitada. Por isso a consulta usa a lista de releases
// (/releases?per_page=5) e não /releases/latest, que nunca devolve
// prerelease — escolhemos a maior versão válida com APK.
//
// Ao abrir, aparece DIRETO o card de aviso da nova versão; Visualizar
// abre as informações; Atualizar agora baixa o APK dentro do app com
// progresso real; Instalar abre o instalador do Android e, ao voltar,
// o app relança já atualizado. Só os botões dos cards respondem:
// tocar fora ou o botão voltar não fecha nada durante
// download/instalação. "Depois" existe só no card de informações e
// dispensa aquela versão (uma ainda mais nova volta a avisar).
//
// Push instantâneo: o aparelho se registra no servidor da loja como
// app 'lista-de-compras' (tokens separados por aplicativo) e recebe
// aviso ao publicar beta nova, uma vez por versão maior que a última
// notificada. Checagem ao abrir + segundo plano a cada 15 min ficam
// como reserva, sem duplicar notificação já apresentada.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, AppState, BackHandler, Easing, Linking, Modal, Platform,
  Pressable, ScrollView, Text, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import appConfig from '../app.json';
import {
  UPDATE_RETRY_DELAYS_MS, isNewerVersion, parseVersion,
  shouldRetryCheck, shouldShowUpdateCard,
} from './updateLogic';

// Cores locais do módulo (sem importar Palette de outro módulo).
const GREEN = '#1e7d46';
const GOLD = '#f2b705';
const DIM = 'rgba(3, 18, 12, 0.55)';

const GITHUB_RELEASES_URL =
  'https://api.github.com/repos/i3ieel/lista-de-compras/releases?per_page=5';
const NOTIFIED_KEY = 'lista-compras:update-notified-version';
const PERMISSION_ASKED_KEY = 'lista-compras:update-notification-permission-asked';
const BACKGROUND_INTERVAL_KEY = 'lista-compras:update-background-interval-minutes';
const BACKGROUND_INTERVAL_MINUTES = 15;
const UPDATE_TASK = 'lista-compras-verificar-atualizacao';
const DISMISSED_KEY = 'lista-compras:update-dismissed-version';
const PUSH_REGISTERED_KEY = 'lista-compras:push-registered';
const PUSH_SERVER_URL = 'https://j3store.bieelsilva2020.workers.dev';
const PUSH_APP_ID = 'lista-de-compras';
const CURRENT_VERSION: string = String((appConfig.expo as any)?.version ?? '0.0.0');
const PACKAGE_NAME: string =
  String((appConfig.expo as any)?.android?.package ?? 'com.gabriel.listadecompras');
// O APK só pode vir do endereço oficial do projeto.
const ALLOWED_APK_HOSTS = new Set(['github.com']);

export const CURRENT_APP_VERSION: string = CURRENT_VERSION;

export interface AppUpdateInfo {
  version: string; // ex.: '0.1.0-beta.2' ou '0.1.0'
  releasedAt: string | null; // ISO yyyy-mm-dd, data da release no GitHub
  sizeBytes: number | null; // tamanho real do APK na release
  changes: string[]; // novidades do texto da release
  apkUrl: string;
}

type Stage = 'hidden' | 'notice' | 'info' | 'downloading' | 'install' | 'restarting' | 'error';

// Versão com sufixo beta opcional: X.Y.Z ou X.Y.Z-beta.N.
// Comparação: primeiro X.Y.Z; no mesmo X.Y.Z, a estável é MAIOR que
// qualquer beta (0.1.0 > 0.1.0-beta.9) e beta maior vence beta menor
// (0.1.0-beta.2 > 0.1.0-beta.1). 0.2.0-beta.1 > 0.1.0 pelo X.Y.Z.
const isBetaVersion = (v: string): boolean => {
  const p = parseVersion(v);
  return p !== null && p.beta !== null;
};

/** Só aceita release oficial completa do GitHub; o resto é ignorado.
 *  Draft nunca. Prerelease só quando a versão tem -beta (canal beta);
 *  prerelease de versão estável é rejeitada. */
function validateGithubRelease(raw: any): AppUpdateInfo | null {
  if (!raw || raw.draft) return null;
  const tag = typeof raw.tag_name === 'string' ? raw.tag_name.trim() : '';
  const version = tag.replace(/^v/i, '');
  const parsed = parseVersion(version);
  if (!parsed || !isNewerVersion(version, CURRENT_VERSION)) return null;
  if (raw.prerelease && parsed.beta === null) return null;
  const assets = Array.isArray(raw.assets) ? raw.assets : [];
  const apk = assets.find((a: any) => a?.name === 'Lista-de-Compras.apk')
    ?? assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'));
  const apkUrl = typeof apk?.browser_download_url === 'string' ? apk.browser_download_url : '';
  let url: URL;
  try { url = new URL(apkUrl); } catch { return null; }
  if (url.protocol !== 'https:' || !ALLOWED_APK_HOSTS.has(url.hostname)) return null;
  if (!url.pathname.toLowerCase().endsWith('.apk')) return null;
  const sizeBytes = Number.isInteger(apk?.size) && apk.size > 0 ? apk.size : null;
  const releasedAt = typeof raw.published_at === 'string' ? raw.published_at.slice(0, 10) : null;
  const changes = typeof raw.body === 'string'
    ? raw.body.split(/\r?\n/).filter((l: string) => /^\s*[-*•]/.test(l))
        .map((l: string) => l.replace(/^\s*[-*•]\s*/, '').trim())
        .filter((l: string) => l.length > 2 && !/^[a-z0-9-]+\s*:/i.test(l))
        .slice(0, 12).map((l: string) => l.slice(0, 220))
    : [];
  return { version, releasedAt, sizeBytes, changes, apkUrl };
}

const fmtMB = (bytes: number): string => {
  const mb = bytes / (1024 * 1024);
  return (mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)).replace('.', ',');
};
const fmtDate = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-');
  return d && m && y ? `${d}/${m}/${y}` : isoDate;
};

// Consulta reaproveitada por 30 min (verificação forçada busca nova).
let cachedCheck: { at: number; update: AppUpdateInfo | null } | null = null;

/** Maior versão válida (com APK) entre as releases recentes, se for
 *  maior que a instalada. Silencioso offline: devolve null. */
export async function checkGithubForUpdate(force?: boolean): Promise<AppUpdateInfo | null> {
  if (!force && cachedCheck && Date.now() - cachedCheck.at < 30 * 60 * 1000) {
    return cachedCheck.update;
  }
  let update: AppUpdateInfo | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(GITHUB_RELEASES_URL, {
        headers: { accept: 'application/vnd.github+json', 'user-agent': 'Lista-de-Compras-App' },
        signal: controller.signal,
      });
      if (res.ok) {
        const raw = await res.json().catch(() => null);
        const list = Array.isArray(raw) ? raw : [];
        for (const item of list) {
          const candidate = validateGithubRelease(item);
          if (candidate && (!update || isNewerVersion(candidate.version, update.version))) {
            update = candidate;
          }
        }
      }
    } finally { clearTimeout(timer); }
  } catch { update = null; }
  cachedCheck = { at: Date.now(), update };
  return update;
}

const CATALOG_URL = 'https://j3store.bieelsilva2020.workers.dev/api/catalog';

/** Segunda fonte: catálogo da loja (mesma release, caminho diferente).
 *  Se o GitHub falhar/limitar, o catálogo ainda entrega a versão. */
async function checkCatalogForUpdate(): Promise<{ update: AppUpdateInfo | null; ok: boolean }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(CATALOG_URL, {
        headers: { accept: 'application/json' }, signal: controller.signal,
      });
      if (!res.ok) return { update: null, ok: false };
      const raw = await res.json().catch(() => null);
      const apps = Array.isArray(raw?.apps) ? raw.apps : [];
      const app = apps.find((a: any) => a?.id === 'lista-de-compras');
      if (!app) return { update: null, ok: false };
      const version = typeof app.version === 'string' ? app.version : '';
      if (!parseVersion(version) || !isNewerVersion(version, CURRENT_VERSION)) {
        return { update: null, ok: true };
      }
      const apkUrl = typeof app.apkUrl === 'string' ? app.apkUrl : '';
      let url: URL;
      try { url = new URL(apkUrl); } catch { return { update: null, ok: true }; }
      if (url.protocol !== 'https:' || !ALLOWED_APK_HOSTS.has(url.hostname)) {
        return { update: null, ok: true };
      }
      const changes = typeof app.releaseNotes === 'string'
        ? app.releaseNotes.split(/\r?\n/).filter((l: string) => /^\s*[-*•]/.test(l))
            .map((l: string) => l.replace(/^\s*[-*•]\s*/, '').trim())
            .filter((l: string) => l.length > 2).slice(0, 12)
            .map((l: string) => l.slice(0, 220))
        : [];
      return {
        ok: true,
        update: {
          version,
          releasedAt: typeof app.releasedAt === 'string' ? app.releasedAt.slice(0, 10) : null,
          sizeBytes: Number.isInteger(app.sizeBytes) && app.sizeBytes > 0 ? app.sizeBytes : null,
          changes, apkUrl,
        },
      };
    } finally { clearTimeout(timer); }
  } catch { return { update: null, ok: false }; }
}

/** Consulta as duas fontes em paralelo e escolhe a maior versão.
 *  ok=false quando alguma fonte falhou (para tentar de novo). */
export async function checkAllSourcesForUpdate(): Promise<{
  update: AppUpdateInfo | null; sourcesOk: number; sourcesTotal: number;
}> {
  const [github, catalog] = await Promise.all([
    checkGithubForUpdate(true).then(
      (u) => ({ update: u, ok: true }),
      () => ({ update: null, ok: false }),
    ),
    checkCatalogForUpdate(),
  ]);
  // checkGithubForUpdate devolve null também em falha; tratamos null
  // do GitHub como "sem confirmação" se o catálogo achou algo, e como
  // fonte ok apenas quando o catálogo também respondeu sem novidade.
  let update: AppUpdateInfo | null = null;
  for (const c of [github.update, catalog.update]) {
    if (c && (!update || isNewerVersion(c.version, update.version))) update = c;
  }
  const sourcesOk = (catalog.ok ? 1 : 0) + (github.update || catalog.ok ? 1 : 0);
  return { update, sourcesOk, sourcesTotal: 2 };
}

// Notificação aparece também com o app aberto (banner + barra do Android).
// Push que chegar um dia (quando o servidor conhecer o app) já conta
// como avisado, para o aviso local não duplicar a mesma versão.
try {
  Notifications.addNotificationReceivedListener(n => {
    const d = n.request.content.data;
    if (d?.type === 'app-update' && typeof d?.version === 'string') {
      AsyncStorage.setItem(NOTIFIED_KEY, d.version).catch(() => {});
    }
  });
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {}

/** Registra o aparelho para push instantâneo de nova versão.
 *  DESLIGADO enquanto PUSH_SERVER_URL estiver vazio: o servidor da
 *  loja ainda não conhece este app e não mudamos a loja sem
 *  aprovação. A função fica pronta; preencher a URL liga o registro.
 *  Silencioso se falhar: a checagem de 15 min continua como reserva. */
export async function registerForInstantUpdatePush(): Promise<void> {
  if (!PUSH_SERVER_URL) return; // desligado: não registra em servidor nenhum
  try {
    if (Platform.OS !== 'android') return;
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;
    const projectId = (appConfig.expo as any)?.extra?.eas?.projectId;
    if (!projectId) return;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (!token) return;
    const saved = await AsyncStorage.getItem(PUSH_REGISTERED_KEY).catch(() => null);
    const [savedToken, savedAt] = (saved ?? '').split('|');
    if (savedToken === token && Date.now() - Number(savedAt || 0) < 24 * 3600 * 1000) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${PUSH_SERVER_URL}/api/push/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, appVersion: CURRENT_VERSION, platform: 'android', app: PUSH_APP_ID }),
        signal: controller.signal,
      });
      if (res.ok) {
        await AsyncStorage.setItem(PUSH_REGISTERED_KEY, `${token}|${Date.now()}`).catch(() => {});
      }
    } finally { clearTimeout(timer); }
  } catch {}
}

export type NotificationStatus = 'granted' | 'denied' | 'blocked' | 'unavailable';

/** Canal + permissão + registro de push, a cada abertura. Antes a
 *  permissão era pedida UMA vez: negou, nunca mais avisava. Agora,
 *  se ainda dá para pedir, pede de novo; se bloqueada de vez,
 *  devolve 'blocked' para a tela oferecer as configurações. */
export async function prepareUpdateNotifications(): Promise<NotificationStatus> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('atualizacoes', {
        name: 'Atualizações do aplicativo',
        importance: Notifications.AndroidImportance.MAX,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 250],
      });
    }
    let perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted' && perm.canAskAgain !== false) {
      perm = await Notifications.requestPermissionsAsync();
    }
    if (perm.status !== 'granted') {
      return perm.canAskAgain === false ? 'blocked' : 'denied';
    }
    await registerForInstantUpdatePush();
    return 'granted';
  } catch {
    return 'unavailable';
  }
}

let foregroundHooked = false;
/** Ao voltar ao primeiro plano (ex.: liberou nas configurações do
 *  Android), reconfere permissão e registra o aparelho sozinho. */
export function watchNotificationRegistration(): void {
  if (foregroundHooked) return;
  foregroundHooked = true;
  AppState.addEventListener('change', (s) => {
    if (s === 'active') prepareUpdateNotifications().catch(() => {});
  });
}

/** Abre as configurações do aplicativo (liberar notificações). */
export function openAppSettings(): void {
  Linking.openSettings().catch(() => {});
}

// Aviso na barra de notificações: uma vez por versão, e só para
// versão MAIOR que a última notificada (nunca repete nem volta atrás).
async function notifyUpdateAvailable(update: AppUpdateInfo): Promise<void> {
  try {
    const notified = await AsyncStorage.getItem(NOTIFIED_KEY).catch(() => null);
    if (notified && !isNewerVersion(update.version, notified)) return;
    // Uma notificação desta versão já pode estar na barra: não duplicar.
    try {
      const presented = await Notifications.getPresentedNotificationsAsync();
      if (presented.some(n => n.request.content.data?.type === 'app-update'
        && n.request.content.data?.version === update.version)) {
        await AsyncStorage.setItem(NOTIFIED_KEY, update.version).catch(() => {});
        return;
      }
    } catch {}
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('atualizacoes', {
        name: 'Atualizações do aplicativo',
        importance: Notifications.AndroidImportance.MAX,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 250],
      });
    }
    const status = (await Notifications.getPermissionsAsync()).status;
    if (status !== 'granted') return; // sem permissão não há aviso; prepare pede de novo
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Nova versão da Lista de Compras disponível',
        body: `Versão ${update.version}${isBetaVersion(update.version) ? ' (beta)' : ''} — toque para ver e atualizar dentro do aplicativo.`,
        data: { type: 'app-update', version: update.version },
        priority: Notifications.AndroidNotificationPriority.MAX,
        color: GREEN,
      },
      identifier: `lista-compras-update-${update.version}`,
      trigger: Platform.OS === 'android'
        ? ({ channelId: 'atualizacoes' } as any)
        : null,
    });
    await AsyncStorage.setItem(NOTIFIED_KEY, update.version).catch(() => {});
  } catch {}
}

// Verificação em segundo plano a cada 15 min (o Android decide o
// momento exato). É, junto com a checagem ao abrir, o aviso vigente
// enquanto o push instantâneo estiver desligado.
try {
  TaskManager.defineTask(UPDATE_TASK, async () => {
    try {
      const { update: found } = await checkAllSourcesForUpdate();
      if (found) await notifyUpdateAvailable(found);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
} catch {}
export async function registerUpdateBackgroundCheck(): Promise<void> {
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
    // 15 min é o menor intervalo periódico que o Android aceita. Se um
    // registro antigo tiver outro intervalo, troca uma única vez
    // (desregistrar a cada abertura reiniciaria a contagem).
    const registered = await TaskManager.isTaskRegisteredAsync(UPDATE_TASK).catch(() => false);
    const savedInterval = await AsyncStorage.getItem(BACKGROUND_INTERVAL_KEY).catch(() => null);
    if (registered && savedInterval !== String(BACKGROUND_INTERVAL_MINUTES)) {
      await BackgroundTask.unregisterTaskAsync(UPDATE_TASK).catch(() => {});
    }
    if (!registered || savedInterval !== String(BACKGROUND_INTERVAL_MINUTES)) {
      await BackgroundTask.registerTaskAsync(UPDATE_TASK, {
        minimumInterval: BACKGROUND_INTERVAL_MINUTES,
      });
      await AsyncStorage.setItem(BACKGROUND_INTERVAL_KEY, String(BACKGROUND_INTERVAL_MINUTES)).catch(() => {});
    }
  } catch {}
}

function BetaBadge() {
  return (
    <View style={{
      backgroundColor: GOLD, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3,
    }}>
      <Text style={{ color: '#3a2c00', fontWeight: '900', fontSize: 11, letterSpacing: 0.8 }}>
        BETA
      </Text>
    </View>
  );
}

function UpdateButton({ label, onPress, primary, dark, disabled }: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  dark: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: primary ? 1.35 : 1,
        minHeight: 52,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: primary ? GREEN : (dark ? '#1d3a2c' : '#e7f0e9'),
        opacity: disabled ? 0.55 : pressed ? 0.88 : 1,
        transform: [{ scale: pressed && !disabled ? 0.97 : 1 }],
      })}>
      <Text style={{
        color: primary ? '#ffffff' : (dark ? '#ffffff' : '#0c2b20'),
        fontWeight: '800', fontSize: 16, textAlign: 'center', flexShrink: 1,
      }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Portão de atualização: ao montar checa o GitHub e, havendo versão
 *  maior, mostra DIRETO o card de aviso (primeiro na abertura).
 *  onBusyChange(true) enquanto qualquer card estiver visível, para o
 *  App não competir com tutorial/"O que mudou". */
export function UpdateGate({ dark = false, onBusyChange }: {
  dark?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [stage, setStage] = useState<Stage>('hidden');
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [progress, setProgress] = useState<{ written: number; total: number | null }>({
    written: 0, total: null,
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [installError, setInstallError] = useState('');
  const [installing, setInstalling] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const aliveRef = useRef(true);
  const downloadRef = useRef<FileSystem.DownloadResumable | null>(null);
  const cancelledRef = useRef(false);
  const downloadedUriRef = useRef<string | null>(null);
  const awaitingInstallReturnRef = useRef(false);
  const sawBackgroundRef = useRef(false);
  const lastShownBytesRef = useRef(-1);
  const checkingRef = useRef(false);
  const lastCheckRef = useRef(0);
  const stageRef = useRef<Stage>('hidden');
  useEffect(() => { stageRef.current = stage; }, [stage]);

  // Avisa o App enquanto um card estiver na tela (e libera ao sair).
  const busyRef = useRef(false);
  const onBusyRef = useRef(onBusyChange);
  onBusyRef.current = onBusyChange;
  useEffect(() => {
    const busy = stage !== 'hidden';
    if (busy !== busyRef.current) {
      busyRef.current = busy;
      onBusyRef.current?.(busy);
    }
  }, [stage]);
  useEffect(() => () => {
    if (busyRef.current) { busyRef.current = false; onBusyRef.current?.(false); }
  }, []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(v => { if (aliveRef.current) setReducedMotion(!!v); })
      .catch(() => {});
  }, []);

  // Animação suave de entrada de cada card (fade + subida leve).
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage === 'hidden') return;
    fade.setValue(0);
    rise.setValue(reducedMotion ? 0 : 16);
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1, duration: reducedMotion ? 1 : 380,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
      Animated.timing(rise, {
        toValue: 0, duration: reducedMotion ? 1 : 480,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();
  }, [stage, fade, rise, reducedMotion]);

  // Pulso discreto do contorno dourado do card pequeno de aviso.
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage !== 'notice' || reducedMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, {
        toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
      }),
      Animated.timing(pulse, {
        toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
      }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [stage, reducedMotion, pulse]);

  // A barrinha desliza até a fração REAL já baixada — a animação só
  // suaviza entre valores reais, nunca inventa avanço nem %.
  const barAnim = useRef(new Animated.Value(0)).current;
  const fraction = progress.total && progress.total > 0
    ? Math.min(1, progress.written / progress.total)
    : null;
  useEffect(() => {
    if (fraction === null) return;
    Animated.timing(barAnim, {
      toValue: fraction, duration: reducedMotion ? 1 : 300,
      easing: Easing.out(Easing.quad), useNativeDriver: false,
    }).start();
  }, [fraction, barAnim, reducedMotion]);

  // Sem tamanho total conhecido: barra indeterminada (vai e volta) e
  // só os MB reais já baixados — sem porcentagem falsa.
  const indeterminate = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage !== 'downloading' || fraction !== null || reducedMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(indeterminate, {
        toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false,
      }),
      Animated.timing(indeterminate, {
        toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false,
      }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [stage, fraction, reducedMotion, indeterminate]);

  // Selo de concluído entra com leve expansão.
  const checkPop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage !== 'install' && stage !== 'restarting') return;
    checkPop.setValue(reducedMotion ? 1 : 0);
    Animated.timing(checkPop, {
      toValue: 1, duration: reducedMotion ? 1 : 450,
      easing: Easing.out(Easing.back(1.6)), useNativeDriver: true,
    }).start();
  }, [stage, checkPop, reducedMotion]);

  // Ao montar (e ao voltar ao app depois de um tempo): consulta o
  // GitHub na hora e, havendo versão maior, mostra DIRETO o card de
  // aviso. Também avisa na barra (uma vez por versão maior). Versão
  // dispensada no "Depois" não volta; uma ainda mais nova, sim.
  const runOpeningCheck = useCallback(async (fromNotification = false) => {
    if (checkingRef.current || Platform.OS !== 'android') return;
    if (stageRef.current !== 'hidden') return;
    checkingRef.current = true;
    lastCheckRef.current = Date.now();
    try {
      void registerUpdateBackgroundCheck();
      // Não espera permissão/registro para conferir: card primeiro.
      void prepareUpdateNotifications();
      // Tenta até as duas fontes responderem ou achar versão nova:
      // falha de rede NÃO desiste calada (regra do Gabriel).
      for (let attempt = 0; ; attempt++) {
        const { update: found, sourcesOk, sourcesTotal } =
          await checkAllSourcesForUpdate();
        if (!aliveRef.current) return;
        if (found) {
          await notifyUpdateAvailable(found);
          const dismissed = await AsyncStorage.getItem(DISMISSED_KEY).catch(() => null);
          if (!aliveRef.current || stageRef.current !== 'hidden') return;
          if (!shouldShowUpdateCard({
            foundVersion: found.version, currentVersion: CURRENT_VERSION,
            dismissedVersion: dismissed, fromNotification,
          })) return;
          setUpdate(found);
          setStage(fromNotification ? 'info' : 'notice');
          return;
        }
        if (!shouldRetryCheck({
          foundVersion: null, sourcesOk, sourcesTotal, attempt,
        })) return;
        await new Promise((r) => setTimeout(r, UPDATE_RETRY_DELAYS_MS[attempt]));
        if (!aliveRef.current || stageRef.current !== 'hidden') return;
      }
    } finally {
      checkingRef.current = false;
    }
  }, []);
  useEffect(() => {
    aliveRef.current = true;
    const timer = setTimeout(() => void runOpeningCheck(), 300);
    return () => clearTimeout(timer);
  }, [runOpeningCheck]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') void runOpeningCheck();
    });
    return () => sub.remove();
  }, [runOpeningCheck]);
  useEffect(() => () => { aliveRef.current = false; }, []);

  // Toque na notificação: conferência garantida com retry e card
  // direto nas informações, mesmo se a versão tinha sido dispensada.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(resp => {
      if (resp.notification.request.content.data?.type === 'app-update') {
        void runOpeningCheck(true);
      }
    });
    Notifications.getLastNotificationResponseAsync().then(resp => {
      if (resp?.notification.request.content.data?.type === 'app-update') {
        void runOpeningCheck(true);
      }
    }).catch(() => {});
    // Notificação já na barra (chegou com app fechado): ao abrir, o
    // card aparece sem exceção.
    Notifications.getPresentedNotificationsAsync().then(list => {
      const pending = list.some(n =>
        n.request.content.data?.type === 'app-update'
        && typeof n.request.content.data?.version === 'string'
        && isNewerVersion(n.request.content.data.version, CURRENT_VERSION));
      if (pending) void runOpeningCheck(true);
    }).catch(() => {});
    return () => sub.remove();
  }, [runOpeningCheck]);

  // Ao voltar da tela do instalador do Android, o app fecha e abre de
  // novo sozinho, já atualizado (e a abertura mostra o "O que mudou").
  // Se o Android encerrar o processo na instalação, a abertura
  // seguinte mostra o card do mesmo jeito.
  const restartApp = useCallback(async () => {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
        category: 'android.intent.category.LAUNCHER',
        packageName: PACKAGE_NAME,
        flags: 268435456 | 32768 | 67108864, // NEW_TASK | CLEAR_TASK | CLEAR_TOP
      });
    } catch {}
    setTimeout(() => { try { BackHandler.exitApp(); } catch {} }, 400);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => {
      if (!awaitingInstallReturnRef.current) return;
      if (st === 'background' || st === 'inactive') { sawBackgroundRef.current = true; return; }
      if (st === 'active' && sawBackgroundRef.current) {
        awaitingInstallReturnRef.current = false;
        sawBackgroundRef.current = false;
        setStage('restarting');
        setTimeout(restartApp, 1100);
      }
    });
    return () => sub.remove();
  }, [restartApp]);

  // "Depois" (só no card de informações): dispensa ESSA versão.
  const dismissVersion = useCallback(async () => {
    if (update) {
      await AsyncStorage.setItem(DISMISSED_KEY, update.version).catch(() => {});
    }
    if (downloadedUriRef.current) {
      FileSystem.deleteAsync(downloadedUriRef.current, { idempotent: true }).catch(() => {});
      downloadedUriRef.current = null;
    }
    setStage('hidden');
  }, [update]);

  const startDownload = useCallback(async () => {
    if (!update || !FileSystem.cacheDirectory) return;
    cancelledRef.current = false;
    lastShownBytesRef.current = -1;
    setErrorMsg('');
    setProgress({ written: 0, total: update.sizeBytes });
    barAnim.setValue(0);
    setStage('downloading');
    const fileUri = `${FileSystem.cacheDirectory}Lista-de-Compras-${update.version}.apk`;
    try {
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      const task = FileSystem.createDownloadResumable(
        update.apkUrl,
        fileUri,
        {},
        ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
          if (!aliveRef.current || cancelledRef.current) return;
          // Atualiza a tela a cada ~64 KB reais escritos (e no fim).
          const total = totalBytesExpectedToWrite > 0
            ? totalBytesExpectedToWrite : update.sizeBytes;
          if (totalBytesWritten - lastShownBytesRef.current >= 64 * 1024
            || (total !== null && totalBytesWritten >= total)) {
            lastShownBytesRef.current = totalBytesWritten;
            setProgress({ written: totalBytesWritten, total });
          }
        },
      );
      downloadRef.current = task;
      const result = await task.downloadAsync();
      downloadRef.current = null;
      if (cancelledRef.current || !aliveRef.current) return;
      if (!result) throw new Error('cancelled');
      if (result.status !== 200) throw new Error(`http-${result.status}`);
      const info = await FileSystem.getInfoAsync(fileUri);
      const size = info.exists && 'size' in info ? info.size : 0;
      // Arquivo incompleto ou tamanho divergente do publicado: rejeita.
      if (!size || size < 1024 * 1024) throw new Error('incomplete');
      if (update.sizeBytes && size !== update.sizeBytes) throw new Error('incomplete');
      downloadedUriRef.current = fileUri;
      setProgress({ written: size, total: size });
      setInstallError('');
      setStage('install');
    } catch {
      downloadRef.current = null;
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      if (cancelledRef.current || !aliveRef.current) return;
      setErrorMsg(
        'O download não terminou. Confira a internet e tente de novo — ' +
        'sua conta e suas listas continuam como estão.',
      );
      setStage('error');
    }
  }, [update, barAnim]);

  // Cancelar apaga o arquivo parcial e volta às informações.
  const cancelDownload = useCallback(async () => {
    cancelledRef.current = true;
    try { await downloadRef.current?.cancelAsync(); } catch {}
    downloadRef.current = null;
    if (update) {
      const fileUri = `${FileSystem.cacheDirectory}Lista-de-Compras-${update.version}.apk`;
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
    }
    if (aliveRef.current) setStage('info');
  }, [update]);

  const startInstall = useCallback(async () => {
    const fileUri = downloadedUriRef.current;
    if (!fileUri || installing) return;
    setInstalling(true);
    setInstallError('');
    try {
      const contentUri = await FileSystem.getContentUriAsync(fileUri);
      awaitingInstallReturnRef.current = true;
      sawBackgroundRef.current = false;
      // Instalador do Android via content URI: ele pede a confirmação
      // final e, na primeira vez, a permissão para a Lista de Compras
      // instalar aplicativos. Instala por cima, mantendo conta/dados.
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1 | 268435456, // GRANT_READ_URI_PERMISSION | ACTIVITY_NEW_TASK
      });
      // Ao voltar da tela do Android, o efeito acima relança o app.
    } catch {
      awaitingInstallReturnRef.current = false;
      if (aliveRef.current) {
        setInstallError(
          'O Android não abriu o instalador. Na primeira vez ele pede ' +
          'permissão para a Lista de Compras instalar aplicativos — abra a ' +
          'permissão abaixo, permita e toque em Instalar agora de novo.',
        );
      }
    } finally {
      if (aliveRef.current) setInstalling(false);
    }
  }, [installing]);

  const openInstallPermission = useCallback(async () => {
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
        { data: `package:${PACKAGE_NAME}` },
      );
    } catch {
      // alguns aparelhos não têm essa tela direta; o aviso já orienta
    }
  }, []);

  if (!update || stage === 'hidden') return null;

  const cardBg = dark ? '#10251c' : '#ffffff';
  const titleColor = dark ? '#ffffff' : '#0c2b20';
  const bodyColor = dark ? '#d7e8de' : '#40534a';
  const mutedColor = dark ? '#9db3a4' : '#6b7a72';
  const cardBase = {
    backgroundColor: cardBg,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: dark ? 'rgba(242,183,5,0.45)' : 'rgba(6,61,46,0.12)',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  } as const;
  // Ícone local (sem depender de asset): carrinho em círculo verde.
  const icon = (
    <View style={{
      width: 48, height: 48, borderRadius: 14, backgroundColor: GREEN,
      alignItems: 'center', justifyContent: 'center',
    }}>
      <Text style={{ fontSize: 24 }}>🛒</Text>
    </View>
  );
  const beta = isBetaVersion(update.version);

  // 1) Card pequeno de aviso: só o botão Visualizar abre o próximo.
  if (stage === 'notice') {
    return (
      <Animated.View style={{
        position: 'absolute', left: 16, right: 16, bottom: 18,
        zIndex: 90, elevation: 90, opacity: fade,
        transform: [{ translateY: rise }],
      }}>
        <Animated.View style={{
          ...cardBase,
          borderWidth: 2,
          borderColor: GOLD,
          shadowColor: GOLD,
          shadowOpacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] }),
          transform: [
            { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.012] }) },
          ],
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {icon}
            <View style={{ flex: 1, flexShrink: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ color: titleColor, fontWeight: '800', fontSize: 20, lineHeight: 25 }}>
                  Nova atualização disponível
                </Text>
                {beta && <BetaBadge />}
              </View>
              <Text style={{ color: mutedColor, fontSize: 15, marginTop: 3 }}>
                Lista de Compras · versão {update.version}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 }}>
            <View style={{ minWidth: 150, flexDirection: 'row' }}>
              <UpdateButton label="Visualizar" primary dark={dark}
                onPress={() => setStage('info')} />
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    );
  }

  const percent = fraction !== null ? Math.min(100, Math.floor(fraction * 100)) : null;

  // 2–5) Cards em modal: tocar fora ou no card não faz nada; só os
  // botões respondem. Voltar do Android também não fecha — a escolha
  // é sempre por um botão ("Depois" só nas informações).
  return (
    <Modal transparent visible animationType="none" onRequestClose={() => {}}>
      <View style={{
        flex: 1, backgroundColor: DIM, justifyContent: 'center',
        paddingHorizontal: 16, paddingVertical: 24,
      }}>
        <Animated.View
          accessibilityViewIsModal
          style={{
            ...cardBase,
            width: '100%', maxWidth: 500, alignSelf: 'center', maxHeight: '78%', padding: 18,
            opacity: fade, transform: [{ translateY: rise }],
          }}>
          {stage === 'info' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {icon}
                <View style={{ flex: 1, flexShrink: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text style={{ color: titleColor, fontWeight: '800', fontSize: 22, lineHeight: 27 }}>
                      Versão {update.version} disponível
                    </Text>
                    {beta && <BetaBadge />}
                  </View>
                  <Text style={{ color: mutedColor, fontSize: 14, marginTop: 2 }}>
                    Você está na {CURRENT_VERSION}
                  </Text>
                </View>
              </View>
              <Text style={{ color: mutedColor, fontSize: 15, marginTop: 12 }}>
                Versão {update.version}
                {update.sizeBytes ? `  ·  ${fmtMB(update.sizeBytes)} MB` : ''}
                {update.releasedAt ? `  ·  ${fmtDate(update.releasedAt)}` : ''}
              </Text>
              <View style={{
                height: 1, marginVertical: 14,
                backgroundColor: dark ? 'rgba(255,255,255,0.14)' : 'rgba(6,61,46,0.14)',
              }} />
              <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator nestedScrollEnabled>
                <Text style={{ color: titleColor, fontWeight: '800', fontSize: 16, marginBottom: 10 }}>
                  O que mudou
                </Text>
                {update.changes.length > 0 ? (
                  update.changes.map((change, i) => (
                    <View key={i} style={{ flexDirection: 'row', gap: 9, marginBottom: 9 }}>
                      <Text style={{ color: GREEN, fontWeight: '800', fontSize: 16, lineHeight: 22 }}>
                        ✓
                      </Text>
                      <Text style={{
                        flex: 1, flexShrink: 1, color: bodyColor, fontSize: 15, lineHeight: 21,
                      }}>
                        {change}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={{ color: bodyColor, fontSize: 16, lineHeight: 22 }}>
                    O GitHub não informou a lista de mudanças desta versão.
                  </Text>
                )}
                {beta && (
                  <View style={{
                    marginTop: 8, borderRadius: 16, padding: 14,
                    backgroundColor: dark ? 'rgba(242,183,5,0.14)' : '#fff3cd',
                    borderWidth: 1, borderColor: GOLD,
                  }}>
                    <Text style={{ color: titleColor, fontWeight: '800', fontSize: 16 }}>
                      ⚠ Versão beta
                    </Text>
                    <Text style={{ color: bodyColor, fontSize: 15, lineHeight: 21, marginTop: 3 }}>
                      Ainda é uma versão de teste: pode ter falhas. Se algo der
                      errado, avise para corrigirmos na próxima.
                    </Text>
                  </View>
                )}
                <Text style={{ color: mutedColor, fontSize: 14, lineHeight: 20, marginTop: 12 }}>
                  Sua conta e suas listas serão mantidas.
                </Text>
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
                <UpdateButton label="Atualizar agora" primary dark={dark}
                  onPress={startDownload} />
                <UpdateButton label="Depois" dark={dark} onPress={dismissVersion} />
              </View>
            </>
          )}

          {stage === 'downloading' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {icon}
                <View style={{ flex: 1, flexShrink: 1 }}>
                  <Text style={{ color: titleColor, fontWeight: '800', fontSize: 20, lineHeight: 25 }}>
                    Baixando atualização
                  </Text>
                  <Text style={{ color: mutedColor, fontSize: 15, marginTop: 3 }}>
                    {progress.total
                      ? `${fmtMB(progress.written)} de ${fmtMB(progress.total)} MB`
                      : `${fmtMB(progress.written)} MB baixados`}
                  </Text>
                </View>
                {percent !== null && (
                  <Text style={{ color: GREEN, fontWeight: '800', fontSize: 24 }}>
                    {percent}%
                  </Text>
                )}
              </View>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel="Progresso do download da atualização"
                accessibilityValue={percent !== null
                  ? { min: 0, max: 100, now: percent } : undefined}
                style={{
                  height: 16, borderRadius: 999, marginTop: 20, overflow: 'hidden',
                  backgroundColor: dark ? 'rgba(255,255,255,0.14)' : '#e3ede5',
                }}>
                {fraction !== null ? (
                  <Animated.View style={{
                    height: '100%', borderRadius: 999, backgroundColor: GREEN,
                    width: barAnim.interpolate({
                      inputRange: [0, 1], outputRange: ['0%', '100%'],
                    }),
                  }} />
                ) : (
                  <Animated.View style={{
                    height: '100%', width: '38%', borderRadius: 999,
                    backgroundColor: GREEN,
                    transform: [{
                      translateX: indeterminate.interpolate({
                        inputRange: [0, 1], outputRange: [-60, 320],
                      }),
                    }],
                  }} />
                )}
              </View>
              <Text style={{ color: mutedColor, fontSize: 14, lineHeight: 20, marginTop: 14 }}>
                Não feche o aplicativo durante o download.
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 }}>
                <View style={{ minWidth: 130, flexDirection: 'row' }}>
                  <UpdateButton label="Cancelar" dark={dark} onPress={cancelDownload} />
                </View>
              </View>
            </>
          )}

          {stage === 'install' && (
            <>
              <Animated.View style={{
                alignSelf: 'center', width: 76, height: 76, borderRadius: 38,
                backgroundColor: GREEN, borderWidth: 3, borderColor: GOLD,
                alignItems: 'center', justifyContent: 'center',
                transform: [{ scale: checkPop }],
              }}>
                <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 38, lineHeight: 42 }}>
                  ✓
                </Text>
              </Animated.View>
              <View style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
                gap: 8, marginTop: 16, flexWrap: 'wrap',
              }}>
                <Text style={{
                  color: titleColor, fontWeight: '800', fontSize: 25, lineHeight: 30,
                  textAlign: 'center',
                }}>
                  Download concluído
                </Text>
                {beta && <BetaBadge />}
              </View>
              <Text style={{
                color: bodyColor, fontSize: 16, lineHeight: 23,
                textAlign: 'center', marginTop: 8,
              }}>
                A nova versão {update.version} está pronta. Deseja instalar agora?
              </Text>
              <Text style={{
                color: GREEN, fontWeight: '700', fontSize: 15,
                textAlign: 'center', marginTop: 8,
              }}>
                Conta e listas serão mantidas.
              </Text>
              <Text style={{
                color: mutedColor, fontSize: 14, lineHeight: 20,
                textAlign: 'center', marginTop: 10,
              }}>
                O Android vai pedir a confirmação final. Depois de instalar,
                o aplicativo fecha e abre de novo sozinho, já atualizado.
                Na primeira vez, o Android também pode pedir permissão para
                a Lista de Compras instalar aplicativos.
              </Text>
              {installError ? (
                <>
                  <Text style={{
                    color: '#c62828', fontSize: 14, lineHeight: 20,
                    textAlign: 'center', marginTop: 12,
                  }}>
                    {installError}
                  </Text>
                  <Pressable
                    onPress={openInstallPermission}
                    accessibilityRole="button"
                    accessibilityLabel="Abrir permissão de instalação"
                    style={({ pressed }) => ({
                      alignSelf: 'center', minHeight: 44, justifyContent: 'center',
                      paddingHorizontal: 10, opacity: pressed ? 0.65 : 1,
                    })}>
                    <Text style={{ color: GREEN, fontWeight: '800', fontSize: 15 }}>
                      Abrir permissão de instalação
                    </Text>
                  </Pressable>
                </>
              ) : null}
              <View style={{ flexDirection: 'row', marginTop: 18 }}>
                <UpdateButton
                  label={installing ? 'Abrindo…' : 'Instalar agora'}
                  primary dark={dark} disabled={installing}
                  onPress={startInstall} />
              </View>
            </>
          )}

          {stage === 'restarting' && (
            <>
              <Animated.View style={{
                alignSelf: 'center', width: 76, height: 76, borderRadius: 38,
                backgroundColor: GREEN, borderWidth: 3, borderColor: GOLD,
                alignItems: 'center', justifyContent: 'center',
                transform: [{ scale: checkPop }],
              }}>
                <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 38, lineHeight: 42 }}>
                  ✓
                </Text>
              </Animated.View>
              <Text style={{
                color: titleColor, fontWeight: '800', fontSize: 25, lineHeight: 30,
                textAlign: 'center', marginTop: 16,
              }}>
                Atualizando…
              </Text>
              <Text style={{
                color: bodyColor, fontSize: 16, lineHeight: 23,
                textAlign: 'center', marginTop: 8,
              }}>
                O aplicativo vai fechar e abrir de novo, já na versão {update.version}.
              </Text>
            </>
          )}

          {stage === 'error' && (
            <>
              <Text style={{ color: titleColor, fontWeight: '800', fontSize: 23, lineHeight: 28 }}>
                Não consegui baixar
              </Text>
              <Text style={{ color: bodyColor, fontSize: 16, lineHeight: 23, marginTop: 10 }}>
                {errorMsg}
              </Text>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
                <UpdateButton label="Tentar novamente" primary dark={dark}
                  onPress={startDownload} />
                {/* Fechar NÃO dispensa a versão: o aviso volta na próxima
                    abertura. Dispensar é só o "Depois" das informações. */}
                <UpdateButton label="Fechar" dark={dark}
                  onPress={() => setStage('hidden')} />
              </View>
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}
