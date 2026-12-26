// Lista de Compras — aplicativo nativo (versão BETA até o Gabriel
// aprovar a estável). Login Google + e-mail/senha (Firebase Spark),
// dados na nuvem, card de nova versão na abertura com atualização
// dentro do app (GitHub Releases), "O que mudou" só na versão
// recém-instalada e notificação de atualização.
//
// Organização visual (beta.3): uma ação principal por tela,
// secundárias discretas, espaçamentos consistentes, ícones de um
// conjunto só (src/icons.tsx) e animações leves com ícones estáticos
// — quem anima é o painel/conteúdo, sem pulo nem piscada.
import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  AccessibilityInfo, Animated, AppState, BackHandler, Easing, Modal,
  Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, Vibration,
  View, useColorScheme,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import {
  AppData, Item, LIST_CARD_STYLES, LIST_COLORS, LIST_ICONS, ShopList, SortMode, SORT_LABELS,
  boughtTotal, detectUnit, emptyData, fmtBRL, fmtDate, fmtDateTime,
  groupItems, itemSuggestions, itemTotal, listCardStyleId, listColorHex, listIconId,
  listTotal, normalizeData, parseMoney, sortItems, uid,
} from './src/lib';
import * as FileSystem from 'expo-file-system/legacy';
import {
  Palette, THEME_LIST, ThemeChoice, ThemeId, greetingFor, loadThemeChoice,
  paletteFor, resolveTheme, saveThemeChoice,
} from './src/theme';
import { AnimatedGreeting, SceneryBackground } from './src/scenery';
import { LabelScannerScreen } from './src/scanner';
import { Icon, IconName, themeIconName } from './src/icons';
import {
  CloudUser, createEmail, deleteAuthUser, deleteCloudData, friendlyAuthError,
  loadCloudData, resetPassword, saveCloudData, signInEmail, signInWithGoogle,
  signOutAll, watchAuth,
} from './src/firebase';
import {
  CURRENT_APP_VERSION, UpdateGate, openAppSettings,
  prepareUpdateNotifications, registerUpdateBackgroundCheck,
  watchNotificationRegistration,
} from './src/appUpdate';
import { WhatsNewCard, markWhatsNewSeen, shouldShowWhatsNew } from './src/whatsNew';
import {
  AccentChoice, Appearance, CaptureSensitivity, DEFAULT_PREFS, Density,
  FontSize, Intensity, Prefs, UiAnimations, applyAccent, densityGap,
  fontScale, loadPrefs, savePrefs,
} from './src/prefs';

const LOCAL_KEY = 'lista-compras:data:v1';
const LOCAL_SAVED_KEY = 'lista-compras:data-saved-at:v1';
const EASE = Easing.bezier(0.22, 1, 0.36, 1);

// ---------- transição de tela sem fantasma ----------
// A versão antiga trocava o conteúdo e só DEPOIS (no efeito) zerava a
// opacidade: o primeiro quadro da tela nova aparecia cheio, sumia e
// voltava — o "fantasma" com textos misturados. Agora cada tela monta
// já com os valores iniciais certos (opacidade 0, deslocada para o
// lado de onde vem) e anima uma vez: avançar entra da direita, voltar
// entra da esquerda, sem piscada nem duplicação.
function ScreenFade({
  direction, reducedMotion, children,
}: {
  direction: 1 | -1; reducedMotion: boolean; children: React.ReactNode;
}) {
  const fade = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const slide = useRef(new Animated.Value(reducedMotion ? 0 : direction * 26)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const anim = Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 540, easing: EASE, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 0, duration: 640, easing: EASE, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [reducedMotion, fade, slide]);
  return (
    <Animated.View style={[styles.fill, { opacity: fade, transform: [{ translateX: slide }] }]}>
      {children}
    </Animated.View>
  );
}

// ---------- painel expansível sem saltinho ----------
// Causa do saltinho antigo: ao fechar, o painel era desmontado e o
// espaçamento (gap) da página sumia de uma vez, jogando o conteúdo
// de baixo para cima. Agora o painel NUNCA desmonta: a altura anima
// em pixels até 0 e fica lá, invisível e sem toque. Quem usa envolve
// controle+painel num bloco sem gap, com o respiro dentro da altura
// animada — assim nada salta ao expandir nem ao retrair.
function ExpandPanel({
  open, reducedMotion, children,
}: {
  open: boolean; reducedMotion: boolean; children: React.ReactNode;
}) {
  const [contentH, setContentH] = useState(0);
  const heightAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const openRef = useRef(open);
  openRef.current = open;
  const firstRef = useRef(true);

  useEffect(() => {
    // Primeira montagem já aberta: sem animar do zero.
    if (firstRef.current) {
      firstRef.current = false;
      if (open && contentH > 0) {
        heightAnim.setValue(contentH);
        opacityAnim.setValue(1);
        return;
      }
    }
    heightAnim.stopAnimation();
    opacityAnim.stopAnimation();
    const duration = reducedMotion ? 0 : 720;
    Animated.parallel([
      Animated.timing(heightAnim, {
        toValue: open ? contentH : 0, duration,
        easing: EASE, useNativeDriver: false,
      }),
      Animated.timing(opacityAnim, {
        toValue: open ? 1 : 0,
        duration: reducedMotion ? 0 : (open ? 600 : 520),
        easing: EASE, useNativeDriver: false,
      }),
    ]).start();
  }, [open, contentH, reducedMotion, heightAnim, opacityAnim]);

  return (
    <Animated.View
      style={{ height: heightAnim, opacity: opacityAnim, overflow: 'hidden' }}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
      {/* Conteúdo absoluto: mede a altura natural FORA do recorte.
          Medir dentro do contêiner colapsado (altura 0) deixava a
          altura medida em 0 e o painel nunca expandia (bug beta.4). */}
      <View
        style={{ position: 'absolute', top: 0, left: 0, right: 0 }}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - contentH) > 1) setContentH(h);
        }}>
        {children}
      </View>
    </Animated.View>
  );
}

