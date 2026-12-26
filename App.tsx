// Lista de Compras — aplicativo nativo (versão BETA até o Gabriel
// aprovar a estável). Base do site lista-de-compras, com as mesmas
// mecânicas dos outros aplicativos dele: login Google + e-mail/senha
// (Firebase Spark), dados na nuvem, card de nova versão na abertura
// com atualização dentro do app (GitHub Releases), "O que mudou" só
// na versão recém-instalada e notificação de atualização.
import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  AccessibilityInfo, Animated, AppState, BackHandler, Easing, Modal,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useColorScheme,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  AppData, Item, ShopList, SortMode, SORT_LABELS,
  boughtTotal, detectUnit, emptyData, fmtBRL, fmtDate, fmtDateTime,
  itemSuggestions, itemTotal, listTotal, normalizeData, parseMoney,
  sortItems, uid,
} from './src/lib';
import {
  Palette, THEME_LIST, ThemeChoice, ThemeId, greetingFor, loadThemeChoice,
  paletteFor, resolveTheme, saveThemeChoice,
} from './src/theme';
import { AnimatedGreeting, SceneryBackground } from './src/scenery';
import { LabelScannerScreen } from './src/scanner';
import {
  CloudUser, createEmail, deleteAuthUser, deleteCloudData, friendlyAuthError,
  loadCloudData, resetPassword, saveCloudData, signInEmail, signInWithGoogle,
  signOutAll, watchAuth,
} from './src/firebase';
import {
  CURRENT_APP_VERSION, UpdateGate, prepareUpdateNotifications,
  registerUpdateBackgroundCheck,
} from './src/appUpdate';
import { WhatsNewCard, markWhatsNewSeen, shouldShowWhatsNew } from './src/whatsNew';

const LOCAL_KEY = 'lista-compras:data:v1';
const LOCAL_SAVED_KEY = 'lista-compras:data-saved-at:v1';

