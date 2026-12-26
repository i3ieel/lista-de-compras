// Escanear etiqueta com a câmera que PROVOU abrir no POCO do
// Gabriel (expo-camera, beta.8). A VisionCamera da beta.10 não
// abriu no aparelho dele e o módulo caseiro da beta.9 deu tela
// preta, então voltamos à expo-camera. O piscar branco da beta.8
// era a ANIMAÇÃO do obturador a cada captura de análise: agora
// animateShutter={false} + shutterSound:false, captura silenciosa
// de baixa qualidade só para o OCR no aparelho (ML Kit), arquivo
// temporário apagado na hora, nunca na galeria. Só quando
// nome+preço se repetem estáveis ele aceita a etiqueta e abre a
// confirmação/quantidade; salvando, volta a procurar a próxima
// até cancelar manualmente.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, TextInput, Vibration, View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import * as FileSystem from 'expo-file-system/legacy';
import {
  Item, detectUnit, fmtBRL, parseLabelText, parseMoney, uid,
} from './lib';
import type { Palette } from './theme';
import type { CaptureSensitivity } from './prefs';
import { Icon } from './icons';

interface Draft {
  name: string; priceText: string; qty: number; size: string; unit: string;
  note: string;
}

const normKey = (name: string, price: number | null) =>
  `${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${price ?? ''}`;

// Quantas leituras iguais seguidas para capturar sozinho, e de quanto
// em quanto tempo tenta ler, conforme a sensibilidade escolhida.
const SENSITIVITY: Record<CaptureSensitivity, { stable: number; intervalMs: number }> = {
  cuidadosa: { stable: 3, intervalMs: 1100 },
  normal: { stable: 2, intervalMs: 900 },
  rapida: { stable: 2, intervalMs: 600 },
};