// ---------- controle expansível: squircle + rótulo + setinha ----------
function TopControl({
  label, icon, badge, open, palette, reducedMotion, onPress,
}: {
  label: string; icon: IconName; badge?: number; open: boolean;
  palette: Palette; reducedMotion: boolean; onPress: () => void;
}) {
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    rot.stopAnimation();
    Animated.timing(rot, {
      toValue: open ? 1 : 0, duration: reducedMotion ? 0 : 720,
      easing: EASE, useNativeDriver: true,
    }).start();
  }, [open, reducedMotion, rot]);
  const rotate = rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}${badge ? `, ${badge}` : ''}${open ? ', aberto' : ', fechado'}`}
      style={({ pressed }) => [styles.topControl, {
        backgroundColor: palette.card, borderColor: open ? palette.accent : palette.line,
        opacity: pressed ? 0.82 : 1,
      }]}>
      <View style={[styles.squircle, { backgroundColor: palette.accent }]}>
        <Icon name={icon} color={palette.onAccent} size={21} />
        {!!badge && (
          <View style={[styles.badge, { backgroundColor: palette.gold, borderColor: palette.card }]}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.topLabel, { color: palette.ink }]} numberOfLines={1}>{label}</Text>
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Icon name="chevronDown" color={palette.mut} size={17} />
      </Animated.View>
    </Pressable>
  );
}


// ---------- personalização da lista (oculta até tocar) ----------
// Cor, ícone e efeito do cartão ficam escondidos: a tela de criar/
// editar lista abre limpa e só mostra as opções ao tocar no card
// "Personalizar esta lista" (expansão suave, sem saltinho).
function ListStylePicker({
  palette: p, color, icon, cardStyle, reducedMotion, onChange,
}: {
  palette: Palette; color: string; icon: string; cardStyle: string;
  reducedMotion: boolean;
  onChange: (patch: { color?: string; icon?: string; cardStyle?: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const rot = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    rot.stopAnimation();
    Animated.timing(rot, {
      toValue: open ? 1 : 0, duration: reducedMotion ? 0 : 720,
      easing: EASE, useNativeDriver: true,
    }).start();
  }, [open, reducedMotion, rot]);
  const rotate = rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const hex = LIST_COLORS.find((c) => c.id === color)?.hex ?? p.accent;
  const styleLabel = LIST_CARD_STYLES.find((s) => s.id === cardStyle)?.label ?? 'Simples';
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`Personalizar esta lista${open ? ', aberto' : ', fechado'}`}
        style={({ pressed }) => [styles.styleToggle, {
          backgroundColor: p.soft, borderColor: open ? p.accent : p.line,
          opacity: pressed ? 0.85 : 1,
        }]}>
        <View style={[styles.rowIcon, { backgroundColor: hex }]}>
          <Icon name={icon as IconName} color="#fff" size={20} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.prefTitle, { color: p.ink }]}>Personalizar esta lista</Text>
          <Text style={[styles.note, { color: p.mut }]}>
            Cor, ícone e efeito do cartão · {styleLabel}
          </Text>
        </View>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Icon name="chevronDown" color={p.mut} size={18} />
        </Animated.View>
      </Pressable>
      <ExpandPanel open={open} reducedMotion={reducedMotion}>
        <View style={{ gap: 12, paddingTop: 12 }}>
          <Text style={[styles.fieldLabel, { color: p.mut }]}>Cor da lista</Text>
          <View style={styles.styleRow}>
            {LIST_COLORS.map((c) => (
              <Pressable key={c.id} onPress={() => onChange({ color: c.id })}
                accessibilityRole="button"
                accessibilityLabel={`Cor ${c.label}${color === c.id ? ', selecionada' : ''}`}
                style={[styles.colorDot, {
                  backgroundColor: c.hex,
                  borderColor: color === c.id ? p.ink : 'transparent',
                }]}>
                {color === c.id && <Icon name="check" color="#fff" size={15} />}
              </Pressable>
            ))}
          </View>
          <Text style={[styles.fieldLabel, { color: p.mut }]}>Ícone da lista</Text>
          <View style={styles.styleRow}>
            {LIST_ICONS.map((ic) => (
              <Pressable key={ic.id} onPress={() => onChange({ icon: ic.id })}
                accessibilityRole="button"
                accessibilityLabel={`Ícone ${ic.label}${icon === ic.id ? ', selecionado' : ''}`}
                style={[styles.iconPick, {
                  backgroundColor: icon === ic.id ? hex : p.soft,
                  borderColor: icon === ic.id ? 'transparent' : p.line,
                }]}>
                <Icon name={ic.id as IconName} size={19}
                  color={icon === ic.id ? '#fff' : p.accentDark} />
              </Pressable>
            ))}
          </View>
          <Text style={[styles.fieldLabel, { color: p.mut }]}>
            Efeito do cartão na tela inicial
          </Text>
          <View style={styles.styleRow}>
            {LIST_CARD_STYLES.map((s) => (
              <Pressable key={s.id} onPress={() => onChange({ cardStyle: s.id })}
                accessibilityRole="button"
                accessibilityLabel={`Efeito ${s.label}${cardStyle === s.id ? ', selecionado' : ''}`}
                style={[styles.effectChip, {
                  backgroundColor: cardStyle === s.id ? hex : p.soft,
                  borderColor: cardStyle === s.id ? 'transparent' : p.line,
                }]}>
                <Icon name={s.id === 'confete' ? 'confetti' : s.id === 'brilho' ? 'sparkles' : 'palette'}
                  size={15} color={cardStyle === s.id ? '#fff' : p.accentDark} />
                <Text style={{
                  color: cardStyle === s.id ? '#fff' : p.ink,
                  fontWeight: '700', fontSize: 13,
                }}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.fieldLabel, { color: p.mut }]}>
            Prévia do cartão na tela inicial
          </Text>
          <View style={[styles.listCard, {
            backgroundColor: p.card, borderColor: `${hex}55`,
          }]}>
            <ListCardDecoration
              list={{
                id: 'previa', name: 'Prévia', items: [], createdAt: Date.now(),
                finishedAt: null, color, icon, cardStyle,
              }}
              reducedMotion={reducedMotion} />
            <View style={styles.row}>
              <View style={[styles.rowIcon, { backgroundColor: hex }]}>
                <Icon name={icon as IconName} color="#fff" size={21} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.listName, { color: p.ink }]}>Sua lista</Text>
                <Text style={[styles.note, { color: p.mut }]}>
                  É assim que o efeito aparece na tela inicial
                </Text>
              </View>
            </View>
          </View>
        </View>
      </ExpandPanel>
    </View>
  );
}

// Decoração do cartão da lista na home, conforme o efeito escolhido.
// TODOS os efeitos animam de verdade no cartão (beta.9: antes ondas,
// pontinhos e listras eram parados e as cores tão claras que o efeito
// parecia não aplicar; o brilho nem tinha âncora à esquerda).
// Discreto, atrás do conteúdo, sem atrapalhar a leitura; para com
// movimento reduzido/animações desligadas, ficando o padrão parado.
function ListCardDecoration({
  list, reducedMotion,
}: { list: ShopList; reducedMotion: boolean }) {
  const styleId = listCardStyleId(list);
  const hex = listColorHex(list);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    anim.stopAnimation();
    if (reducedMotion || styleId === 'nenhum') {
      anim.setValue(0.35);
      return;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(anim, {
        toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: 0, duration: 2400, easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [anim, reducedMotion, styleId]);

  if (styleId === 'nenhum') {
    return (
      <View pointerEvents="none" style={[styles.cardDeco, {
        backgroundColor: `${hex}26`, borderColor: `${hex}59`,
      }]} />
    );
  }
  if (styleId === 'ondas') {
    return (
      <View pointerEvents="none" style={styles.cardDecoWrap}>
        {[150, 112, 74].map((d, i) => (
          <Animated.View key={d} style={{
            position: 'absolute', right: -d / 3, bottom: -d / 2,
            width: d, height: d, borderRadius: d / 2,
            borderWidth: 12, borderColor: `${hex}45`,
            opacity: anim.interpolate({
              inputRange: [0, 1], outputRange: [0.45 + i * 0.18, 1 - i * 0.15],
            }),
            transform: [{ scale: anim.interpolate({
              inputRange: [0, 1], outputRange: [1, 1.14],
            }) }],
          }} />
        ))}
      </View>
    );
  }
  if (styleId === 'pontos') {
    return (
      <View pointerEvents="none" style={styles.cardDecoWrap}>
        {Array.from({ length: 24 }).map((_, i) => (
          <Animated.View key={i} style={{
            position: 'absolute',
            right: 12 + (i % 8) * 18, top: 10 + Math.floor(i / 8) * 20,
            width: 7, height: 7, borderRadius: 4, backgroundColor: `${hex}66`,
            opacity: anim.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: i % 2 ? [0.35, 1, 0.35] : [1, 0.35, 1],
            }),
            transform: [{ scale: anim.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: i % 2 ? [0.8, 1.25, 0.8] : [1.25, 0.8, 1.25],
            }) }],
          }} />
        ))}
      </View>
    );
  }
  if (styleId === 'listras') {
    return (
      <View pointerEvents="none" style={styles.cardDecoWrap}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Animated.View key={i} style={{
            position: 'absolute', right: -24 + i * 26, top: -40,
            width: 12, height: 220, backgroundColor: `${hex}40`,
            transform: [
              { rotate: '24deg' },
              { translateX: anim.interpolate({
                inputRange: [0, 1], outputRange: [0, -26],
              }) },
            ],
          }} />
        ))}
      </View>
    );
  }
  if (styleId === 'confete') {
    const pieces = [
      { right: 22, top: 14, c: '#f2b705', r: '24deg' },
      { right: 58, top: 30, c: hex, r: '-18deg' },
      { right: 96, top: 12, c: '#42a5f5', r: '40deg' },
      { right: 134, top: 34, c: '#66bb6a', r: '12deg' },
      { right: 38, bottom: 16, c: '#ec6aa8', r: '-30deg' },
      { right: 82, bottom: 26, c: '#66bb6a', r: '15deg' },
      { right: 122, bottom: 12, c: '#f2b705', r: '-12deg' },
    ] as const;
    return (
      <View pointerEvents="none" style={styles.cardDecoWrap}>
        {pieces.map((pc, i) => (
          <Animated.View key={i} style={{
            position: 'absolute', right: pc.right,
            ...('top' in pc ? { top: pc.top } : { bottom: (pc as any).bottom }),
            width: 11, height: 6, borderRadius: 2, backgroundColor: pc.c,
            opacity: anim.interpolate({
              inputRange: [0, 0.5, 1], outputRange: [0.55, 1, 0.55],
            }),
            transform: [
              { rotate: pc.r },
              { translateY: anim.interpolate({
                inputRange: [0, 1], outputRange: [0, i % 2 ? 8 : -8],
              }) },
            ],
          }} />
        ))}
      </View>
    );
  }
  // brilho: faixa suave atravessando o cartão, bem devagar.
  // left: 0 é a âncora que faltava (sem ela a faixa nascia fora do
  // cartão e o efeito parecia não aplicar).
  return (
    <View pointerEvents="none" style={styles.cardDecoWrap}>
      <Animated.View style={{
        position: 'absolute', left: 0, top: -40, bottom: -40, width: 110,
        backgroundColor: `${hex}4d`,
        opacity: anim.interpolate({
          inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0],
        }),
        transform: [
          { rotate: '18deg' },
          { translateX: anim.interpolate({
            inputRange: [0, 1], outputRange: [-160, 460],
          }) },
        ],
      }} />
    </View>
  );
}

// ---------- peças pequenas e consistentes ----------
function BetaBadge({ palette }: { palette: Palette }) {
  return (
    <View style={[styles.beta, { backgroundColor: palette.gold }]}>
      <Text style={styles.betaText}>BETA {CURRENT_APP_VERSION.replace('0.1.0-','')}</Text>
    </View>
  );
}

function Field({
  label, palette, children, style,
}: {
  label: string; palette: Palette; children: React.ReactNode; style?: object;
}) {
  return (
    <View style={[styles.field, style]}>
      <Text style={[styles.fieldLabel, { color: palette.mut }]}>{label}</Text>
      {children}
    </View>
  );
}

function QtyStepper({
  qty, palette, onChange,
}: { qty: number; palette: Palette; onChange: (q: number) => void }) {
  return (
    <View style={[styles.qtyBox, { borderColor: palette.line, backgroundColor: palette.card }]}>
      <Pressable
        accessibilityLabel="Diminuir quantidade"
        style={({ pressed }) => [styles.qtyBtn, { opacity: pressed ? 0.6 : 1 }]}
        onPress={() => onChange(Math.max(1, qty - 1))}>
        <Text style={[styles.qtySign, { color: palette.ink }]}>−</Text>
      </Pressable>
      <Text style={[styles.qtyValue, { color: palette.ink }]}>{qty}</Text>
      <Pressable
        accessibilityLabel="Aumentar quantidade"
        style={({ pressed }) => [styles.qtyBtn, { opacity: pressed ? 0.6 : 1 }]}
        onPress={() => onChange(qty + 1)}>
        <Text style={[styles.qtySign, { color: palette.ink }]}>+</Text>
      </Pressable>
    </View>
  );
}

function IconButton({
  icon, label, color, bg, onPress,
}: {
  icon: IconName; label: string; color: string; bg: string; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: bg, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} color={color} size={19} />
    </Pressable>
  );
}

function BackButton({ palette, onPress }: { palette: Palette; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      style={({ pressed }) => [styles.backBtn, {
        backgroundColor: palette.card, borderColor: palette.line,
        opacity: pressed ? 0.75 : 1,
      }]}>
      <Icon name="back" color={palette.ink} size={20} />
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
            <Pressable
              style={({ pressed }) => [styles.ghostBtn, {
                borderColor: palette.line, opacity: pressed ? 0.75 : 1,
              }]}
              onPress={onCancel}>
              <Text style={{ color: palette.mut, fontWeight: '700' }}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.primary, styles.flex, {
                backgroundColor: danger ? palette.danger : palette.accent,
                opacity: pressed ? 0.85 : 1,
              }]}
              onPress={onConfirm}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

type SettingsPage = 'menu' | 'perfil' | 'personalizacao' | 'info';

export default function App() {
  const systemDark = useColorScheme() === 'dark';
  const [choice, setChoice] = useState<ThemeChoice>('automatico');
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [today, setToday] = useState(() => new Date());
  const theme = resolveTheme(choice, today);
  const dark = prefs.appearance === 'sistema' ? systemDark : prefs.appearance === 'escuro';
  const p = applyAccent(paletteFor(theme, dark), prefs.accent, dark);
  const [systemReduced, setSystemReduced] = useState(false);
  const reducedMotion = systemReduced || prefs.uiAnimations !== 'completas';
  const scale = fontScale(prefs.fontSize);
  const gap = densityGap(prefs.density);

  const [user, setUser] = useState<CloudUser | null | undefined>(undefined);
  const [data, setData] = useState<AppData>(emptyData());
  const [loaded, setLoaded] = useState(false);
  const [openListId, setOpenListId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'finalizadas' | null>(null);
  const [scanner, setScanner] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPage | null>(null);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const userRef = useRef(user);
  userRef.current = user;

  useEffect(() => { loadThemeChoice().then(setChoice).catch(() => {}); }, []);
  useEffect(() => { loadPrefs().then(setPrefs).catch(() => {}); }, []);
  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...patch };
      savePrefs(next).catch(() => {});
      return next;
    });
  }, []);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSystemReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged', (v: boolean) => setSystemReduced(v));
    const tick = () => setToday(new Date());
    const iv = setInterval(tick, 30_000);
    const appSub = AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    return () => { clearInterval(iv); sub.remove(); appSub.remove(); };
  }, []);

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
        await saveCloudData(u.uid, dataRef.current, {
          name: u.displayName ?? '', email: u.email ?? '',
        }).catch(() => {});
      }
    } catch {}
  }), []);

  useEffect(() => {
    prepareUpdateNotifications().catch(() => {});
    watchNotificationRegistration();
    registerUpdateBackgroundCheck().catch(() => {});
  }, []);
  useEffect(() => {
    if (!updateBusy && user) {
      shouldShowWhatsNew().then((v) => { if (v) setShowWhatsNew(true); }).catch(() => {});
    }
  }, [updateBusy, user]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (scanner) { setScanner(false); return true; }
      if (settingsPage && settingsPage !== 'menu') { setSettingsPage('menu'); return true; }
      if (settingsPage) { setSettingsPage(null); return true; }
      if (openListId) { setOpenListId(null); return true; }
      if (panel) { setPanel(null); return true; }
      return false;
    });
    return () => sub.remove();
  }, [scanner, settingsPage, openListId, panel]);

  const openList = data.lists.find((l) => l.id === openListId) ?? null;
  const updateList = (id: string, fn: (l: ShopList) => ShopList) =>
    persist({ ...data, lists: data.lists.map((l) => (l.id === id ? fn(l) : l)) });

  // Profundidade de cada tela para saber se está avançando ou voltando.
  // HOTFIX beta.6: estes hooks precisam ficar ANTES do retorno de
  // carregamento. Na beta.5 eles ficavam depois: no primeiro quadro
  // (carregando) o React contava menos hooks e, ao terminar de
  // carregar, quebrava com "Rendered more hooks than during the
  // previous render" — o app fechava antes de abrir.
  const depth = !user ? 0
    : scanner && openList ? 3
      : settingsPage ? (settingsPage === 'menu' ? 1 : 2)
        : openList ? 1 : 0;
  const prevDepthRef = useRef(depth);
  const direction: 1 | -1 = depth >= prevDepthRef.current ? 1 : -1;
  useEffect(() => { prevDepthRef.current = depth; }, [depth]);

  if (user === undefined || !loaded) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: p.bg }]}>
        {prefs.scenery && (
          <SceneryBackground theme={theme} dark={dark}
            reducedMotion={reducedMotion || !prefs.sceneryAnimation} />
        )}
        <View style={[styles.logoSquircle, { backgroundColor: p.accent }]}>
          <Icon name="basket" color={p.onAccent} size={44} />
        </View>
        <Text style={[styles.h1, { color: p.ink }]}>Lista de Compras</Text>
        <BetaBadge palette={p} />
      </View>
    );
  }

  const screenKey = !user ? 'login'
    : scanner && openList ? 'scanner'
      : settingsPage ? `config-${settingsPage}`
        : openList ? `lista-${openList.id}` : 'home';
  return (
    <View style={[styles.fill, { backgroundColor: p.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {prefs.backgroundPhotoUri ? (
        <View style={[styles.fill, styles.sceneryWrap]} pointerEvents="none">
          <Image source={{ uri: prefs.backgroundPhotoUri }}
            style={styles.fill} resizeMode="cover" />
          <View style={[styles.fill, styles.sceneryWrap, {
            backgroundColor: dark ? 'rgba(8,20,14,0.78)' : 'rgba(243,246,239,0.82)',
          }]} />
        </View>
      ) : prefs.scenery && (
        <View style={[styles.fill, styles.sceneryWrap, {
          opacity: prefs.sceneryIntensity === 'suave' ? 0.5
            : prefs.sceneryIntensity === 'viva' ? 1 : 0.82,
        }]} pointerEvents="none">
          <SceneryBackground theme={theme} dark={dark}
            reducedMotion={reducedMotion || !prefs.sceneryAnimation} />
        </View>
      )}
      <ScreenFade key={screenKey} direction={direction} reducedMotion={reducedMotion}>
        {!user ? (
          <LoginScreen palette={p} />
        ) : scanner && openList ? (
          <LabelScannerScreen
            palette={p}
            autoCapture={prefs.autoCapture}
            sensitivity={prefs.captureSensitivity}
            vibration={prefs.vibration}
            onClose={() => setScanner(false)}
            onAdd={(item) => updateList(openList.id, (l) => ({ ...l, items: [...l.items, item] }))}
          />
        ) : settingsPage ? (
          <SettingsScreen
            palette={p} user={user} page={settingsPage} setPage={setSettingsPage}
            theme={theme} choice={choice} prefs={prefs} reducedMotion={reducedMotion}
            scale={scale} gap={gap}
            onChoice={(c) => { setChoice(c); saveThemeChoice(c).catch(() => {}); }}
            onPrefs={updatePrefs}
            onBack={() => setSettingsPage(null)}
            onShowWhatsNew={() => setShowWhatsNew(true)}
            onDeleted={() => { persist(emptyData()); setSettingsPage(null); }}
          />
        ) : openList ? (
          <ListScreen
            palette={p} list={openList} data={data} reducedMotion={reducedMotion}
            prefs={prefs} scale={scale} gap={gap}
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
            palette={p} theme={theme} data={data} panel={panel}
            reducedMotion={reducedMotion} prefs={prefs} scale={scale} gap={gap}
            setPanel={setPanel}
            onOpenList={setOpenListId}
            user={user}
            onProfile={() => setSettingsPage('perfil')}
            onSettings={() => setSettingsPage('menu')}
            persist={persist}
          />
        )}
      </ScreenFade>
      {!!user && <UpdateGate dark={dark} onBusyChange={setUpdateBusy} />}
      {!!user && showWhatsNew && !updateBusy && (
        <View style={styles.modalDim}>
          <WhatsNewCard dark={dark} onClose={() => {
            markWhatsNewSeen().catch(() => {}); setShowWhatsNew(false);
          }} />
        </View>
      )}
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
  const inputStyle = [styles.input, {
    color: p.ink, borderColor: p.line, backgroundColor: p.card,
  }];
  return (
    <ScrollView contentContainerStyle={[styles.page, styles.centerPage]}
      keyboardShouldPersistTaps="handled">
      <View style={[styles.logoSquircle, { backgroundColor: p.accent }]}>
        <Icon name="basket" color={p.onAccent} size={44} />
      </View>
      <View style={styles.titleBlock}>
        <Text style={[styles.h1, styles.centerText, { color: p.ink }]}>Lista de Compras</Text>
        <View style={styles.centerRow}><BetaBadge palette={p} /></View>
        <Text style={[styles.note, styles.centerText, { color: p.mut }]}>
          Versão beta, em testes, até chegarmos na versão estável.
          Entre com a mesma conta dos outros aplicativos e suas listas
          ficam salvas na nuvem.
        </Text>
      </View>

      <View style={[styles.panel, styles.full, { backgroundColor: p.card, borderColor: p.line }]}>
        <Pressable disabled={busy}
          style={({ pressed }) => [styles.googleBtn, {
            borderColor: p.line, opacity: pressed || busy ? 0.75 : 1,
          }]}
          onPress={() => run(signInWithGoogle)}>
          <Icon name="google" color={p.ink} size={21} />
          <Text style={{ color: p.ink, fontWeight: '800', fontSize: 15.5 }}>
            {busy ? 'Entrando…' : 'Continuar com Google'}
          </Text>
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={[styles.divider, { backgroundColor: p.line }]} />
          <Text style={[styles.dividerText, { color: p.mut }]}>ou com e-mail e senha</Text>
          <View style={[styles.divider, { backgroundColor: p.line }]} />
        </View>

        {mode === 'criar' && (
          <Field label="Seu nome" palette={p}>
            <TextInput value={name} onChangeText={setName} placeholder="Como quer ser chamado"
              placeholderTextColor={p.mut} autoCapitalize="words" style={inputStyle} />
          </Field>
        )}
        <Field label="E-mail" palette={p}>
          <TextInput value={email} onChangeText={setEmail} placeholder="seu@email.com"
            placeholderTextColor={p.mut} keyboardType="email-address"
            autoCapitalize="none" autoCorrect={false} style={inputStyle} />
        </Field>
        <Field label="Senha" palette={p}>
          <TextInput value={password} onChangeText={setPassword} placeholder="Sua senha"
            placeholderTextColor={p.mut} secureTextEntry style={inputStyle} />
        </Field>

        {!!msg && <Text style={[styles.note, styles.centerText, { color: p.danger }]}>{msg}</Text>}

        <Pressable disabled={busy}
          style={({ pressed }) => [styles.primary, styles.full, {
            backgroundColor: p.accent, opacity: pressed || busy ? 0.8 : 1,
          }]}
          onPress={() => run(() => mode === 'criar'
            ? createEmail(name, email.trim(), password)
            : signInEmail(email.trim(), password))}>
          <Text style={{ color: p.onAccent, fontWeight: '800', fontSize: 15.5 }}>
            {mode === 'criar' ? 'Criar conta' : 'Entrar'}
          </Text>
        </Pressable>

        <View style={styles.linkRow}>
          <Pressable style={styles.linkBtn}
            onPress={() => setMode(mode === 'criar' ? 'entrar' : 'criar')}>
            <Text style={{ color: p.accent, fontWeight: '700' }}>
              {mode === 'criar' ? 'Já tenho conta' : 'Criar conta nova'}
            </Text>
          </Pressable>
          <Pressable style={styles.linkBtn} onPress={() => {
            if (!email.trim()) { setMsg('Digite seu e-mail acima para recuperar a senha.'); return; }
            run(async () => {
              await resetPassword(email.trim());
              setMsg('Enviamos um e-mail para você redefinir a senha.');
            });
          }}>
            <Text style={{ color: p.accent, fontWeight: '700' }}>Esqueci a senha</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

// ---------- tela inicial ----------
function HomeScreen({
  palette: p, theme, data, panel, reducedMotion, prefs, scale, gap,
  setPanel, onOpenList, user, onProfile, onSettings, persist,
}: {
  palette: Palette; theme: ThemeId; data: AppData;
  panel: 'finalizadas' | null; reducedMotion: boolean;
  prefs: Prefs; scale: number; gap: number;
  setPanel: (v: 'finalizadas' | null) => void;
  onOpenList: (id: string) => void;
  user: CloudUser; onProfile: () => void;
  onSettings: () => void; persist: (d: AppData) => void;
}) {
  const [photoOk, setPhotoOk] = useState(true);
  const initials = (user.displayName || user.email || '?')
    .trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('verde');
  const [newIcon, setNewIcon] = useState('basket');
  const [newCardStyle, setNewCardStyle] = useState('nenhum');
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ShopList | null>(null);
  const openAll = data.lists.filter((l) => !l.finishedAt);
  const open = openAll.filter((l) =>
    l.name.toLowerCase().includes(search.trim().toLowerCase()));
  const finished = data.lists.filter((l) => l.finishedAt)
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  const totalOpen = openAll.reduce((s, l) => s + listTotal(l), 0);
  const toggleFinished = () => setPanel(panel === 'finalizadas' ? null : 'finalizadas');
  const createList = () => {
    const name = newName.trim(); if (!name) return;
    const list: ShopList = {
      id: uid(), name, items: [], createdAt: Date.now(), finishedAt: null,
      color: newColor, icon: newIcon, cardStyle: newCardStyle,
    };
    persist({ ...data, lists: [list, ...data.lists] });
    setNewName(''); onOpenList(list.id);
  };

  return (
    <ScrollView contentContainerStyle={[styles.page, { gap }]} keyboardShouldPersistTaps="handled">
      {/* cabeçalho: título à esquerda, engrenagem de configurações à direita */}
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <Text style={[styles.h1, { color: p.ink, fontSize: 25 * scale }]}>Minhas listas</Text>
            <BetaBadge palette={p} />
          </View>
          <Text style={[styles.note, { color: p.mut }]}>
            {openAll.length} {openAll.length === 1 ? 'lista aberta' : 'listas abertas'}
            {' · '}total {fmtBRL(totalOpen)}
          </Text>
        </View>
        {/* Círculo com a foto da conta: só aqui na página principal.
            Nas Configurações ele não aparece (já há Perfil e conta). */}
        <Pressable
          onPress={onProfile}
          accessibilityRole="button"
          accessibilityLabel="Perfil e conta"
          style={({ pressed }) => [styles.avatarCircle, {
            backgroundColor: p.accent, borderColor: p.line,
            opacity: pressed ? 0.8 : 1,
          }]}>
          {user.photoURL && photoOk ? (
            <Image source={{ uri: user.photoURL }} style={styles.avatarPhoto}
              onError={() => setPhotoOk(false)} />
          ) : (
            <Text style={{ color: p.onAccent, fontWeight: '900', fontSize: 16 }}>
              {initials}
            </Text>
          )}
        </Pressable>
        <Pressable
          onPress={onSettings}
          accessibilityRole="button"
          accessibilityLabel="Configurações"
          style={({ pressed }) => [styles.backBtn, {
            backgroundColor: p.card, borderColor: p.line, opacity: pressed ? 0.75 : 1,
          }]}>
          <Icon name="gear" color={p.ink} size={23} />
        </Pressable>
      </View>

      <View style={styles.greetingRow}>
        <Icon name={themeIconName(theme)} color={p.accent} size={18} />
        <AnimatedGreeting text={greetingFor(theme)} color={p.ink} animated={prefs.greetingAnimation} />
        <Text style={[styles.note, { color: p.mut }]} numberOfLines={1}>
          · Tema {THEME_LIST.find((t) => t.id === theme)?.name ?? ''} ativo
        </Text>
      </View>

      {/* Finalizadas: controle único, painel logo abaixo sem saltinho.
          A escolha de tema mora em Configurações > Personalização. */}
      <View>
        <TopControl label="Finalizadas" icon="checkCircle" badge={finished.length}
          open={panel === 'finalizadas'} palette={p} reducedMotion={reducedMotion}
          onPress={toggleFinished} />
      <ExpandPanel open={panel === 'finalizadas'} reducedMotion={reducedMotion}>
        <View style={[styles.panel, styles.panelBelow, { backgroundColor: p.card, borderColor: p.line }]}>
          <Text style={[styles.section, { color: p.ink }]}>Compras finalizadas</Text>
          {finished.length === 0 ? (
            <Text style={[styles.note, { color: p.mut }]}>
              Nenhuma compra finalizada ainda.
            </Text>
          ) : (
            <>
              {(() => {
                const last = finished.slice(0, 5);
                const avg = last.reduce((s, l) => s + listTotal(l), 0) / last.length;
                const diff = finished.length > 1
                  ? listTotal(finished[0]) - listTotal(finished[1]) : null;
                return (
                  <View style={[styles.summaryStrip, { backgroundColor: p.soft }]}>
                    <Icon name="history" color={p.accentDark} size={20} />
                    <Text style={[styles.note, styles.flex, { color: p.ink }]}>
                      Últimas {last.length} {last.length === 1 ? 'compra' : 'compras'}:
                      média de {fmtBRL(avg)}
                      {diff != null
                        ? ` · a última foi ${diff >= 0 ? '+' : '−'}${fmtBRL(Math.abs(diff))} em relação à anterior`
                        : ''}
                    </Text>
                  </View>
                );
              })()}
              {finished.map((l, idx) => (
                <Pressable key={l.id} onPress={() => onOpenList(l.id)}
                  style={({ pressed }) => [styles.finishedRow, {
                    borderColor: p.line, borderTopWidth: idx === 0 ? 0 : 1,
                    opacity: pressed ? 0.75 : 1,
                  }]}>
                  <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
                    <Icon name="checkCircle" color={p.accentDark} size={20} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.listName, { color: p.ink }]} numberOfLines={1}>{l.name}</Text>
                    <Text style={[styles.note, { color: p.mut }]}>
                      {l.items.length} itens · {l.finishedAt ? fmtDateTime(l.finishedAt) : ''}
                    </Text>
                  </View>
                  <Text style={[styles.listTotal, { color: p.accentDark }]}>{fmtBRL(listTotal(l))}</Text>
                  <Icon name="chevronRight" color={p.mut} size={18} />
                </Pressable>
              ))}
            </>
          )}
        </View>
        </ExpandPanel>
      </View>

      {/* nova lista: uma ação principal, bem separada do resto */}
      <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
        <Text style={[styles.section, { color: p.ink }]}>Nova lista de compras</Text>
        <View style={styles.row}>
          <TextInput value={newName} onChangeText={setNewName}
            placeholder="Ex.: Mercado do mês" placeholderTextColor={p.mut}
            style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]}
            returnKeyType="done" onSubmitEditing={createList} />
          <Pressable
            onPress={createList}
            accessibilityRole="button" accessibilityLabel="Criar lista"
            style={({ pressed }) => [styles.primary, styles.createBtn, {
              backgroundColor: p.accent, opacity: pressed ? 0.85 : 1,
            }]}>
            <Icon name="plus" color={p.onAccent} size={19} />
            <Text style={{ color: p.onAccent, fontWeight: '800' }}>Criar</Text>
          </Pressable>
        </View>
        <ListStylePicker palette={p} color={newColor} icon={newIcon}
          cardStyle={newCardStyle} reducedMotion={reducedMotion}
          onChange={(patch) => {
            if (patch.color) setNewColor(patch.color);
            if (patch.icon) setNewIcon(patch.icon);
            if (patch.cardStyle) setNewCardStyle(patch.cardStyle);
          }} />
      </View>

      {openAll.length > 1 && (
        <View style={[styles.searchBox, { backgroundColor: p.card, borderColor: p.line }]}>
          <Icon name="search" color={p.mut} size={19} />
          <TextInput value={search} onChangeText={setSearch}
            placeholder="Buscar lista…" placeholderTextColor={p.mut}
            style={[styles.searchInput, { color: p.ink }]} returnKeyType="search" />
          {!!search && (
            <Pressable onPress={() => setSearch('')} accessibilityLabel="Limpar busca"
              style={styles.clearBtn}>
              <Icon name="close" color={p.mut} size={17} />
            </Pressable>
          )}
        </View>
      )}

      <Text style={[styles.sectionLabel, { color: p.mut }]}>
        {search.trim() ? 'RESULTADO DA BUSCA' : 'SUAS LISTAS'}
      </Text>

      {open.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: p.card, borderColor: p.line }]}>
          <View style={[styles.emptyIcon, { backgroundColor: p.soft }]}>
            <Icon name={search.trim() ? 'search' : 'basket'} color={p.accentDark} size={28} />
          </View>
          <Text style={[styles.note, styles.centerText, { color: p.mut }]}>
            {search.trim()
              ? `Nenhuma lista com “${search.trim()}”.`
              : 'Nenhuma lista aberta. Crie a primeira acima.'}
          </Text>
        </View>
      ) : open.map((l) => {
        const bought = l.items.filter((i) => i.bought).length;
        return (
          <Pressable key={l.id} onPress={() => onOpenList(l.id)}
            style={({ pressed }) => [styles.listCard, {
              backgroundColor: p.card,
              borderColor: `${listColorHex(l)}55`, opacity: pressed ? 0.88 : 1,
            }]}>
            <ListCardDecoration list={l} reducedMotion={reducedMotion} />
            <View style={styles.row}>
              <View style={[styles.rowIcon, { backgroundColor: listColorHex(l) }]}>
                <Icon name={listIconId(l) as IconName} color="#fff" size={21} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.listName, { color: p.ink }]} numberOfLines={1}>{l.name}</Text>
                <Text style={[styles.note, { color: p.mut }]}>
                  {l.items.length} {l.items.length === 1 ? 'item' : 'itens'}
                  {bought > 0 ? ` · ${bought} no carrinho` : ''}
                </Text>
              </View>
              <View style={styles.totalBlock}>
                <Text style={[styles.listTotal, { color: p.ink }]}>{fmtBRL(listTotal(l))}</Text>
                <Text style={[styles.totalCaption, { color: p.mut }]}>total</Text>
              </View>
              <Icon name="chevronRight" color={p.mut} size={19} />
            </View>
            <View style={[styles.cardFooter, { borderColor: p.line }]}>
              <View style={styles.footerDate}>
                <Icon name="calendar" color={p.mut} size={15} />
                <Text style={[styles.note, { color: p.mut }]}>{fmtDate(l.createdAt)}</Text>
              </View>
              <Pressable
                onPress={() => setConfirmDelete(l)}
                accessibilityRole="button" accessibilityLabel={`Apagar lista ${l.name}`}
                style={({ pressed }) => [styles.deleteBtn, { opacity: pressed ? 0.65 : 1 }]}>
                <Icon name="trash" color={p.mut} size={16} />
                <Text style={{ color: p.mut, fontWeight: '600', fontSize: 13 }}>Apagar</Text>
              </Pressable>
            </View>
          </Pressable>
        );
      })}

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
  palette: p, list, data, reducedMotion, prefs, scale, gap,
  onBack, onChange, onDelete, onScanner,
}: {
  palette: Palette; list: ShopList; data: AppData; reducedMotion: boolean;
  prefs: Prefs; scale: number; gap: number;
  onBack: () => void;
  onChange: (fn: (l: ShopList) => ShopList) => void;
  onDelete: () => void; onScanner: () => void;
}) {
  const readOnly = !!list.finishedAt;
  const [sort, setSort] = useState<SortMode>(prefs.defaultSort);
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
  const groups = useMemo(
    () => (prefs.groupCategories ? groupItems(list.items, sort) : null),
    [list.items, sort, prefs.groupCategories]);
  // Som carregado só ao marcar o primeiro item: o módulo nativo de
  // áudio não entra no caminho de abertura do app (hotfix beta.6).
  const popPlayerRef = useRef<any>(null);
  const playPop = () => {
    if (!prefs.markSound) return;
    try {
      if (!popPlayerRef.current) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { createAudioPlayer } = require('expo-audio');
        popPlayerRef.current = createAudioPlayer(require('./assets/pop.wav'));
      }
      popPlayerRef.current.seekTo(0);
      popPlayerRef.current.play();
    } catch {}
  };
  const suggestions = useMemo(
    () => (editing || !prefs.suggestions ? [] : itemSuggestions(data, name)),
    [data, name, editing, prefs.suggestions]);
  const boughtCount = list.items.filter((i) => i.bought).length;
  const progress = list.items.length ? boughtCount / list.items.length : 0;
  const progressAnim = useRef(new Animated.Value(progress)).current;
  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progress, duration: reducedMotion ? 0 : 820,
      easing: EASE, useNativeDriver: false,
    }).start();
  }, [progress, reducedMotion, progressAnim]);

  const clearForm = () => {
    setEditing(null); setName(''); setPriceText('');
    setQty(1); setSizeText(''); setUnitText('');
  };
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
    } else {
      onChange((l) => ({
        ...l,
        items: [...l.items, {
          id: uid(), name: n, price, qty, size, unit,
          bought: false, createdAt: Date.now(),
        }],
      }));
    }
    clearForm();
  };
  const inputStyle = [styles.input, { color: p.ink, borderColor: p.line }];

  const renderItem = (i: Item) => (
        <View key={i.id}
          style={[styles.itemCard, { backgroundColor: p.card, borderColor: p.line }]}>
          <Pressable
            disabled={readOnly}
            onPress={() => {
              if (!i.bought) playPop();
              if (prefs.vibration) Vibration.vibrate(25);
              onChange((l) => ({
                ...l, items: l.items.map((x) => x.id === i.id ? { ...x, bought: !x.bought } : x),
              }));
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: i.bought }}
            accessibilityLabel={`${i.name}${i.bought ? ', no carrinho' : ''}`}
            style={({ pressed }) => [styles.checkBox, {
              borderColor: p.accent,
              backgroundColor: i.bought ? p.accent : 'transparent',
              opacity: pressed ? 0.75 : 1,
            }]}>
            {i.bought && <Icon name="check" color={p.onAccent} size={18} />}
          </Pressable>
          <View style={styles.flex}>
            <Text style={[styles.listName, {
              color: p.ink,
              textDecorationLine: i.bought ? 'line-through' : 'none',
              opacity: i.bought ? 0.55 : 1,
            }]} numberOfLines={2}>{i.name}</Text>
            <Text style={[styles.note, { color: p.mut }]}>
              {fmtBRL(i.price)} × {i.qty}
              {i.size ? ` · ${i.size} ${i.unit}` : ` · ${i.unit}`}
            </Text>
          </View>
          <View style={styles.itemSide}>
            <Text style={[styles.listTotal, { color: p.ink }]}>{fmtBRL(itemTotal(i))}</Text>
            {!readOnly && (
              <View style={styles.itemActions}>
                <IconButton icon="pencil" label={`Editar ${i.name}`}
                  color={p.accentDark} bg={p.soft}
                  onPress={() => {
                    setEditing(i); setName(i.name);
                    setPriceText(i.price.toFixed(2).replace('.', ','));
                    setQty(i.qty); setSizeText(i.size); setUnitText(i.unit);
                  }} />
                <IconButton icon="trash" label={`Apagar ${i.name}`}
                  color={p.danger} bg={p.goldSoft}
                  onPress={() => onChange((l) => ({
                    ...l, items: l.items.filter((x) => x.id !== i.id),
                  }))} />
              </View>
            )}
          </View>
        </View>
  );

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 128, gap }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <BackButton palette={p} onPress={onBack} />
          <View style={styles.flex}>
            {renaming && !readOnly ? (
              <View style={{ gap: 10 }}>
              <View style={styles.row}>
                <TextInput value={listName} onChangeText={setListName} autoFocus
                  style={[styles.input, styles.flex, {
                    color: p.ink, borderColor: p.line, backgroundColor: p.card,
                  }]} />
                <Pressable
                  style={({ pressed }) => [styles.primary, {
                    backgroundColor: p.accent, opacity: pressed ? 0.85 : 1,
                  }]}
                  onPress={() => {
                    if (listName.trim()) onChange((l) => ({ ...l, name: listName.trim() }));
                    setRenaming(false);
                  }}>
                  <Text style={{ color: p.onAccent, fontWeight: '800' }}>Salvar</Text>
                </Pressable>
              </View>
              <ListStylePicker palette={p}
                color={list.color ?? 'verde'} icon={listIconId(list)}
                cardStyle={listCardStyleId(list)} reducedMotion={reducedMotion}
                onChange={(patch) => onChange((l) => ({ ...l, ...patch }))} />
              </View>
            ) : (
              <Pressable disabled={readOnly}
                onPress={() => { setListName(list.name); setRenaming(true); }}>
                <View style={styles.titleRow}>
                  <View style={[styles.rowIcon, { backgroundColor: listColorHex(list) }]}>
                    <Icon name={listIconId(list) as IconName} color="#fff" size={21} />
                  </View>
                  <Text style={[styles.h1, styles.flex, { color: p.ink, fontSize: 25 * scale }]} numberOfLines={1}>
                    {list.name}
                  </Text>
                  <BetaBadge palette={p} />
                </View>
                <Text style={[styles.note, { color: p.mut }]}>
                  {readOnly
                    ? `Finalizada em ${list.finishedAt ? fmtDateTime(list.finishedAt) : ''} · somente leitura`
                    : 'Toque no nome para renomear e personalizar'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* andamento da compra, num bloco só */}
        <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
              <Icon name="cart" color={p.accentDark} size={20} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.listName, { color: p.ink }]}>
                {boughtCount} de {list.items.length} {list.items.length === 1 ? 'item' : 'itens'} no carrinho
              </Text>
              <Text style={[styles.note, { color: p.mut }]}>
                {list.items.length === 0
                  ? 'Adicione o primeiro item abaixo.'
                  : boughtCount === list.items.length
                    ? 'Tudo no carrinho. É só finalizar.'
                    : 'Marque cada item conforme pegar na prateleira.'}
              </Text>
            </View>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: p.soft }]}>
            <Animated.View style={[styles.progressFill, {
              backgroundColor: p.accent,
              width: progressAnim.interpolate({
                inputRange: [0, 1], outputRange: ['0%', '100%'],
              }),
            }]} />
          </View>
        </View>

        {!readOnly && (
          <>
            <Pressable
              onPress={onScanner}
              accessibilityRole="button" accessibilityLabel="Escanear etiqueta"
              style={({ pressed }) => [styles.scanBtn, {
                backgroundColor: p.accent, opacity: pressed ? 0.88 : 1,
              }]}>
              <View style={styles.scanIcon}>
                <Icon name="tag" color={p.onAccent} size={24} />
              </View>
              <View style={styles.flex}>
                <Text style={{ color: p.onAccent, fontWeight: '800', fontSize: 16 }}>
                  Escanear etiqueta
                </Text>
                <Text style={{ color: p.onAccent, fontSize: 13, opacity: 0.88 }}>
                  {prefs.autoCapture
                    ? 'Aponte: ele identifica, captura e repete sozinho'
                    : 'Aponte para a etiqueta da prateleira e confira'}
                </Text>
              </View>
              <Icon name="chevronRight" color={p.onAccent} size={20} />
            </Pressable>

            <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
              <View style={styles.row}>
                <Icon name={editing ? 'pencil' : 'plus'} color={p.accentDark} size={19} />
                <Text style={[styles.section, styles.flex, { color: p.ink }]}>
                  {editing ? 'Editar item' : 'Adicionar item'}
                </Text>
                {editing && (
                  <Pressable onPress={clearForm} style={styles.linkBtn}>
                    <Text style={{ color: p.mut, fontWeight: '700' }}>Cancelar</Text>
                  </Pressable>
                )}
              </View>

              <Field label="Produto" palette={p}>
                <TextInput value={name} onChangeText={setName}
                  placeholder="Ex.: Arroz 5 kg" placeholderTextColor={p.mut}
                  style={inputStyle} />
              </Field>

              {suggestions.length > 0 && (
                <View style={styles.suggestBlock}>
                  <Text style={[styles.fieldLabel, { color: p.mut }]}>Você já comprou</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}>
                    {suggestions.map((s) => (
                      <Pressable key={s.name}
                        onPress={() => {
                          setName(s.name);
                          setPriceText(s.price.toFixed(2).replace('.', ','));
                          setSizeText(s.size); setUnitText(s.unit);
                        }}
                        style={({ pressed }) => [styles.suggestChip, {
                          backgroundColor: p.soft, borderColor: p.line,
                          opacity: pressed ? 0.75 : 1,
                        }]}>
                        <Icon name="history" color={p.accentDark} size={15} />
                        <Text style={{ color: p.ink, fontSize: 13, fontWeight: '700' }}>
                          {s.name} · {fmtBRL(s.price)}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              <View style={styles.row}>
                <Field label="Preço" palette={p} style={styles.flex}>
                  <TextInput value={priceText} onChangeText={setPriceText}
                    placeholder="12,90" placeholderTextColor={p.mut}
                    keyboardType="decimal-pad" style={inputStyle} />
                </Field>
                <Field label="Quantidade" palette={p}>
                  <QtyStepper qty={qty} palette={p} onChange={setQty} />
                </Field>
              </View>

              <View style={styles.row}>
                <Field label="Tamanho" palette={p} style={styles.flex}>
                  <TextInput value={sizeText} onChangeText={setSizeText}
                    placeholder={detectUnit(name).size || 'Ex.: 5'}
                    placeholderTextColor={p.mut} keyboardType="decimal-pad"
                    style={inputStyle} />
                </Field>
                <Field label="Unidade" palette={p} style={styles.flex}>
                  <TextInput value={unitText} onChangeText={setUnitText}
                    placeholder={detectUnit(name).unit}
                    placeholderTextColor={p.mut} style={inputStyle} />
                </Field>
              </View>

              <Pressable
                onPress={submitItem}
                accessibilityRole="button"
                accessibilityLabel={editing ? 'Salvar item' : 'Adicionar item à lista'}
                style={({ pressed }) => [styles.primary, styles.full, styles.actionBtn, {
                  backgroundColor: p.accent, opacity: pressed ? 0.85 : 1,
                }]}>
                <Icon name={editing ? 'check' : 'plus'} color={p.onAccent} size={19} />
                <Text style={{ color: p.onAccent, fontWeight: '800', fontSize: 15.5 }}>
                  {editing ? 'Salvar item' : 'Adicionar à lista'}
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {list.items.length > 1 && (
          <View style={styles.sortBlock}>
            <View style={styles.row}>
              <Icon name="sort" color={p.mut} size={16} />
              <Text style={[styles.fieldLabel, { color: p.mut }]}>Ordenar por</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}>
              {(Object.keys(SORT_LABELS) as SortMode[]).map((m) => (
                <Pressable key={m} onPress={() => setSort(m)}
                  style={({ pressed }) => [styles.sortChip, {
                    backgroundColor: sort === m ? p.accent : p.card,
                    borderColor: sort === m ? p.accent : p.line,
                    opacity: pressed ? 0.8 : 1,
                  }]}>
                  <Text style={{
                    color: sort === m ? p.onAccent : p.ink,
                    fontSize: 13, fontWeight: '700',
                  }}>{SORT_LABELS[m]}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <Text style={[styles.sectionLabel, { color: p.mut }]}>
          {readOnly ? 'ITENS DA COMPRA' : 'ITENS DA LISTA'}
        </Text>

        {items.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: p.card, borderColor: p.line }]}>
            <View style={[styles.emptyIcon, { backgroundColor: p.soft }]}>
              <Icon name="basket" color={p.accentDark} size={28} />
            </View>
            <Text style={[styles.note, styles.centerText, { color: p.mut }]}>
              Nenhum item ainda. Adicione acima ou escaneie a etiqueta.
            </Text>
          </View>
        ) : (groups
          ? groups.flatMap((g) => [
              <View key={`cat-${g.category.id}`} style={styles.categoryRow}>
                <Icon name={g.category.icon as IconName} color={p.accentDark} size={17} />
                <Text style={[styles.categoryLabel, { color: p.ink }]}>
                  {g.category.label}
                </Text>
                <Text style={[styles.note, { color: p.mut }]}>
                  {g.items.length} {g.items.length === 1 ? 'item' : 'itens'}
                </Text>
              </View>,
              ...g.items.map((i) => renderItem(i)),
            ])
          : items.map((i) => renderItem(i)))}
        {!readOnly ? (
          <Pressable
            onPress={() => {
              if (prefs.confirmFinish) setConfirmFinish(true);
              else { onChange((l) => ({ ...l, finishedAt: Date.now() })); onBack(); }
            }}
            accessibilityRole="button" accessibilityLabel="Finalizar compra"
            style={({ pressed }) => [styles.primary, styles.full, styles.actionBtn, {
              backgroundColor: p.gold, opacity: pressed ? 0.85 : 1,
            }]}>
            <Icon name="checkCircle" color="#2a2005" size={20} />
            <Text style={{ color: '#2a2005', fontWeight: '900', fontSize: 15.5 }}>
              Finalizar compra
            </Text>
          </Pressable>
        ) : (
          <View style={styles.row}>
            <Pressable
              onPress={() => onChange((l) => ({ ...l, finishedAt: null }))}
              style={({ pressed }) => [styles.primary, styles.flex, styles.actionBtn, {
                backgroundColor: p.accent, opacity: pressed ? 0.85 : 1,
              }]}>
              <Icon name="history" color={p.onAccent} size={19} />
              <Text style={{ color: p.onAccent, fontWeight: '800' }}>Reabrir</Text>
            </Pressable>
            <Pressable
              onPress={() => setConfirmDeleteList(true)}
              style={({ pressed }) => [styles.primary, styles.flex, styles.actionBtn, {
                backgroundColor: p.danger, opacity: pressed ? 0.85 : 1,
              }]}>
              <Icon name="trash" color="#fff" size={19} />
              <Text style={{ color: '#fff', fontWeight: '800' }}>Apagar</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View style={[styles.totalBar, { backgroundColor: p.card, borderColor: p.line }]}>
        <View style={styles.totalCol}>
          <View style={styles.totalLabelRow}>
            <Icon name="cart" color={p.mut} size={15} />
            <Text style={[styles.totalCaption, { color: p.mut }]}>No carrinho</Text>
          </View>
          <Text style={[styles.listTotal, { color: p.accentDark }]}>{fmtBRL(boughtTotal(list))}</Text>
        </View>
        <View style={[styles.totalDivider, { backgroundColor: p.line }]} />
        <View style={[styles.totalCol, styles.totalColRight]}>
          <View style={styles.totalLabelRow}>
            <Icon name="wallet" color={p.mut} size={15} />
            <Text style={[styles.totalCaption, { color: p.mut }]}>Total da lista</Text>
          </View>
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

// ---------- configurações (engrenagem) ----------
// Menu organizado: Personalização (aba própria, por classes),
// Perfil e conta, Informações do aplicativo. A escolha de temas
// mora aqui, em Personalização > Aparência.
function Segmented<T extends string>({
  options, value, palette: p, onChange,
}: {
  options: { value: T; label: string }[]; value: T; palette: Palette;
  onChange: (v: T) => void;
}) {
  return (
    <View style={[styles.segmented, { backgroundColor: p.soft, borderColor: p.line }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={o.label}
            style={({ pressed }) => [styles.segment, {
              backgroundColor: active ? p.accent : 'transparent',
              opacity: pressed ? 0.8 : 1,
            }]}>
            <Text style={{
              color: active ? p.onAccent : p.ink,
              fontWeight: active ? '800' : '600', fontSize: 13,
            }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function PrefSwitch({
  icon, title, subtitle, value, palette: p, onChange,
}: {
  icon: IconName; title: string; subtitle: string; value: boolean;
  palette: Palette; onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.prefRow}>
      <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
        <Icon name={icon} color={p.accentDark} size={20} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.prefTitle, { color: p.ink }]}>{title}</Text>
        <Text style={[styles.note, { color: p.mut }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value} onValueChange={onChange}
        accessibilityLabel={title}
        trackColor={{ false: p.line, true: p.accent }}
        thumbColor="#ffffff"
      />
    </View>
  );
}

function PrefChoice<T extends string>({
  icon, title, subtitle, options, value, palette: p, onChange,
}: {
  icon: IconName; title: string; subtitle: string;
  options: { value: T; label: string }[]; value: T; palette: Palette;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.prefBlock}>
      <View style={styles.row}>
        <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
          <Icon name={icon} color={p.accentDark} size={20} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.prefTitle, { color: p.ink }]}>{title}</Text>
          <Text style={[styles.note, { color: p.mut }]}>{subtitle}</Text>
        </View>
      </View>
      <Segmented options={options} value={value} palette={p} onChange={onChange} />
    </View>
  );
}

function PrefClass({
  id, icon, title, subtitle, open, palette: p, reducedMotion, onToggle, children,
}: {
  id: string; icon: IconName; title: string; subtitle: string; open: boolean;
  palette: Palette; reducedMotion: boolean; onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    rot.stopAnimation();
    Animated.timing(rot, {
      toValue: open ? 1 : 0, duration: reducedMotion ? 0 : 720,
      easing: EASE, useNativeDriver: true,
    }).start();
  }, [open, reducedMotion, rot]);
  const rotate = rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <View>
      <Pressable
        onPress={() => onToggle(id)}
        accessibilityRole="button"
        accessibilityLabel={`${title}${open ? ', aberto' : ', fechado'}`}
        style={({ pressed }) => [styles.classHeader, {
          backgroundColor: p.card, borderColor: open ? p.accent : p.line,
          opacity: pressed ? 0.85 : 1,
        }]}>
        <View style={[styles.squircle, { backgroundColor: p.accent }]}>
          <Icon name={icon} color={p.onAccent} size={21} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.prefTitle, { color: p.ink }]}>{title}</Text>
          <Text style={[styles.note, { color: p.mut }]} numberOfLines={2}>{subtitle}</Text>
        </View>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Icon name="chevronDown" color={p.mut} size={18} />
        </Animated.View>
      </Pressable>
      <ExpandPanel open={open} reducedMotion={reducedMotion}>
        <View style={[styles.panel, styles.classBody, {
          backgroundColor: p.card, borderColor: p.line,
        }]}>
          {children}
        </View>
      </ExpandPanel>
    </View>
  );
}

const ACCENT_DOTS: { value: AccentChoice; label: string; dot: string }[] = [
  { value: 'tema', label: 'Do tema', dot: '#14663c' },
  { value: 'verde', label: 'Verde', dot: '#2e7d32' },
  { value: 'azul', label: 'Azul', dot: '#1565c0' },
  { value: 'roxo', label: 'Roxo', dot: '#6a3fb5' },
  { value: 'laranja', label: 'Laranja', dot: '#c25e10' },
  { value: 'rosa', label: 'Rosa', dot: '#b0307a' },
];

function SettingsScreen({
  palette: p, user, page, setPage, theme, choice, prefs, reducedMotion,
  scale, gap, onChoice, onPrefs, onBack, onShowWhatsNew, onDeleted,
}: {
  palette: Palette; user: CloudUser; page: SettingsPage;
  setPage: (v: SettingsPage) => void;
  theme: ThemeId; choice: ThemeChoice; prefs: Prefs; reducedMotion: boolean;
  scale: number; gap: number;
  onChoice: (c: ThemeChoice) => void; onPrefs: (patch: Partial<Prefs>) => void;
  onBack: () => void; onShowWhatsNew: () => void; onDeleted: () => void;
}) {
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [msg, setMsg] = useState('');
  const [openClass, setOpenClass] = useState<string | null>('aparencia');
  const [notifMsg, setNotifMsg] = useState('');
  const enableNotifications = async () => {
    const status = await prepareUpdateNotifications();
    if (status === 'granted') {
      setNotifMsg('Avisos de nova versão ativados neste aparelho. ✓');
    } else if (status === 'blocked') {
      setNotifMsg('As notificações estão bloqueadas para este aplicativo. Abrindo as configurações: libere em Notificações e volte — o registro acontece sozinho.');
      openAppSettings();
    } else {
      setNotifMsg('Permissão não concedida. Toque de novo para tentar, ou libere nas configurações do aplicativo.');
    }
  };
  const toggleClass = (id: string) => setOpenClass(openClass === id ? null : id);
  const titles: Record<SettingsPage, { title: string; subtitle: string }> = {
    menu: { title: 'Configurações', subtitle: 'Personalização, conta e informações' },
    perfil: { title: 'Perfil e conta', subtitle: 'Sua conta e seus dados na nuvem' },
    personalizacao: { title: 'Personalização', subtitle: 'Tema, fundo e animações' },
    info: { title: 'Informações', subtitle: 'Versão, segurança e novidades' },
  };
  const head = titles[page];

  const menuRow = (
    icon: IconName, title: string, subtitle: string, target: SettingsPage,
  ) => (
    <Pressable
      onPress={() => setPage(target)}
      accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [styles.settingsRow, {
        backgroundColor: p.card, borderColor: p.line, opacity: pressed ? 0.85 : 1,
      }]}>
      <View style={[styles.squircle, { backgroundColor: p.accent }]}>
        <Icon name={icon} color={p.onAccent} size={21} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.prefTitle, { color: p.ink }]}>{title}</Text>
        <Text style={[styles.note, { color: p.mut }]} numberOfLines={2}>{subtitle}</Text>
      </View>
      <Icon name="chevronRight" color={p.mut} size={19} />
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={[styles.page, { gap }]}>
      <View style={styles.headerRow}>
        <BackButton palette={p} onPress={page === 'menu' ? onBack : () => setPage('menu')} />
        <View style={styles.flex}>
          <Text style={[styles.h1, { color: p.ink, fontSize: 25 * scale }]}>{head.title}</Text>
          <Text style={[styles.note, { color: p.mut }]}>{head.subtitle}</Text>
        </View>
      </View>

      {page === 'menu' && (
        <>
          {menuRow('palette', 'Personalização',
            'Tema, fundo, animações e etiqueta',
            'personalizacao')}
          {menuRow('user', 'Perfil e conta',
            'Seus dados na nuvem, sair da conta e apagar conta',
            'perfil')}
          {menuRow('info', 'Informações do aplicativo',
            `Versão ${CURRENT_APP_VERSION} beta, segurança e o que mudou`,
            'info')}
        </>
      )}

      {page === 'personalizacao' && (
        <>
          <PrefClass id="aparencia" icon="palette" title="Aparência"
            subtitle="Tema, claro ou escuro e cor"
            open={openClass === 'aparencia'} palette={p} reducedMotion={reducedMotion}
            onToggle={toggleClass}>
            <View style={styles.prefBlock}>
              <View style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
                  <Icon name={themeIconName(theme)} color={p.accentDark} size={20} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.prefTitle, { color: p.ink }]}>Tema festivo</Text>
                  <Text style={[styles.note, { color: p.mut }]}>
                    No Padrão, segue sozinho a festividade mais próxima.
                  </Text>
                </View>
              </View>
              <View style={styles.themeGrid}>
                {THEME_LIST.map((t) => {
                  const active = choice === t.id;
                  return (
                    <Pressable key={t.id} onPress={() => onChoice(t.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Tema ${t.name}${active ? ', selecionado' : ''}`}
                      style={({ pressed }) => [styles.themeChip, {
                        backgroundColor: active ? p.accent : p.soft,
                        borderColor: active ? p.accent : p.line,
                        opacity: pressed ? 0.8 : 1,
                      }]}>
                      <Icon name={themeIconName(t.id)} size={19}
                        color={active ? p.onAccent : p.accentDark} />
                      <Text style={{
                        color: active ? p.onAccent : p.ink, fontWeight: '700', fontSize: 13.5,
                      }} numberOfLines={1}>{t.name}</Text>
                      {active && <Icon name="check" size={16} color={p.onAccent} />}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <PrefChoice<Appearance> icon="moon" title="Claro ou escuro"
              subtitle="Segue o celular ou fica fixo, como você preferir"
              options={[
                { value: 'sistema', label: 'Do celular' },
                { value: 'claro', label: 'Claro' },
                { value: 'escuro', label: 'Escuro' },
              ]}
              value={prefs.appearance} palette={p}
              onChange={(v) => onPrefs({ appearance: v })} />
            <View style={styles.prefBlock}>
              <View style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
                  <Icon name="sparkles" color={p.accentDark} size={20} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.prefTitle, { color: p.ink }]}>Cor de destaque</Text>
                  <Text style={[styles.note, { color: p.mut }]}>
                    Botões e destaques: a cor do tema ou uma cor sua
                  </Text>
                </View>
              </View>
              <View style={styles.themeGrid}>
                {ACCENT_DOTS.map((a) => {
                  const active = prefs.accent === a.value;
                  return (
                    <Pressable key={a.value} onPress={() => onPrefs({ accent: a.value })}
                      accessibilityRole="button"
                      accessibilityLabel={`Cor ${a.label}${active ? ', selecionada' : ''}`}
                      style={({ pressed }) => [styles.themeChip, {
                        backgroundColor: active ? p.accent : p.soft,
                        borderColor: active ? p.accent : p.line,
                        opacity: pressed ? 0.8 : 1,
                      }]}>
                      <View style={[styles.accentDot, {
                        backgroundColor: a.dot, borderColor: active ? p.onAccent : p.card,
                      }]} />
                      <Text style={{
                        color: active ? p.onAccent : p.ink, fontWeight: '700', fontSize: 13.5,
                      }} numberOfLines={1}>{a.label}</Text>
                      {active && <Icon name="check" size={16} color={p.onAccent} />}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </PrefClass>

          <PrefClass id="fundo" icon="eye" title="Fundo e animações"
            subtitle="Paisagem, saudação e movimento"
            open={openClass === 'fundo'} palette={p} reducedMotion={reducedMotion}
            onToggle={toggleClass}>
            <PrefSwitch icon="tree" title="Paisagem de fundo"
              subtitle="O desenho animado do tema atrás das telas"
              value={prefs.scenery} palette={p}
              onChange={(v) => onPrefs({ scenery: v })} />
            <View style={styles.prefBlock}>
              <View style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
                  <Icon name="camera" color={p.accentDark} size={20} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.prefTitle, { color: p.ink }]}>Foto de fundo</Text>
                  <Text style={[styles.note, { color: p.mut }]}>
                    {prefs.backgroundPhotoUri
                      ? 'Usando uma foto da sua galeria, com véu para ler bem'
                      : 'Usar uma foto da sua galeria atrás das telas'}
                  </Text>
                </View>
                {prefs.backgroundPhotoUri && (
                  <Image source={{ uri: prefs.backgroundPhotoUri }}
                    style={styles.photoThumb} />
                )}
              </View>
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button" accessibilityLabel="Escolher foto de fundo"
                  style={({ pressed }) => [styles.primary, styles.flex, styles.actionBtn, {
                    backgroundColor: p.accent, opacity: pressed ? 0.85 : 1,
                  }]}
                  onPress={async () => {
                    // Carregado só ao tocar: fora do caminho de abertura.
                    // eslint-disable-next-line @typescript-eslint/no-require-imports
                    const ImagePicker = require('expo-image-picker');
                    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                    if (!perm.granted) { setMsg('Permita o acesso às fotos para escolher o fundo.'); return; }
                    const res = await ImagePicker.launchImageLibraryAsync({
                      mediaTypes: ['images'], allowsEditing: true,
                      aspect: [9, 16], quality: 0.85,
                    });
                    if (res.canceled || !res.assets?.[0]?.uri) return;
                    try {
                      const dest = `${FileSystem.documentDirectory}background-photo.jpg`;
                      await FileSystem.copyAsync({ from: res.assets[0].uri, to: dest });
                      onPrefs({ backgroundPhotoUri: `${dest}?v=${Date.now()}` });
                    } catch {
                      onPrefs({ backgroundPhotoUri: res.assets[0].uri });
                    }
                  }}>
                  <Icon name="camera" color={p.onAccent} size={18} />
                  <Text style={{ color: p.onAccent, fontWeight: '800' }}>
                    {prefs.backgroundPhotoUri ? 'Trocar foto' : 'Escolher foto'}
                  </Text>
                </Pressable>
                {prefs.backgroundPhotoUri && (
                  <Pressable
                    accessibilityRole="button" accessibilityLabel="Remover foto de fundo"
                    style={({ pressed }) => [styles.ghostBtn, styles.actionBtn, {
                      borderColor: p.line, backgroundColor: p.card,
                      opacity: pressed ? 0.8 : 1,
                    }]}
                    onPress={async () => {
                      onPrefs({ backgroundPhotoUri: null });
                      if (FileSystem.documentDirectory) {
                        FileSystem.deleteAsync(
                          `${FileSystem.documentDirectory}background-photo.jpg`,
                          { idempotent: true }).catch(() => {});
                      }
                    }}>
                    <Icon name="trash" color={p.danger} size={17} />
                    <Text style={{ color: p.danger, fontWeight: '800' }}>Remover</Text>
                  </Pressable>
                )}
              </View>
            </View>
            <PrefSwitch icon="sparkles" title="Animação da paisagem"
              subtitle="Neve, fogos e movimento conforme o tema"
              value={prefs.sceneryAnimation} palette={p}
              onChange={(v) => onPrefs({ sceneryAnimation: v })} />
            <PrefChoice<Intensity> icon="eye" title="Intensidade do fundo"
              subtitle="O quanto a paisagem aparece atrás do conteúdo"
              options={[
                { value: 'suave', label: 'Suave' },
                { value: 'normal', label: 'Normal' },
                { value: 'viva', label: 'Viva' },
              ]}
              value={prefs.sceneryIntensity} palette={p}
              onChange={(v) => onPrefs({ sceneryIntensity: v })} />
            <PrefChoice<UiAnimations> icon="sliders" title="Animações da tela"
              subtitle="Painéis abrindo, telas entrando e progresso"
              options={[
                { value: 'completas', label: 'Completas' },
                { value: 'reduzidas', label: 'Reduzidas' },
                { value: 'sem', label: 'Sem animação' },
              ]}
              value={prefs.uiAnimations} palette={p}
              onChange={(v) => onPrefs({ uiAnimations: v })} />
            <PrefSwitch icon="type" title="Saudação animada"
              subtitle="As letras da saudação na tela inicial se mexendo"
              value={prefs.greetingAnimation} palette={p}
              onChange={(v) => onPrefs({ greetingAnimation: v })} />
          </PrefClass>

          <PrefClass id="tela" icon="rows" title="Tela e leitura"
            subtitle="Espaçamento e tamanho das letras"
            open={openClass === 'tela'} palette={p} reducedMotion={reducedMotion}
            onToggle={toggleClass}>
            <PrefChoice<Density> icon="rows" title="Espaçamento"
              subtitle="Mais junto para caber mais, ou mais respiro"
              options={[
                { value: 'compacta', label: 'Compacto' },
                { value: 'normal', label: 'Normal' },
                { value: 'confortavel', label: 'Confortável' },
              ]}
              value={prefs.density} palette={p}
              onChange={(v) => onPrefs({ density: v })} />
            <PrefChoice<FontSize> icon="type" title="Tamanho das letras"
              subtitle="Títulos e textos principais maiores ou menores"
              options={[
                { value: 'pequena', label: 'Pequena' },
                { value: 'normal', label: 'Normal' },
                { value: 'grande', label: 'Grande' },
              ]}
              value={prefs.fontSize} palette={p}
              onChange={(v) => onPrefs({ fontSize: v })} />
          </PrefClass>

          <PrefClass id="etiqueta" icon="tag" title="Etiqueta e uso"
            subtitle="Captura automática, vibração e sugestões"
            open={openClass === 'etiqueta'} palette={p} reducedMotion={reducedMotion}
            onToggle={toggleClass}>
            <PrefSwitch icon="camera" title="Captura automática de etiqueta"
              subtitle="Identifica sozinho, captura, confirma e repete até você cancelar"
              value={prefs.autoCapture} palette={p}
              onChange={(v) => onPrefs({ autoCapture: v })} />
            <PrefChoice<CaptureSensitivity> icon="sliders" title="Sensibilidade da captura"
              subtitle="Cuidadosa espera a etiqueta ficar bem firme; rápida captura antes"
              options={[
                { value: 'cuidadosa', label: 'Cuidadosa' },
                { value: 'normal', label: 'Normal' },
                { value: 'rapida', label: 'Rápida' },
              ]}
              value={prefs.captureSensitivity} palette={p}
              onChange={(v) => onPrefs({ captureSensitivity: v })} />
            <PrefSwitch icon="vibrate" title="Vibração"
              subtitle="Um toquezinho ao capturar etiqueta e marcar item"
              value={prefs.vibration} palette={p}
              onChange={(v) => onPrefs({ vibration: v })} />
            <PrefSwitch icon="history" title="Sugestões de itens"
              subtitle="Sugerir o que você já comprou enquanto digita"
              value={prefs.suggestions} palette={p}
              onChange={(v) => onPrefs({ suggestions: v })} />
          </PrefClass>

          <PrefClass id="compras" icon="cart" title="Compras"
            subtitle="Ordenação dos itens e confirmações"
            open={openClass === 'compras'} palette={p} reducedMotion={reducedMotion}
            onToggle={toggleClass}>
            <View style={styles.prefBlock}>
              <View style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
                  <Icon name="sort" color={p.accentDark} size={20} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.prefTitle, { color: p.ink }]}>Ordenação padrão</Text>
                  <Text style={[styles.note, { color: p.mut }]}>
                    Como os itens abrem ao entrar numa lista
                  </Text>
                </View>
              </View>
              <View style={styles.themeGrid}>
                {(Object.keys(SORT_LABELS) as SortMode[]).map((m) => {
                  const active = prefs.defaultSort === m;
                  return (
                    <Pressable key={m} onPress={() => onPrefs({ defaultSort: m })}
                      accessibilityRole="button"
                      accessibilityLabel={`Ordenar por ${SORT_LABELS[m]}${active ? ', selecionado' : ''}`}
                      style={({ pressed }) => [styles.themeChip, {
                        backgroundColor: active ? p.accent : p.soft,
                        borderColor: active ? p.accent : p.line,
                        opacity: pressed ? 0.8 : 1,
                      }]}>
                      <Text style={{
                        color: active ? p.onAccent : p.ink, fontWeight: '700', fontSize: 13.5,
                      }} numberOfLines={1}>{SORT_LABELS[m]}</Text>
                      {active && <Icon name="check" size={16} color={p.onAccent} />}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <PrefSwitch icon="rows" title="Agrupar por corredores"
              subtitle="Hortifruti, carnes, limpeza e mais, na ordem do mercado"
              value={prefs.groupCategories} palette={p}
              onChange={(v) => onPrefs({ groupCategories: v })} />
            <PrefSwitch icon="sparkles" title="Som ao marcar item"
              subtitle="Um toquezinho satisfatório ao pôr no carrinho"
              value={prefs.markSound} palette={p}
              onChange={(v) => onPrefs({ markSound: v })} />
            <PrefSwitch icon="checkCircle" title="Confirmar ao finalizar"
              subtitle="Perguntar antes de fechar a compra"
              value={prefs.confirmFinish} palette={p}
              onChange={(v) => onPrefs({ confirmFinish: v })} />
          </PrefClass>

          <Pressable
            onPress={() => setConfirmRestore(true)}
            accessibilityRole="button" accessibilityLabel="Restaurar personalizações padrão"
            style={({ pressed }) => [styles.primary, styles.full, styles.actionBtn, {
              backgroundColor: p.card, borderWidth: 1, borderColor: p.line,
              opacity: pressed ? 0.8 : 1,
            }]}>
            <Icon name="restore" color={p.accentDark} size={19} />
            <Text style={{ color: p.ink, fontWeight: '800' }}>
              Restaurar personalizações padrão
            </Text>
          </Pressable>
        </>
      )}

      {page === 'perfil' && (
        <>
          <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={[styles.listName, { color: p.ink }]} numberOfLines={1}>
                  {user.displayName || 'Sem nome'}
                </Text>
                <Text style={[styles.note, { color: p.mut }]} numberOfLines={1}>
                  {user.email ?? ''}
                </Text>
              </View>
            </View>
            <View style={[styles.summaryStrip, { backgroundColor: p.soft }]}>
              <Icon name="checkCircle" color={p.accentDark} size={19} />
              <Text style={[styles.note, styles.flex, { color: p.ink }]}>
                Suas listas ficam salvas na nuvem, na mesma conta dos outros
                aplicativos. A sessão fica lembrada neste aparelho.
              </Text>
            </View>
          </View>

          {!!msg && <Text style={[styles.note, { color: p.danger }]}>{msg}</Text>}

          <Pressable
            onPress={() => setConfirmOut(true)}
            accessibilityRole="button" accessibilityLabel="Sair da conta"
            style={({ pressed }) => [styles.primary, styles.full, styles.actionBtn, {
              backgroundColor: p.accent, opacity: pressed ? 0.85 : 1,
            }]}>
            <Icon name="user" color={p.onAccent} size={19} />
            <Text style={{ color: p.onAccent, fontWeight: '800', fontSize: 15.5 }}>Sair da conta</Text>
          </Pressable>

          <Pressable
            onPress={() => setConfirmDelete(true)}
            accessibilityRole="button" accessibilityLabel="Apagar minha conta e minhas listas"
            style={({ pressed }) => [styles.dangerLink, { opacity: pressed ? 0.65 : 1 }]}>
            <Icon name="trash" color={p.danger} size={16} />
            <Text style={{ color: p.danger, fontWeight: '700' }}>
              Apagar minha conta e minhas listas
            </Text>
          </Pressable>
        </>
      )}

      {page === 'info' && (
        <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line }]}>
          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: p.soft }]}>
              <Icon name="info" color={p.accentDark} size={20} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.listName, { color: p.ink }]}>Lista de Compras</Text>
              <Text style={[styles.note, { color: p.mut }]}>
                Versão {CURRENT_APP_VERSION} (beta, até a versão estável ser aprovada).
                Atualizações aparecem no card de nova versão ao abrir o aplicativo.
              </Text>
            </View>
          </View>
          <View style={[styles.summaryStrip, { backgroundColor: p.soft }]}>
            <Icon name="lock" color={p.accentDark} size={19} />
            <Text style={[styles.note, styles.flex, { color: p.ink }]}>
              Login oficial com Google ou e-mail. Suas listas ficam na sua
              conta e só você acessa. A foto da etiqueta é lida na hora e
              descartada, sem ir para a galeria.
            </Text>
          </View>
          <Pressable
            onPress={enableNotifications}
            accessibilityRole="button"
            accessibilityLabel="Ativar avisos de nova versão"
            style={({ pressed }) => [styles.menuRow, {
              borderColor: p.line, opacity: pressed ? 0.75 : 1,
            }]}>
            <Icon name="bell" color={p.accentDark} size={19} />
            <View style={styles.flex}>
              <Text style={{ color: p.ink, fontWeight: '700' }}>
                Avisos de nova versão
              </Text>
              <Text style={[styles.note, { color: p.mut }]}>
                Receber notificação quando sair uma beta nova
              </Text>
            </View>
            <Icon name="chevronRight" color={p.mut} size={18} />
          </Pressable>
          {!!notifMsg && (
            <Text style={[styles.note, { color: p.mut }]}>{notifMsg}</Text>
          )}
          <Pressable
            onPress={onShowWhatsNew}
            accessibilityRole="button" accessibilityLabel="Ver o que mudou"
            style={({ pressed }) => [styles.menuRow, {
              borderColor: p.line, opacity: pressed ? 0.75 : 1,
            }]}>
            <Icon name="sparkles" color={p.accentDark} size={19} />
            <Text style={[styles.flex, { color: p.ink, fontWeight: '700' }]}>Ver o que mudou</Text>
            <Icon name="chevronRight" color={p.mut} size={18} />
          </Pressable>
        </View>
      )}

      <ConfirmModal visible={confirmRestore} palette={p}
        title="Restaurar personalizações?"
        message="Tema, fundo, animações e o resto voltam ao padrão. Suas listas e sua conta não mudam."
        confirmLabel="Restaurar"
        onCancel={() => setConfirmRestore(false)}
        onConfirm={() => {
          setConfirmRestore(false);
          onPrefs({ ...DEFAULT_PREFS });
          onChoice('automatico');
        }} />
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