// ---------- ícones vetoriais pequenos (estáticos) ----------
function Icon({ name, color, size = 22 }: { name: string; color: string; size?: number }) {
  const s = { width: size, height: size, viewBox: '0 0 24 24' } as const;
  switch (name) {
    case 'tree':
      return (<Svg {...s}><Path d="M12 2 L19 12 H15 L20 19 H4 L9 12 H5 Z" fill={color} /><Rect x="11" y="19" width="2" height="3" fill={color} /></Svg>);
    case 'check':
      return (<Svg {...s}><Circle cx="12" cy="12" r="10" fill="none" stroke={color} strokeWidth="2" /><Path d="M7 12.5 L10.5 16 L17 8.5" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" /></Svg>);
    case 'basket':
      return (<Svg {...s}><Path d="M4 10 H20 L18.5 20 H5.5 Z" fill={color} /><Path d="M8 10 L12 3 L16 10" fill="none" stroke={color} strokeWidth="2" /></Svg>);
    case 'tag':
      return (<Svg {...s}><Path d="M3 3 H12 L21 12 L12 21 L3 12 Z" fill="none" stroke={color} strokeWidth="2" /><Circle cx="8" cy="8" r="2" fill={color} /></Svg>);
    case 'gear':
      return (<Svg {...s}><Circle cx="12" cy="12" r="3.2" fill="none" stroke={color} strokeWidth="2" /><Path d="M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M19 5 L17 7 M7 17 L5 19" stroke={color} strokeWidth="2" strokeLinecap="round" /></Svg>);
    default:
      return (<Svg {...s}><Circle cx="12" cy="12" r="8" fill={color} /></Svg>);
  }
}
const themeIcon = (t: ThemeId) =>
  t === 'natal' ? 'tree' : t === 'halloween' ? 'tag' : 'basket';

// ---------- painel com altura real animada (sem sobreposição) ----------
function ExpandPanel({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [contentH, setContentH] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(anim, {
      toValue: open ? 1 : 0, duration: 500,
      easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false,
    }).start(({ finished }) => { if (finished && !open) setMounted(false); });
  }, [open, anim]);
  if (!mounted && !open) return null;
  const height = anim.interpolate({
    inputRange: [0, 1], outputRange: [0, Math.max(contentH, 1)],
  });
  return (
    <Animated.View style={{ height, overflow: 'hidden', opacity: anim }}>
      <View onLayout={(e) => setContentH(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

// ---------- botão meio-quadrado do topo, setinha girando ----------
function TopControl({
  label, icon, badge, open, palette, onPress,
}: {
  label: string; icon: string; badge?: number; open: boolean;
  palette: Palette; onPress: () => void;
}) {
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(rot, {
      toValue: open ? 1 : 0, duration: 500,
      easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true,
    }).start();
  }, [open, rot]);
  const rotate = rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <Pressable onPress={onPress} style={styles.topControl}
      accessibilityLabel={`${label}${open ? ', aberto' : ', fechado'}`}>
      <View style={[styles.squircle, { backgroundColor: palette.accent }]}>
        <Icon name={icon} color={palette.onAccent} size={24} />
        {!!badge && (
          <View style={[styles.badge, { backgroundColor: palette.gold }]}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        )}
        <View style={[styles.chevronBox, { backgroundColor: palette.card }]}>
          <Animated.Text style={{
            color: palette.accent, fontSize: 11, fontWeight: '900',
            transform: [{ rotate }],
          }}>⌄</Animated.Text>
        </View>
      </View>
      <Text style={[styles.topLabel, { color: palette.ink }]}>{label}</Text>
    </Pressable>
  );
}

function ConfirmModal({
  visible, title, message, confirmLabel, danger, palette, onCancel, onConfirm,
}: {
  visible: boolean; title: string; message: string; confirmLabel: string;
  danger?: boolean; palette: Palette; onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalDim}>
        <View style={[styles.modalCard, { backgroundColor: palette.card }]}>
          <Text style={[styles.modalTitle, { color: palette.ink }]}>{title}</Text>
          <Text style={[styles.note, { color: palette.mut }]}>{message}</Text>
          <View style={styles.row}>
            <Pressable style={[styles.ghostBtn, { borderColor: palette.line }]} onPress={onCancel}>
              <Text style={{ color: palette.mut, fontWeight: '600' }}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[styles.primary, styles.flex,
                { backgroundColor: danger ? palette.danger : palette.accent }]}
              onPress={onConfirm}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function App() {
  const systemDark = useColorScheme() === 'dark';
  const [choice, setChoice] = useState<ThemeChoice>('automatico');
  const [today, setToday] = useState(() => new Date());
  const theme = resolveTheme(choice, today);
  const p = paletteFor(theme, systemDark);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [user, setUser] = useState<CloudUser | null | undefined>(undefined);
  const [data, setData] = useState<AppData>(emptyData());
  const [loaded, setLoaded] = useState(false);
  const [openListId, setOpenListId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'tema' | 'finalizadas' | null>(null);
  const [scanner, setScanner] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const userRef = useRef(user);
  userRef.current = user;

  // tema salvo + virada de dia (tema automático segue a festividade)
  useEffect(() => { loadThemeChoice().then(setChoice).catch(() => {}); }, []);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion).catch(() => {});
    const tick = () => setToday(new Date());
    const iv = setInterval(tick, 30_000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    return () => { clearInterval(iv); sub.remove(); };
  }, []);

  // dados locais primeiro (abertura rápida), nuvem em segundo plano
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(LOCAL_KEY);
        if (raw) setData(normalizeData(JSON.parse(raw)));
      } catch {}
      setLoaded(true);
    })();
  }, []);

  const persist = useCallback((next: AppData) => {
    setData(next);
    const savedAt = new Date().toISOString();
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(next)).catch(() => {});
    AsyncStorage.setItem(LOCAL_SAVED_KEY, savedAt).catch(() => {});
    const u = userRef.current;
    if (u) {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        saveCloudData(u.uid, dataRef.current, {
          name: u.displayName ?? '', email: u.email ?? '',
        }).catch(() => {});
      }, 800);
    }
  }, []);

  // sessão lembrada + sincronização ao entrar
  useEffect(() => watchAuth(async (u) => {
    setUser(u);
    if (!u) return;
    try {
      const cloud = await loadCloudData(u.uid);
      const localSaved = await AsyncStorage.getItem(LOCAL_SAVED_KEY).catch(() => null);
      if (cloud && (!localSaved || cloud.savedAt > localSaved)) {
        setData(cloud.data);
        AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(cloud.data)).catch(() => {});
        AsyncStorage.setItem(LOCAL_SAVED_KEY, cloud.savedAt).catch(() => {});
      } else if (!cloud && dataRef.current.lists.length) {
        // primeira entrada: migra o que já estava no aparelho
        await saveCloudData(u.uid, dataRef.current, {
          name: u.displayName ?? '', email: u.email ?? '',
        }).catch(() => {});
      }
    } catch {}
  }), []);

  // atualização: permissão, checagem em segundo plano, "o que mudou"
  useEffect(() => {
    prepareUpdateNotifications().catch(() => {});
    registerUpdateBackgroundCheck().catch(() => {});
  }, []);
  useEffect(() => {
    if (!updateBusy && user) {
      shouldShowWhatsNew().then((v) => { if (v) setShowWhatsNew(true); }).catch(() => {});
    }
  }, [updateBusy, user]);

  // voltar do celular: fecha a tela atual, só sai na raiz
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (scanner) { setScanner(false); return true; }
      if (showAccount) { setShowAccount(false); return true; }
      if (openListId) { setOpenListId(null); return true; }
      if (panel) { setPanel(null); return true; }
      return false;
    });
    return () => sub.remove();
  }, [scanner, showAccount, openListId, panel]);

  const openList = data.lists.find((l) => l.id === openListId) ?? null;
  const updateList = (id: string, fn: (l: ShopList) => ShopList) =>
    persist({ ...data, lists: data.lists.map((l) => (l.id === id ? fn(l) : l)) });

  if (user === undefined || !loaded) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: p.bg }]}>
        <SceneryBackground theme={theme} dark={systemDark} reducedMotion={reducedMotion} />
        <Text style={[styles.h1, { color: p.ink }]}>Lista de Compras</Text>
        <BetaBadge palette={p} />
      </View>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: p.bg }]}>
      <StatusBar style={systemDark ? 'light' : 'dark'} />
      <SceneryBackground theme={theme} dark={systemDark} reducedMotion={reducedMotion} />
      {!user ? (
        <LoginScreen palette={p} />
      ) : scanner && openList ? (
        <LabelScannerScreen
          palette={p}
          onClose={() => setScanner(false)}
          onAdd={(item) => updateList(openList.id, (l) => ({ ...l, items: [...l.items, item] }))}
        />
      ) : showAccount ? (
        <AccountScreen
          palette={p} user={user} onBack={() => setShowAccount(false)}
          onShowWhatsNew={() => setShowWhatsNew(true)}
          onDeleted={() => { persist(emptyData()); setShowAccount(false); }}
        />
      ) : openList ? (
        <ListScreen
          palette={p} list={openList} data={data}
          onBack={() => setOpenListId(null)}
          onChange={(fn) => updateList(openList.id, fn)}
          onDelete={() => {
            persist({ ...data, lists: data.lists.filter((l) => l.id !== openList.id) });
            setOpenListId(null);
          }}
          onScanner={() => setScanner(true)}
        />
      ) : (
        <HomeScreen
          palette={p} theme={theme} choice={choice} data={data} panel={panel}
          setPanel={setPanel}
          onChoice={(c) => { setChoice(c); saveThemeChoice(c).catch(() => {}); }}
          onOpenList={setOpenListId}
          onAccount={() => setShowAccount(true)}
          persist={persist}
        />
      )}
      {/* card de nova versão primeiro na abertura; whatsnew depois dele */}
      {!!user && <UpdateGate dark={systemDark} onBusyChange={setUpdateBusy} />}
      {!!user && showWhatsNew && !updateBusy && (
        <View style={styles.modalDim}>
          <WhatsNewCard dark={systemDark} onClose={() => {
            markWhatsNewSeen().catch(() => {}); setShowWhatsNew(false);
          }} />
        </View>
      )}
    </View>
  );
}