export function LabelScannerScreen({
  palette, autoCapture, sensitivity, vibration, onAdd, onClose,
}: {
  palette: Palette;
  autoCapture: boolean;
  sensitivity: CaptureSensitivity;
  vibration: boolean;
  onAdd: (item: Item) => void;
  onClose: () => void;
}) {
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [asking, setAsking] = useState(false);
  const [permError, setPermError] = useState('');
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [addedName, setAddedName] = useState('');
  const [sessionCount, setSessionCount] = useState(0);
  const [error, setError] = useState('');
  const [detected, setDetected] = useState(false); // etiqueta candidata no quadro
  const [camError, setCamError] = useState('');
  const [showCamDetail, setShowCamDetail] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const p = palette;

  // Estado do laço automático (refs: não re-renderiza a cada leitura).
  const candidateRef = useRef<{ key: string; hits: number }>({ key: '', hits: 0 });
  const lastSavedKeyRef = useRef(''); // não recapturar a mesma etiqueta
  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;
  // Última leitura de quadro (para o botão manual) e espera manual.
  const lastHitRef = useRef<{ hit: ReturnType<typeof parseLabelText>; at: number } | null>(null);
  const waitingManualRef = useRef(false);
  const closedRef = useRef(false);
  const lastProcessedRef = useRef(0);
  const cameraRef = useRef<CameraView | null>(null);
  const capturingRef = useRef(false);
  const camReadyRef = useRef(false);

  // Ao voltar das configurações do Android, reconfere a permissão:
  // se a pessoa liberou a câmera lá, esta tela some sozinha.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') getPermission().catch(() => {});
    });
    return () => sub.remove();
  }, [getPermission]);

  const askCamera = async () => {
    if (asking) return;
    setPermError('');
    // Negada de forma permanente: o Android não mostra mais o pedido
    // aqui — o caminho real é liberar nas configurações do app.
    if (permission && !permission.canAskAgain) {
      Linking.openSettings().catch(() =>
        setPermError('Não consegui abrir as configurações. Abra Ajustes > Aplicativos > Lista de Compras > Permissões > Câmera.'));
      return;
    }
    setAsking(true);
    try {
      const res = await requestPermission();
      if (!res.granted && !res.canAskAgain) {
        setPermError('A câmera ficou bloqueada para este aplicativo. Toque de novo para abrir as configurações e liberar em Permissões > Câmera.');
      }
    } catch {
      setPermError('Não consegui pedir a permissão agora. Tente de novo.');
    } finally { setAsking(false); }
  };

  const buzz = useCallback((ms: number) => {
    if (vibration) Vibration.vibrate(ms);
  }, [vibration]);

  const openDraft = useCallback((hit: ReturnType<typeof parseLabelText>, auto: boolean) => {
    buzz(60);
    setDetected(false);
    setBusy(false);
    waitingManualRef.current = false;
    candidateRef.current = { key: '', hits: 0 };
    setDraft({
      name: hit.name, size: hit.size, unit: hit.unit, qty: 1,
      priceText: hit.price != null ? hit.price.toFixed(2).replace('.', ',') : '',
      note: hit.name || hit.price != null
        ? (auto
          ? 'Identifiquei a etiqueta sozinho. Confira nome, preço e quantidade.'
          : 'Li a etiqueta. Confira nome, preço e quantidade.')
        : 'Não consegui ler a etiqueta. Preencha os campos abaixo.',
    });
  }, [buzz]);

  // Captura silenciosa para análise: sem animação de obturador
  // (animateShutter={false} na CameraView), sem som, qualidade
  // baixa, arquivo temporário apagado logo após o OCR.
  const captureAndRead = useCallback(async (): Promise<string | null> => {
    const cam = cameraRef.current;
    if (!cam || !camReadyRef.current || capturingRef.current) return null;
    capturingRef.current = true;
    let uri: string | null = null;
    try {
      const pic = await cam.takePictureAsync({
        quality: 0.55, exif: false, shutterSound: false,
      });
      uri = pic?.uri ?? null;
      if (!uri) return null;
      const result = await TextRecognition.recognize(uri);
      return result?.text ?? '';
    } catch (e: any) {
      setCamError(`leitura: ${e?.code ?? ''} ${e?.message ?? String(e)}`.trim());
      return null;
    } finally {
      capturingRef.current = false;
      if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  }, []);

  // Botão manual: lê agora, em silêncio, sem piscar a tela.
  const takeLabelPhoto = useCallback(async () => {
    if (busy || draftRef.current) return;
    setError(''); setAddedName('');
    setBusy(true);
    const text = await captureAndRead();
    if (draftRef.current) { setBusy(false); return; }
    openDraft(parseLabelText(text ?? ''), false);
  }, [busy, openDraft, captureAndRead]);

  // Texto de cada análise silenciosa chega aqui.
  const handleFrameText = useCallback((text: string) => {
    if (closedRef.current || draftRef.current) return;
    const now = Date.now();
    if (!waitingManualRef.current
      && now - lastProcessedRef.current < SENSITIVITY[sensitivity].intervalMs) return;
    lastProcessedRef.current = now;
    const hit = parseLabelText(text);
    lastHitRef.current = { hit, at: Date.now() };
    if (waitingManualRef.current) {
      openDraft(hit, false);
      return;
    }
    if (!autoCapture) return;
    const usable = !!hit.name && hit.price != null && hit.price > 0;
    if (!usable) {
      // Sem etiqueta no quadro: rearma até a recém-salva, em silêncio.
      candidateRef.current = { key: '', hits: 0 };
      lastSavedKeyRef.current = '';
      setDetected(false);
      return;
    }
    const key = normKey(hit.name, hit.price);
    if (key === lastSavedKeyRef.current) {
      setDetected(false);
      return;
    }
    const cand = candidateRef.current;
    const hits = cand.key === key ? cand.hits + 1 : 1;
    candidateRef.current = { key, hits };
    setDetected(true);
    if (hits >= SENSITIVITY[sensitivity].stable) {
      setAddedName('');
      openDraft(hit, true);
    }
  }, [autoCapture, sensitivity, openDraft]);

  const cancelAll = useCallback(() => {
    closedRef.current = true;
    onClose();
  }, [onClose]);

  const confirmDraft = () => {
    if (!draft) return;
    const name = draft.name.trim();
    const price = parseMoney(draft.priceText);
    if (!name) { setError('Informe o nome do produto.'); return; }
    if (price == null) { setError('Informe o preço, por exemplo 12,90.'); return; }
    const det = draft.size ? { size: draft.size, unit: draft.unit || 'un' } : detectUnit(name);
    onAdd({
      id: uid(), name, price, qty: Math.max(1, draft.qty),
      size: det.size, unit: det.unit, bought: false, createdAt: Date.now(),
    });
    buzz(40);
    setSessionCount((c) => c + 1);
    setAddedName(name);
    // Não recapturar a mesma etiqueta: só rearma quando ela sair do quadro.
    lastSavedKeyRef.current = normKey(name, price);
    candidateRef.current = { key: '', hits: 0 };
    setDraft(null); setError('');
    // Volta sozinho para capturar a próxima (laço automático ou botão).
  };

  // Laço automático: analisa em silêncio no ritmo da
  // sensibilidade, sem animação de obturador (sem piscar).
  useEffect(() => {
    if (!permission?.granted || !autoCapture || draft) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      if (!alive) return;
      if (!draftRef.current && !closedRef.current) {
        const text = await captureAndRead();
        if (alive && text !== null) handleFrameText(text);
      }
      if (alive) timer = setTimeout(tick, SENSITIVITY[sensitivity].intervalMs);
    };
    timer = setTimeout(tick, 650);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [permission?.granted, autoCapture, draft, sensitivity, captureAndRead, handleFrameText]);

  if (!permission) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: p.bg }]}>
        <ActivityIndicator color={p.accent} />
      </View>
    );
  }
  if (!permission.granted) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: p.bg, padding: 24 }]}>
        <View style={[styles.permissionIcon, { backgroundColor: p.soft }]}>
          <Icon name="camera" color={p.accentDark} size={34} />
        </View>
        <Text style={[styles.title, { color: p.ink }]}>Permissão da câmera</Text>
        <Text style={[styles.note, { color: p.mut, textAlign: 'center' }]}>
          A Lista de Compras usa a câmera só para ler a etiqueta dos
          produtos, lendo a etiqueta em silêncio. Nada é salvo nem vai para a galeria.
        </Text>
        {!permission.canAskAgain && (
          <Text style={[styles.note, { color: p.mut, textAlign: 'center' }]}>
            A permissão foi negada antes, então o Android não mostra o
            pedido de novo aqui. Toque no botão para abrir as
            configurações do aplicativo e liberar em Permissões &gt;
            Câmera. Ao voltar, esta tela reconhece sozinha.
          </Text>
        )}
        {!!permError && (
          <Text style={[styles.note, { color: p.danger, textAlign: 'center' }]}>
            {permError}
          </Text>
        )}
        <Pressable style={[styles.primary, { backgroundColor: p.accent }]}
          disabled={asking}
          accessibilityRole="button"
          accessibilityLabel={!permission.canAskAgain
            ? 'Abrir configurações para liberar a câmera' : 'Permitir câmera'}
          onPress={askCamera}>
          <Text style={{ color: p.onAccent, fontWeight: '700' }}>
            {asking ? 'Pedindo permissão…'
              : !permission.canAskAgain ? 'Abrir configurações'
              : 'Permitir câmera'}
          </Text>
        </Pressable>
        <Pressable onPress={cancelAll} style={styles.ghost}>
          <Text style={{ color: p.mut }}>Voltar</Text>
        </Pressable>
      </View>
    );
  }

  const cornerColor = detected ? '#57e389' : '#ffffff';
  return (
    <View style={[styles.fill, { backgroundColor: '#000' }]}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        animateShutter={false}
        autofocus="on"
        onCameraReady={() => { camReadyRef.current = true; setCamReady(true); }}
        onMountError={(e: any) => {
          camReadyRef.current = false;
          setCamError(`montagem: ${e?.message ?? JSON.stringify(e)}`);
        }}
      />
      {!camReady && (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: '#10251c', padding: 24 }]}>
          <Text style={[styles.hint, { textAlign: 'center' }]}>
            {camError
              ? 'A câmera não abriu neste aparelho. Use “Preencher manualmente” abaixo.'
              : 'Abrindo a câmera…'}
          </Text>
          {!!camError && (
            <Pressable onPress={() => setShowCamDetail((v) => !v)} style={styles.ghost}>
              <Text style={{ color: '#9fe8b4', fontWeight: '700' }}>
                {showCamDetail ? camError : 'Toque para ver o motivo técnico'}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      <View style={styles.topBar}>
        <Pressable onPress={cancelAll} style={styles.chip} accessibilityLabel="Cancelar e voltar">
          <Icon name="close" color="#fff" size={18} />
          <Text style={styles.chipText}>Cancelar</Text>
        </Pressable>
        <View style={styles.topTitleWrap}>
          <Icon name="tag" color="#fff" size={19} />
          <Text style={styles.topTitle}>Escanear etiqueta</Text>
        </View>
        <Pressable onPress={() => setTorch((t) => !t)}
          style={[styles.chip, torch && styles.chipActive]}
          accessibilityLabel={torch ? 'Desligar lanterna' : 'Ligar lanterna'}>
          <Icon name="torch" color="#fff" size={18} />
          <Text style={styles.chipText}>{torch ? 'Ligada' : 'Lanterna'}</Text>
        </Pressable>
      </View>

      {!draft && (
        <View style={styles.hintBox}>
          <View style={styles.frame}>
            <View style={[styles.corner, styles.cornerTL, { borderColor: cornerColor }]} />
            <View style={[styles.corner, styles.cornerTR, { borderColor: cornerColor }]} />
            <View style={[styles.corner, styles.cornerBL, { borderColor: cornerColor }]} />
            <View style={[styles.corner, styles.cornerBR, { borderColor: cornerColor }]} />
          </View>
          <Text style={styles.hint}>
            {busy
              ? 'Lendo a etiqueta…'
              : detected
                ? 'Etiqueta identificada, segurando firme…'
                : autoCapture
                  ? 'Aponte para a etiqueta: eu identifico e capturo sozinho'
                  : 'Enquadre a etiqueta e toque em Ler etiqueta'}
          </Text>
          {!!addedName && (
            <Text style={[styles.hint, { color: '#9fe8b4' }]}>
              ✓ {addedName} entrou na lista
              {autoCapture ? ' · aponte para a próxima' : ''}
            </Text>
          )}
          {sessionCount > 0 && (
            <Text style={styles.hintSmall}>
              {sessionCount} {sessionCount === 1 ? 'item adicionado' : 'itens adicionados'} nesta sessão
            </Text>
          )}
          <Pressable
            style={[styles.primary, { backgroundColor: p.accent, marginTop: 12, alignSelf: 'stretch' }]}
            onPress={takeLabelPhoto} disabled={busy}>
            <Icon name="camera" color={p.onAccent} size={20} />
            <Text style={{ color: p.onAccent, fontWeight: '800', fontSize: 15.5 }}>
              {busy ? 'Lendo a etiqueta…' : 'Ler etiqueta agora'}
            </Text>
          </Pressable>
          <View style={[styles.row, { alignSelf: 'stretch' }]}>
            <Pressable
              style={[styles.primary, styles.flex, { backgroundColor: 'rgba(255,255,255,0.16)' }]}
              onPress={() => {
                setError('');
                setDraft({
                  name: '', priceText: '', qty: 1, size: '', unit: 'un',
                  note: 'Preencha os campos abaixo.',
                });
              }}>
              <Icon name="pencil" color="#fff" size={18} />
              <Text style={{ color: '#fff', fontWeight: '700' }}>Preencher manualmente</Text>
            </Pressable>
            <Pressable
              style={[styles.primary, styles.flex, { backgroundColor: 'rgba(255,255,255,0.16)' }]}
              onPress={cancelAll}>
              <Icon name="checkCircle" color="#fff" size={18} />
              <Text style={{ color: '#fff', fontWeight: '700' }}>
                {sessionCount > 0 ? 'Pronto, voltar' : 'Cancelar'}
              </Text>
            </Pressable>
          </View>
          {!!error && <Text style={[styles.hint, { color: '#ffb4ab' }]}>{error}</Text>}
          {!!camError && camReady && (
            <Pressable onPress={() => setShowCamDetail((v) => !v)}>
              <Text style={[styles.hintSmall, { color: '#ffb4ab', textAlign: 'center' }]}>
                {showCamDetail ? camError : 'A leitura falhou uma vez. Toque para ver o motivo técnico.'}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {draft && (
        <View style={[styles.sheet, { backgroundColor: p.card }]}>
          <Text style={[styles.title, { color: p.ink }]}>Confirmar etiqueta</Text>
          <Text style={[styles.note, { color: p.mut }]}>{draft.note}</Text>
          <Text style={[styles.fieldLabel, { color: p.mut }]}>Produto</Text>
          <TextInput
            value={draft.name} placeholder="Nome do produto"
            placeholderTextColor={p.mut} autoFocus={!draft.name}
            onChangeText={(name) => setDraft({ ...draft, name })}
            style={[styles.input, { color: p.ink, borderColor: p.line }]}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[styles.fieldLabel, { color: p.mut }]}>Preço</Text>
              <TextInput
                value={draft.priceText} placeholder="Preço (ex.: 12,90)"
                placeholderTextColor={p.mut} keyboardType="decimal-pad"
                autoFocus={!!draft.name && !draft.priceText}
                onChangeText={(priceText) => setDraft({ ...draft, priceText })}
                style={[styles.input, { color: p.ink, borderColor: p.line }]}
              />
            </View>
            <View>
              <Text style={[styles.fieldLabel, { color: p.mut }]}>Quantidade</Text>
              <View style={[styles.qtyBox, { borderColor: p.line }]}>
                <Pressable style={[styles.qtyBtn, { backgroundColor: p.soft }]}
                  accessibilityLabel="Diminuir quantidade"
                  onPress={() => setDraft({ ...draft, qty: Math.max(1, draft.qty - 1) })}>
                  <Text style={{ color: p.ink, fontSize: 18 }}>−</Text>
                </Pressable>
                <Text style={{ color: p.ink, fontWeight: '700', minWidth: 28, textAlign: 'center' }}>
                  {draft.qty}
                </Text>
                <Pressable style={[styles.qtyBtn, { backgroundColor: p.soft }]}
                  accessibilityLabel="Aumentar quantidade"
                  onPress={() => setDraft({ ...draft, qty: draft.qty + 1 })}>
                  <Text style={{ color: p.ink, fontSize: 18 }}>+</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[styles.fieldLabel, { color: p.mut }]}>Tamanho</Text>
              <TextInput
                value={draft.size} placeholder="Tamanho (ex.: 5)"
                placeholderTextColor={p.mut} keyboardType="decimal-pad"
                onChangeText={(size) => setDraft({ ...draft, size })}
                style={[styles.input, { color: p.ink, borderColor: p.line }]}
              />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.fieldLabel, { color: p.mut }]}>Unidade</Text>
              <TextInput
                value={draft.unit} placeholder="Unidade (kg, L, un)"
                placeholderTextColor={p.mut}
                onChangeText={(unit) => setDraft({ ...draft, unit })}
                style={[styles.input, { color: p.ink, borderColor: p.line }]}
              />
            </View>
          </View>
          {parseMoney(draft.priceText) != null && (
            <Text style={[styles.note, { color: p.mut }]}>
              Total: {fmtBRL((parseMoney(draft.priceText) ?? 0) * draft.qty)}
            </Text>
          )}
          {!!error && <Text style={{ color: p.danger }}>{error}</Text>}
          <View style={styles.row}>
            <Pressable style={[styles.ghostBtn, { borderColor: p.line }]}
              onPress={() => { setDraft(null); setError(''); }}>
              <Text style={{ color: p.mut, fontWeight: '600' }}>Descartar</Text>
            </Pressable>
            <Pressable style={[styles.primary, styles.flex, { backgroundColor: p.accent }]}
              onPress={confirmDraft}>
              <Icon name="plus" color={p.onAccent} size={19} />
              <Text style={{ color: p.onAccent, fontWeight: '800' }}>
                {autoCapture ? 'Salvar e capturar próxima' : 'Adicionar à lista'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  topBar: {
    position: 'absolute', top: 44, left: 14, right: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  topTitle: { color: '#fff', fontWeight: '800', fontSize: 17 },
  chip: {
    backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999,
    paddingHorizontal: 12, minHeight: 42,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  chipActive: { backgroundColor: 'rgba(46,125,50,0.85)' },
  topTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  permissionIcon: {
    width: 72, height: 72, borderRadius: 23,
    alignItems: 'center', justifyContent: 'center',
  },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4, marginBottom: 6 },
  chipText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  hintBox: {
    position: 'absolute', left: 20, right: 20, bottom: 36, alignItems: 'center', gap: 8,
  },
  frame: {
    width: '86%', height: 158, marginBottom: 8,
    backgroundColor: 'rgba(0,0,0,0.14)', borderRadius: 20,
  },
  corner: {
    position: 'absolute', width: 30, height: 30,
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3.5, borderLeftWidth: 3.5, borderTopLeftRadius: 20 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3.5, borderRightWidth: 3.5, borderTopRightRadius: 20 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3.5, borderLeftWidth: 3.5, borderBottomLeftRadius: 20 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3.5, borderRightWidth: 3.5, borderBottomRightRadius: 20 },
  hint: { color: '#fff', fontWeight: '600', textAlign: 'center' },
  hintSmall: { color: '#ddd', fontSize: 13 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
    padding: 20, paddingBottom: 30, gap: 11,
  },
  title: { fontSize: 19, fontWeight: '800' },
  note: { fontSize: 13.5, lineHeight: 19 },
  input: {
    borderWidth: 1, borderRadius: 14, paddingHorizontal: 13,
    minHeight: 50, fontSize: 15.5,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
  qtyBox: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderRadius: 14, minHeight: 50,
  },
  qtyBtn: {
    width: 42, height: 48, alignItems: 'center', justifyContent: 'center',
  },
  primary: {
    borderRadius: 15, paddingHorizontal: 18, minHeight: 52,
    flexDirection: 'row', gap: 9,
    alignItems: 'center', justifyContent: 'center',
  },
  ghost: { padding: 10 },
  ghostBtn: {
    borderWidth: 1, borderRadius: 15, paddingHorizontal: 16, minHeight: 52,
    alignItems: 'center', justifyContent: 'center',
  },
});