// ---------- sistema visual: espaçamento e tamanhos consistentes ----------
const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  centerText: { textAlign: 'center' },
  centerRow: { alignItems: 'center' },
  page: { paddingHorizontal: 18, paddingTop: 54, paddingBottom: 36, gap: 14 },
  centerPage: { alignItems: 'center', justifyContent: 'center', flexGrow: 1, gap: 16 },
  h1: { fontSize: 25, fontWeight: '900', letterSpacing: -0.3 },
  section: { fontSize: 16.5, fontWeight: '800' },
  sectionLabel: { fontSize: 12, fontWeight: '800', letterSpacing: 1.1, marginTop: 4 },
  note: { fontSize: 13.5, lineHeight: 19 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  full: { alignSelf: 'stretch' },
  headerRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9, flexWrap: 'wrap' },
  titleBlock: { alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  logoSquircle: {
    width: 88, height: 88, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
  },
  beta: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  betaText: { color: '#2a2005', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  backBtn: {
    width: 44, height: 44, borderRadius: 15, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  controlsRow: { flexDirection: 'row', gap: 10 },
  topControl: {
    flex: 1, minHeight: 56, borderWidth: 1, borderRadius: 18,
    flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingHorizontal: 11, paddingVertical: 8,
  },
  squircle: {
    width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
  },
  topLabel: { flex: 1, fontSize: 14.5, fontWeight: '800' },
  badge: {
    position: 'absolute', top: -7, right: -7, minWidth: 20, height: 20,
    borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#2a2005', fontSize: 11, fontWeight: '900' },
  panel: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  panelBelow: { marginTop: 10 },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeChip: {
    borderWidth: 1, borderRadius: 15, paddingHorizontal: 12, minHeight: 46,
    flexDirection: 'row', alignItems: 'center', gap: 8, flexGrow: 1, flexBasis: '46%',
  },
  greetingRow: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    paddingHorizontal: 2, minHeight: 24,
  },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  input: {
    borderWidth: 1, borderRadius: 14, paddingHorizontal: 13,
    minHeight: 50, fontSize: 15.5,
  },
  primary: {
    borderRadius: 15, paddingHorizontal: 18, minHeight: 50,
    alignItems: 'center', justifyContent: 'center',
  },
  actionBtn: { flexDirection: 'row', gap: 9 },
  createBtn: { flexDirection: 'row', gap: 6, paddingHorizontal: 16 },
  ghostBtn: {
    borderWidth: 1, borderRadius: 15, paddingHorizontal: 16, minHeight: 50,
    alignItems: 'center', justifyContent: 'center',
  },
  googleBtn: {
    borderWidth: 1, borderRadius: 15, minHeight: 52,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  divider: { flex: 1, height: 1 },
  dividerText: { fontSize: 12.5, fontWeight: '600' },
  linkRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  linkBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  searchBox: {
    borderWidth: 1, borderRadius: 15, minHeight: 50,
    flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13,
  },
  searchInput: { flex: 1, fontSize: 15.5, minHeight: 48, paddingVertical: 0 },
  clearBtn: {
    width: 36, height: 36, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  listCard: {
    borderWidth: 1, borderRadius: 20, padding: 15, gap: 11,
    overflow: 'hidden', position: 'relative',
  },
  cardDeco: {
    position: 'absolute', right: -34, top: -34, width: 104, height: 104,
    borderRadius: 52, borderWidth: 1,
  },
  cardDecoWrap: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    overflow: 'hidden', borderRadius: 20,
  },
  styleToggle: {
    borderWidth: 1, borderRadius: 16, padding: 12, minHeight: 64,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  effectChip: {
    borderWidth: 1, borderRadius: 999, minHeight: 40, paddingHorizontal: 13,
    flexDirection: 'row', alignItems: 'center', gap: 7,
  },
  rowIcon: {
    width: 42, height: 42, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  listName: { fontSize: 16.5, fontWeight: '800' },
  listTotal: { fontSize: 16, fontWeight: '900' },
  bigTotal: { fontSize: 21, fontWeight: '900' },
  totalBlock: { alignItems: 'flex-end' },
  totalCaption: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.4 },
  cardFooter: {
    borderTopWidth: 1, paddingTop: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  footerDate: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deleteBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 36, paddingHorizontal: 8, borderRadius: 11,
  },
  emptyCard: {
    borderWidth: 1, borderRadius: 20, padding: 22, gap: 12, alignItems: 'center',
  },
  emptyIcon: {
    width: 56, height: 56, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
  },
  finishedRow: {
    flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11,
    minHeight: 58,
  },
  summaryStrip: {
    borderRadius: 15, padding: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  scanBtn: {
    borderRadius: 20, padding: 15,
    flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 74,
  },
  scanIcon: {
    width: 46, height: 46, borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  suggestBlock: { gap: 7 },
  chipsRow: { flexDirection: 'row', gap: 8, paddingRight: 4 },
  suggestChip: {
    borderWidth: 1, borderRadius: 999, minHeight: 40, paddingHorizontal: 13,
    flexDirection: 'row', alignItems: 'center', gap: 7,
  },
  qtyBox: {
    borderWidth: 1, borderRadius: 14, minHeight: 50,
    flexDirection: 'row', alignItems: 'center',
  },
  qtyBtn: {
    width: 42, height: 48, alignItems: 'center', justifyContent: 'center',
  },
  qtySign: { fontSize: 20, fontWeight: '700' },
  qtyValue: { fontWeight: '800', fontSize: 16, minWidth: 30, textAlign: 'center' },
  sortBlock: { gap: 8 },
  sortChip: {
    borderWidth: 1, borderRadius: 999, minHeight: 40,
    paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  itemCard: {
    borderWidth: 1, borderRadius: 19, padding: 13,
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 74,
  },
  checkBox: {
    width: 34, height: 34, borderRadius: 11, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  itemSide: { alignItems: 'flex-end', gap: 7 },
  itemActions: { flexDirection: 'row', gap: 7 },
  iconBtn: {
    width: 38, height: 38, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  progressTrack: { height: 9, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  totalBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1,
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 26,
    flexDirection: 'row', alignItems: 'center', gap: 16,
  },
  totalCol: { flex: 1, gap: 2 },
  totalColRight: { alignItems: 'flex-end' },
  totalLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  totalDivider: { width: 1, alignSelf: 'stretch' },
  avatar: {
    width: 54, height: 54, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarCircle: {
    width: 44, height: 44, borderRadius: 22, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  avatarPhoto: { width: 44, height: 44, borderRadius: 22 },
  menuRow: {
    borderTopWidth: 1, paddingTop: 13, minHeight: 52,
    flexDirection: 'row', alignItems: 'center', gap: 11,
  },
  dangerLink: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, minHeight: 48,
  },
  sceneryWrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  settingsRow: {
    borderWidth: 1, borderRadius: 20, padding: 15, minHeight: 76,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  classHeader: {
    borderWidth: 1, borderRadius: 20, padding: 14, minHeight: 72,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  classBody: { marginTop: 10, gap: 16 },
  prefRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
  prefBlock: { gap: 10 },
  prefTitle: { fontSize: 15.5, fontWeight: '800' },
  segmented: {
    borderWidth: 1, borderRadius: 14, padding: 4,
    flexDirection: 'row', gap: 4,
  },
  segment: {
    flex: 1, minHeight: 42, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
  },
  styleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorDot: {
    width: 34, height: 34, borderRadius: 17, borderWidth: 2.5,
    alignItems: 'center', justifyContent: 'center',
  },
  iconPick: {
    width: 38, height: 38, borderRadius: 13, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  categoryRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 2, marginTop: 6,
  },
  categoryLabel: { flex: 1, fontSize: 14.5, fontWeight: '900' },
  photoThumb: { width: 44, height: 44, borderRadius: 13 },
  accentDot: {
    width: 18, height: 18, borderRadius: 9, borderWidth: 2,
  },
  modalDim: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center',
    justifyContent: 'center', padding: 22,
  },
  modalCard: { width: '100%', borderRadius: 22, padding: 20, gap: 13 },
  modalTitle: { fontSize: 18.5, fontWeight: '900' },
});