function BetaBadge({ palette }: { palette: Palette }) {
  return (
    <View style={[styles.beta, { backgroundColor: palette.gold }]}>
      <Text style={styles.betaText}>BETA {CURRENT_APP_VERSION}</Text>
    </View>
  );
}

// ---------- login ----------
function LoginScreen({ palette: p }: { palette: Palette }) {
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setMsg('');
    try { await fn(); } catch (e) { setMsg(friendlyAuthError(e)); }
    finally { setBusy(false); }
  };
  return (
    <ScrollView contentContainerStyle={[styles.page, styles.centerPage]}>
      <View style={[styles.logoSquircle, { backgroundColor: p.accent }]}>
        <Icon name="basket" color={p.onAccent} size={46} />
      </View>
      <Text style={[styles.h1, { color: p.ink }]}>Lista de Compras</Text>
      <BetaBadge palette={p} />
      <Text style={[styles.note, { color: p.mut, textAlign: 'center' }]}>
        Versão beta, em testes com o Gabriel, até chegarmos na versão estável.
        Entre com a mesma conta dos outros aplicativos para suas listas
        ficarem salvas na nuvem.
      </Text>
      <Pressable disabled={busy}
        style={[styles.primary, styles.full, { backgroundColor: p.accent }]}
        onPress={() => run(signInWithGoogle)}>
        <Text style={{ color: p.onAccent, fontWeight: '800' }}>
          {busy ? 'Entrando…' : 'Continuar com Google'}
        </Text>
      </Pressable>
      <Text style={[styles.note, { color: p.mut }]}>ou com e-mail e senha</Text>
      {mode === 'criar' && (
        <TextInput value={name} onChangeText={setName} placeholder="Seu nome"
          placeholderTextColor={p.mut} autoCapitalize="words"
          style={[styles.input, styles.full, { color: p.ink, borderColor: p.line, backgroundColor: p.card }]} />
      )}
      <TextInput value={email} onChangeText={setEmail} placeholder="E-mail"
        placeholderTextColor={p.mut} keyboardType="email-address"
        autoCapitalize="none" autoCorrect={false}
        style={[styles.input, styles.full, { color: p.ink, borderColor: p.line, backgroundColor: p.card }]} />
      <TextInput value={password} onChangeText={setPassword} placeholder="Senha"
        placeholderTextColor={p.mut} secureTextEntry
        style={[styles.input, styles.full, { color: p.ink, borderColor: p.line, backgroundColor: p.card }]} />
      {!!msg && <Text style={{ color: p.danger, textAlign: 'center' }}>{msg}</Text>}
      <Pressable disabled={busy}
        style={[styles.primary, styles.full, { backgroundColor: p.accentDark }]}
        onPress={() => run(() => mode === 'criar'
          ? createEmail(name, email.trim(), password)
          : signInEmail(email.trim(), password))}>
        <Text style={{ color: '#fff', fontWeight: '800' }}>
          {mode === 'criar' ? 'Criar conta' : 'Entrar'}
        </Text>
      </Pressable>
      <View style={styles.row}>
        <Pressable onPress={() => setMode(mode === 'criar' ? 'entrar' : 'criar')}>
          <Text style={{ color: p.accent, fontWeight: '700' }}>
            {mode === 'criar' ? 'Já tenho conta' : 'Criar conta nova'}
          </Text>
        </Pressable>
        <Pressable onPress={() => {
          if (!email.trim()) { setMsg('Digite seu e-mail acima para recuperar a senha.'); return; }
          run(async () => {
            await resetPassword(email.trim());
            setMsg('Enviamos um e-mail para você redefinir a senha.');
          });
        }}>
          <Text style={{ color: p.accent, fontWeight: '700' }}>Esqueci a senha</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

// ---------- tela inicial ----------
function HomeScreen({
  palette: p, theme, choice, data, panel, setPanel, onChoice, onOpenList,
  onAccount, persist,
}: {
  palette: Palette; theme: ThemeId; choice: ThemeChoice; data: AppData;
  panel: 'tema' | 'finalizadas' | null;
  setPanel: (v: 'tema' | 'finalizadas' | null) => void;
  onChoice: (c: ThemeChoice) => void; onOpenList: (id: string) => void;
  onAccount: () => void; persist: (d: AppData) => void;
}) {
  const [newName, setNewName] = useState('');
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ShopList | null>(null);
  const openAll = data.lists.filter((l) => !l.finishedAt);
  const open = openAll.filter((l) =>
    l.name.toLowerCase().includes(search.trim().toLowerCase()));
  const finished = data.lists.filter((l) => l.finishedAt)
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  const totalOpen = openAll.reduce((s, l) => s + listTotal(l), 0);
  const toggle = (v: 'tema' | 'finalizadas') => setPanel(panel === v ? null : v);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, { backgroundColor: p.accent }]}>
          <Icon name="basket" color={p.onAccent} size={26} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.h1, { color: p.ink }]}>Minhas listas</Text>
          <Text style={[styles.note, { color: p.mut }]}>
            {openAll.length} {openAll.length === 1 ? 'lista' : 'listas'} · total {fmtBRL(totalOpen)}
          </Text>
          <BetaBadge palette={p} />
        </View>
        <TopControl label="Tema" icon={themeIcon(theme)} open={panel === 'tema'}
          palette={p} onPress={() => toggle('tema')} />
        <TopControl label="Finalizadas" icon="check" badge={finished.length}
          open={panel === 'finalizadas'} palette={p}
          onPress={() => toggle('finalizadas')} />
        <Pressable onPress={onAccount} style={styles.gear} accessibilityLabel="Conta e configurações">
          <Icon name="gear" color={p.mut} size={22} />
        </Pressable>
      </View>

      <ExpandPanel open={panel === 'tema'}>
        <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
          <Text style={[styles.section, { color: p.ink }]}>Escolher tema</Text>
          <View style={styles.themeGrid}>
            {THEME_LIST.map((t) => {
              const active = choice === t.id;
              return (
                <Pressable key={t.id} onPress={() => onChoice(t.id)}
                  style={[styles.themeChip, {
                    backgroundColor: active ? p.accent : p.soft,
                    borderColor: active ? p.accent : p.line,
                  }]}>
                  <Text style={{ color: active ? p.onAccent : p.ink, fontWeight: '700' }}>
                    {t.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.note, { color: p.mut }]}>
            No Padrão, o tema segue sozinho a festividade mais próxima.
          </Text>
        </View>
      </ExpandPanel>

      <ExpandPanel open={panel === 'finalizadas'}>
        <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
          <Text style={[styles.section, { color: p.ink }]}>Compras finalizadas</Text>
          {finished.length === 0 && (
            <Text style={[styles.note, { color: p.mut }]}>
              Nenhuma compra finalizada ainda.
            </Text>
          )}
          {finished.length > 0 && (() => {
            const last = finished.slice(0, 5);
            const avg = last.reduce((s, l) => s + listTotal(l), 0) / last.length;
            const diff = finished.length > 1
              ? listTotal(finished[0]) - listTotal(finished[1]) : null;
            return (
              <Text style={[styles.note, { color: p.mut }]}>
                Últimas {last.length} {last.length === 1 ? 'compra' : 'compras'}:
                média de {fmtBRL(avg)}
                {diff != null
                  ? ` · a última foi ${diff >= 0 ? '+' : '−'}${fmtBRL(Math.abs(diff))} em relação à anterior`
                  : ''}
              </Text>
            );
          })()}
          {finished.map((l) => (
            <Pressable key={l.id} onPress={() => onOpenList(l.id)}
              style={[styles.finishedRow, { borderColor: p.line }]}>
              <View style={styles.flex}>
                <Text style={[styles.listName, { color: p.ink }]}>{l.name}</Text>
                <Text style={[styles.note, { color: p.mut }]}>
                  {l.items.length} itens · {l.finishedAt ? fmtDateTime(l.finishedAt) : ''}
                </Text>
              </View>
              <Text style={[styles.listTotal, { color: p.accentDark }]}>{fmtBRL(listTotal(l))}</Text>
            </Pressable>
          ))}
        </View>
      </ExpandPanel>

      <View style={styles.greetingRow}>
        <Icon name={themeIcon(theme)} color={p.accent} size={18} />
        <AnimatedGreeting text={greetingFor(theme)} color={p.ink} />
        <Text style={[styles.note, { color: p.mut }]}>
          · Tema {THEME_LIST.find((t) => t.id === theme)?.name ?? ''} ativo
        </Text>
      </View>

      {openAll.length > 1 && (
        <TextInput value={search} onChangeText={setSearch}
          placeholder="Buscar lista…" placeholderTextColor={p.mut}
          style={[styles.input, { color: p.ink, borderColor: p.line, backgroundColor: p.card }]}
          returnKeyType="search" />
      )}
      <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
        <Text style={[styles.section, { color: p.ink }]}>Nova lista de compras</Text>
        <View style={styles.row}>
          <TextInput value={newName} onChangeText={setNewName}
            placeholder="Ex.: Mercado do mês" placeholderTextColor={p.mut}
            style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]}
            returnKeyType="done"
            onSubmitEditing={() => {
              const name = newName.trim(); if (!name) return;
              const list: ShopList = {
                id: uid(), name, items: [], createdAt: Date.now(), finishedAt: null,
              };
              persist({ ...data, lists: [list, ...data.lists] });
              setNewName(''); onOpenList(list.id);
            }} />
          <Pressable style={[styles.primary, { backgroundColor: p.accent }]}
            onPress={() => {
              const name = newName.trim(); if (!name) return;
              const list: ShopList = {
                id: uid(), name, items: [], createdAt: Date.now(), finishedAt: null,
              };
              persist({ ...data, lists: [list, ...data.lists] });
              setNewName(''); onOpenList(list.id);
            }}>
            <Text style={{ color: p.onAccent, fontWeight: '800' }}>+ Criar</Text>
          </Pressable>
        </View>
      </View>

      {open.length === 0 && (
        <Text style={[styles.note, { color: p.mut, textAlign: 'center' }]}>
          {search.trim()
            ? `Nenhuma lista com “${search.trim()}”.`
            : 'Nenhuma lista aberta. Crie a primeira acima.'}
        </Text>
      )}
      {open.map((l) => (
        <Pressable key={l.id} onPress={() => onOpenList(l.id)}
          style={[styles.listCard, { backgroundColor: p.card, borderColor: p.line }]}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[styles.listName, { color: p.ink }]}>{l.name}</Text>
              <Text style={[styles.note, { color: p.mut }]}>
                {l.items.length} {l.items.length === 1 ? 'item' : 'itens'} · {fmtDate(l.createdAt)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.listTotal, { color: p.gold }]}>{fmtBRL(listTotal(l))}</Text>
              <Text style={[styles.note, { color: p.mut }]}>total</Text>
            </View>
            <Text style={{ color: p.mut, fontSize: 20 }}>›</Text>
          </View>
          <Pressable onPress={() => setConfirmDelete(l)} style={styles.deleteLink}>
            <Text style={{ color: p.mut }}>Apagar</Text>
          </Pressable>
        </Pressable>
      ))}

      <ConfirmModal visible={!!confirmDelete} palette={p} danger
        title="Apagar esta lista?"
        message={confirmDelete
          ? `“${confirmDelete.name}” e seus ${confirmDelete.items.length} itens serão apagados.`
          : ''}
        confirmLabel="Apagar"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            persist({ ...data, lists: data.lists.filter((l) => l.id !== confirmDelete.id) });
          }
          setConfirmDelete(null);
        }} />
    </ScrollView>
  );
}

// ---------- dentro de uma lista ----------
function ListScreen({
  palette: p, list, data, onBack, onChange, onDelete, onScanner,
}: {
  palette: Palette; list: ShopList; data: AppData; onBack: () => void;
  onChange: (fn: (l: ShopList) => ShopList) => void;
  onDelete: () => void; onScanner: () => void;
}) {
  const readOnly = !!list.finishedAt;
  const [sort, setSort] = useState<SortMode>('added');
  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [qty, setQty] = useState(1);
  const [sizeText, setSizeText] = useState('');
  const [unitText, setUnitText] = useState('');
  const [editing, setEditing] = useState<Item | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDeleteList, setConfirmDeleteList] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [listName, setListName] = useState(list.name);
  const items = useMemo(() => sortItems(list.items, sort), [list.items, sort]);
  const suggestions = useMemo(
    () => (editing ? [] : itemSuggestions(data, name)), [data, name, editing]);

  const submitItem = () => {
    const n = name.trim(); const price = parseMoney(priceText);
    if (!n || price == null) return;
    const det = detectUnit(n);
    const size = sizeText.trim() || det.size;
    const unit = unitText.trim() || det.unit;
    if (editing) {
      onChange((l) => ({
        ...l,
        items: l.items.map((i) => i.id === editing.id
          ? { ...i, name: n, price, qty, size, unit } : i),
      }));
      setEditing(null);
    } else {
      onChange((l) => ({
        ...l,
        items: [...l.items, {
          id: uid(), name: n, price, qty, size, unit,
          bought: false, createdAt: Date.now(),
        }],
      }));
    }
    setName(''); setPriceText(''); setQty(1); setSizeText(''); setUnitText('');
  };

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 120 }]}>
        <View style={styles.headerRow}>
          <Pressable onPress={onBack} style={[styles.chipBtn, { backgroundColor: p.soft }]}>
            <Text style={{ color: p.ink, fontWeight: '700' }}>‹ Voltar</Text>
          </Pressable>
          <View style={styles.flex}>
            {renaming && !readOnly ? (
              <View style={styles.row}>
                <TextInput value={listName} onChangeText={setListName} autoFocus
                  style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line, backgroundColor: p.card }]} />
                <Pressable style={[styles.primary, { backgroundColor: p.accent }]}
                  onPress={() => {
                    if (listName.trim()) onChange((l) => ({ ...l, name: listName.trim() }));
                    setRenaming(false);
                  }}>
                  <Text style={{ color: p.onAccent, fontWeight: '800' }}>Salvar</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable disabled={readOnly} onPress={() => { setListName(list.name); setRenaming(true); }}>
                <Text style={[styles.h1, { color: p.ink }]}>{list.name}</Text>
                <Text style={[styles.note, { color: p.mut }]}>
                  {readOnly
                    ? `Finalizada em ${list.finishedAt ? fmtDateTime(list.finishedAt) : ''} · somente leitura`
                    : `${list.items.length} itens · toque no nome para renomear`}
                </Text>
              </Pressable>
            )}
          </View>
          <BetaBadge palette={p} />
        </View>

        {!readOnly && (
          <>
            <Pressable style={[styles.scanBtn, { backgroundColor: p.accent }]}
              onPress={onScanner}>
              <Icon name="tag" color={p.onAccent} size={26} />
              <Text style={{ color: p.onAccent, fontWeight: '800' }}>Escanear etiqueta</Text>
              <Text style={{ color: p.onAccent, fontSize: 12.5, opacity: 0.85 }}>
                Aponte para a etiqueta da prateleira e confira
              </Text>
            </Pressable>

            <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
              <Text style={[styles.section, { color: p.ink }]}>
                {editing ? 'Editar item' : 'Adicionar item'}
              </Text>
              <TextInput value={name} onChangeText={setName}
                placeholder="Nome do produto (ex.: Arroz 5 kg)" placeholderTextColor={p.mut}
                style={[styles.input, { color: p.ink, borderColor: p.line }]} />
              {suggestions.length > 0 && (
                <View style={styles.sortRow}>
                  {suggestions.map((s) => (
                    <Pressable key={s.name}
                      onPress={() => {
                        setName(s.name);
                        setPriceText(s.price.toFixed(2).replace('.', ','));
                        setSizeText(s.size); setUnitText(s.unit);
                      }}
                      style={[styles.sortChip, { backgroundColor: p.soft, borderColor: p.line }]}>
                      <Text style={{ color: p.ink, fontSize: 12.5, fontWeight: '700' }}>
                        {s.name} · {fmtBRL(s.price)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <View style={styles.row}>
                <TextInput value={priceText} onChangeText={setPriceText}
                  placeholder="Preço (ex.: 12,90)" placeholderTextColor={p.mut}
                  keyboardType="decimal-pad"
                  style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]} />
                <View style={styles.qtyBox}>
                  <Pressable style={[styles.qtyBtn, { backgroundColor: p.soft }]}
                    onPress={() => setQty(Math.max(1, qty - 1))}>
                    <Text style={{ color: p.ink, fontSize: 18 }}>−</Text>
                  </Pressable>
                  <Text style={{ color: p.ink, fontWeight: '700', minWidth: 28, textAlign: 'center' }}>{qty}</Text>
                  <Pressable style={[styles.qtyBtn, { backgroundColor: p.soft }]}
                    onPress={() => setQty(qty + 1)}>
                    <Text style={{ color: p.ink, fontSize: 18 }}>+</Text>
                  </Pressable>
                </View>
                <Pressable style={[styles.primary, { backgroundColor: p.accent }]} onPress={submitItem}>
                  <Text style={{ color: p.onAccent, fontWeight: '800' }}>
                    {editing ? 'Salvar' : 'Adicionar'}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.row}>
                <TextInput value={sizeText} onChangeText={setSizeText}
                  placeholder={detectUnit(name).size
                    ? `Tamanho (${detectUnit(name).size})` : 'Tamanho (ex.: 5)'}
                  placeholderTextColor={p.mut} keyboardType="decimal-pad"
                  style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]} />
                <TextInput value={unitText} onChangeText={setUnitText}
                  placeholder={`Unidade (${detectUnit(name).unit})`}
                  placeholderTextColor={p.mut}
                  style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]} />
              </View>
              {editing && (
                <Pressable onPress={() => { setEditing(null); setName(''); setPriceText(''); setQty(1); setSizeText(''); setUnitText(''); }}>
                  <Text style={{ color: p.mut, fontWeight: '600' }}>Cancelar edição</Text>
                </Pressable>
              )}
            </View>
          </>
        )}

        <View style={styles.sortRow}>
          {(Object.keys(SORT_LABELS) as SortMode[]).map((m) => (
            <Pressable key={m} onPress={() => setSort(m)}
              style={[styles.sortChip, {
                backgroundColor: sort === m ? p.accent : p.soft,
                borderColor: sort === m ? p.accent : p.line,
              }]}>
              <Text style={{ color: sort === m ? p.onAccent : p.ink, fontSize: 12.5, fontWeight: '700' }}>
                {SORT_LABELS[m]}
              </Text>
            </Pressable>
          ))}
        </View>

        {items.length === 0 && (
          <Text style={[styles.note, { color: p.mut, textAlign: 'center' }]}>
            Nenhum item ainda. Adicione acima ou escaneie a etiqueta.
          </Text>
        )}
        {items.map((i) => (
          <View key={i.id}
            style={[styles.itemCard, { backgroundColor: p.card, borderColor: p.line }]}>
            <Pressable disabled={readOnly}
              onPress={() => onChange((l) => ({
                ...l, items: l.items.map((x) => x.id === i.id ? { ...x, bought: !x.bought } : x),
              }))}
              style={[styles.checkBox, {
                borderColor: p.accent,
                backgroundColor: i.bought ? p.accent : 'transparent',
              }]}>
              {i.bought && <Text style={{ color: p.onAccent, fontWeight: '900' }}>✓</Text>}
            </Pressable>
            <View style={styles.flex}>
              <Text style={[styles.listName, {
                color: p.ink,
                textDecorationLine: i.bought ? 'line-through' : 'none',
                opacity: i.bought ? 0.6 : 1,
              }]}>{i.name}</Text>
              <Text style={[styles.note, { color: p.mut }]}>
                {fmtBRL(i.price)} × {i.qty}
                {i.size ? ` · ${i.size} ${i.unit}` : ` · ${i.unit}`}
              </Text>
            </View>
            <Text style={[styles.listTotal, { color: p.accentDark }]}>{fmtBRL(itemTotal(i))}</Text>
            {!readOnly && (
              <View style={{ gap: 4 }}>
                <Pressable onPress={() => {
                  setEditing(i); setName(i.name);
                  setPriceText(i.price.toFixed(2).replace('.', ',')); setQty(i.qty);
                  setSizeText(i.size); setUnitText(i.unit);
                }}>
                  <Text style={{ color: p.accent, fontWeight: '700', fontSize: 13 }}>Editar</Text>
                </Pressable>
                <Pressable onPress={() => onChange((l) => ({
                  ...l, items: l.items.filter((x) => x.id !== i.id),
                }))}>
                  <Text style={{ color: p.danger, fontWeight: '700', fontSize: 13 }}>Apagar</Text>
                </Pressable>
              </View>
            )}
          </View>
        ))}

        {!readOnly ? (
          <Pressable style={[styles.primary, styles.full, { backgroundColor: p.gold }]}
            onPress={() => setConfirmFinish(true)}>
            <Text style={{ color: '#2a2005', fontWeight: '900' }}>Finalizar compra</Text>
          </Pressable>
        ) : (
          <View style={styles.row}>
            <Pressable style={[styles.primary, styles.flex, { backgroundColor: p.accent }]}
              onPress={() => onChange((l) => ({ ...l, finishedAt: null }))}>
              <Text style={{ color: p.onAccent, fontWeight: '800' }}>Reabrir</Text>
            </Pressable>
            <Pressable style={[styles.primary, styles.flex, { backgroundColor: p.danger }]}
              onPress={() => setConfirmDeleteList(true)}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>Apagar</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View style={[styles.totalBar, { backgroundColor: p.card, borderColor: p.line }]}>
        <View>
          <Text style={[styles.note, { color: p.mut }]}>No carrinho</Text>
          <Text style={[styles.listTotal, { color: p.accentDark }]}>{fmtBRL(boughtTotal(list))}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.note, { color: p.mut }]}>Total da lista</Text>
          <Text style={[styles.bigTotal, { color: p.ink }]}>{fmtBRL(listTotal(list))}</Text>
        </View>
      </View>

      <ConfirmModal visible={confirmFinish} palette={p}
        title="Finalizar esta compra?"
        message={`“${list.name}” vai para as Finalizadas com data e hora, total de ${fmtBRL(listTotal(list))}. Você pode reabrir depois.`}
        confirmLabel="Finalizar"
        onCancel={() => setConfirmFinish(false)}
        onConfirm={() => {
          setConfirmFinish(false);
          onChange((l) => ({ ...l, finishedAt: Date.now() }));
          onBack();
        }} />
      <ConfirmModal visible={confirmDeleteList} palette={p} danger
        title="Apagar esta lista?"
        message={`“${list.name}” e seus ${list.items.length} itens serão apagados.`}
        confirmLabel="Apagar"
        onCancel={() => setConfirmDeleteList(false)}
        onConfirm={() => { setConfirmDeleteList(false); onDelete(); }} />
    </View>
  );
}

// ---------- conta ----------
function AccountScreen({
  palette: p, user, onBack, onShowWhatsNew, onDeleted,
}: {
  palette: Palette; user: CloudUser; onBack: () => void;
  onShowWhatsNew: () => void; onDeleted: () => void;
}) {
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState('');
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.headerRow}>
        <Pressable onPress={onBack} style={[styles.chipBtn, { backgroundColor: p.soft }]}>
          <Text style={{ color: p.ink, fontWeight: '700' }}>‹ Voltar</Text>
        </Pressable>
        <Text style={[styles.h1, styles.flex, { color: p.ink }]}>Minha conta</Text>
        <BetaBadge palette={p} />
      </View>
      <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
        <Text style={[styles.listName, { color: p.ink }]}>
          {user.displayName || 'Sem nome'}
        </Text>
        <Text style={[styles.note, { color: p.mut }]}>{user.email ?? ''}</Text>
        <Text style={[styles.note, { color: p.mut }]}>
          Suas listas ficam salvas na nuvem, na mesma conta dos outros
          aplicativos. A sessão fica lembrada neste aparelho.
        </Text>
      </View>
      <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
        <Text style={[styles.section, { color: p.ink }]}>Informações do app</Text>
        <Text style={[styles.note, { color: p.mut }]}>
          Lista de Compras · versão {CURRENT_APP_VERSION} (beta, até o
          Gabriel aprovar a versão estável). Atualizações aparecem no card
          de nova versão ao abrir o aplicativo.
        </Text>
        <Pressable onPress={onShowWhatsNew}>
          <Text style={{ color: p.accent, fontWeight: '700' }}>Ver o que mudou</Text>
        </Pressable>
      </View>
      {!!msg && <Text style={{ color: p.danger }}>{msg}</Text>}
      <Pressable style={[styles.primary, styles.full, { backgroundColor: p.accent }]}
        onPress={() => setConfirmOut(true)}>
        <Text style={{ color: p.onAccent, fontWeight: '800' }}>Sair da conta</Text>
      </Pressable>
      <Pressable onPress={() => setConfirmDelete(true)}>
        <Text style={{ color: p.danger, fontWeight: '700', textAlign: 'center' }}>
          Apagar minha conta e minhas listas
        </Text>
      </Pressable>
      <ConfirmModal visible={confirmOut} palette={p}
        title="Sair da conta?"
        message="Suas listas continuam salvas na nuvem. Você pode entrar de novo quando quiser."
        confirmLabel="Sair"
        onCancel={() => setConfirmOut(false)}
        onConfirm={() => { setConfirmOut(false); signOutAll().catch(() => {}); }} />
      <ConfirmModal visible={confirmDelete} palette={p} danger
        title="Apagar conta e listas?"
        message="Isso apaga suas listas da nuvem e a sua conta de login. Não tem como desfazer."
        confirmLabel="Apagar tudo"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          try {
            await deleteCloudData(user.uid).catch(() => {});
            await deleteAuthUser();
            onDeleted();
          } catch (e) { setMsg(friendlyAuthError(e)); }
        }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  page: { padding: 18, paddingTop: 52, paddingBottom: 36, gap: 14 },
  centerPage: { alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
  h1: { fontSize: 25, fontWeight: '900' },
  section: { fontSize: 16.5, fontWeight: '800' },
  note: { fontSize: 13.5, lineHeight: 19 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  full: { alignSelf: 'stretch' },
  headerRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  headerIcon: {
    width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
  },
  logoSquircle: {
    width: 92, height: 92, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
  },
  beta: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  betaText: { color: '#2a2005', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  topControl: { alignItems: 'center', gap: 4, width: 62 },
  squircle: {
    width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
  },
  topLabel: { fontSize: 11.5, fontWeight: '700' },
  badge: {
    position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20,
    borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
  },
  badgeText: { color: '#2a2005', fontSize: 11.5, fontWeight: '900' },
  chevronBox: {
    position: 'absolute', bottom: -5, right: -5, width: 18, height: 18,
    borderRadius: 9, alignItems: 'center', justifyContent: 'center',
  },
  gear: { padding: 8, marginTop: 4 },
  panel: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  input: {
    borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15,
  },
  primary: {
    borderRadius: 14, paddingHorizontal: 18, paddingVertical: 13, alignItems: 'center',
  },
  ghostBtn: {
    borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13,
    alignItems: 'center',
  },
  chipBtn: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  listCard: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 8 },
  listName: { fontSize: 16.5, fontWeight: '800' },
  listTotal: { fontSize: 16, fontWeight: '900' },
  bigTotal: { fontSize: 21, fontWeight: '900' },
  deleteLink: { alignSelf: 'flex-end', padding: 4 },
  finishedRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderTopWidth: 1, paddingVertical: 11,
  },
  scanBtn: {
    borderRadius: 18, paddingVertical: 16, alignItems: 'center', gap: 7,
  },
  qtyBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qtyBtn: {
    width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  sortChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  itemCard: {
    borderWidth: 1, borderRadius: 18, padding: 13,
    flexDirection: 'row', alignItems: 'center', gap: 11,
  },
  checkBox: {
    width: 30, height: 30, borderRadius: 10, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  totalBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1,
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 26,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  modalDim: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center',
    justifyContent: 'center', padding: 22,
  },
  modalCard: { width: '100%', borderRadius: 22, padding: 20, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '900' },
});
