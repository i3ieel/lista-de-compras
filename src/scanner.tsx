// Scanner da Lista de Compras (beta), dois modos na mesma câmera:
// 1) Código de barras contínuo: apontou, reconheceu (vibração),
//    consulta aprendizado local -> Open Food Facts, confirma preço e
//    quantidade e já aponta para o próximo, sem fechar a câmera.
//    Contador da sessão, lanterna e entrada manual do número.
// 2) Escanear etiqueta: fotografa a etiqueta, lê nome/preço/unidade
//    com OCR no próprio aparelho (ML Kit), a foto é apagada em
//    seguida (não vai para a galeria) e o usuário só confirma a
//    quantidade. Se a leitura falhar, campos manuais editáveis.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, Vibration, View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import {
  AppData, Item, LearnedProduct, detectUnit, fmtBRL, lookupBarcodeOnline,
  parseLabelText, parseMoney, uid,
} from './lib';
import type { Palette } from './theme';

export type ScannerMode = 'barcode' | 'label';

interface Draft {
  name: string; priceText: string; qty: number; size: string; unit: string;
  barcode?: string; note: string;
}

export function ScannerScreen({
  mode, palette, data, onAdd, onLearn, onClose,
}: {
  mode: ScannerMode;
  palette: Palette;
  data: AppData;
  onAdd: (item: Item) => void;
  onLearn: (p: LearnedProduct) => void;
  onClose: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [sessionCount, setSessionCount] = useState(0);
  const [error, setError] = useState('');
  const cameraRef = useRef<CameraView | null>(null);
  const lastCode = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const p = palette;

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permission?.granted]);

  const openDraftForCode = useCallback(async (code: string) => {
    const clean = code.replace(/\D/g, '');
    if (!clean || busy || draft) return;
    setBusy(true); setError('');
    try {
      Vibration.vibrate(60);
      const learned = data.learned[clean];
      if (learned) {
        setDraft({
          name: learned.name, size: learned.size, unit: learned.unit, qty: 1,
          priceText: learned.lastPrice != null
            ? learned.lastPrice.toFixed(2).replace('.', ',') : '',
          barcode: clean, note: 'Reconhecido do seu histórico. Confira o preço.',
        });
        return;
      }
      const hit = await lookupBarcodeOnline(clean);
      if (hit) {
        setDraft({
          name: hit.name, size: hit.size, unit: hit.unit, qty: 1, priceText: '',
          barcode: clean, note: 'Produto encontrado no banco público. Informe o preço da etiqueta.',
        });
      } else {
        setDraft({
          name: '', size: '', unit: 'un', qty: 1, priceText: '', barcode: clean,
          note: 'Código não encontrado no banco. Preencha uma vez e ele aprende.',
        });
      }
    } finally { setBusy(false); }
  }, [busy, draft, data.learned]);

  const onBarcodeScanned = useCallback(({ data: code }: { data: string }) => {
    if (mode !== 'barcode' || draft || busy) return;
    const now = Date.now();
    if (lastCode.current.code === code && now - lastCode.current.at < 2500) return;
    lastCode.current = { code, at: now };
    void openDraftForCode(code);
  }, [mode, draft, busy, openDraftForCode]);

  const takeLabelPhoto = useCallback(async () => {
    if (busy || draft || !cameraRef.current) return;
    setBusy(true); setError('');
    let uri: string | undefined;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      uri = photo?.uri;
      if (!uri) throw new Error('no-photo');
      let text = '';
      try {
        // OCR no aparelho; módulo nativo ausente (Expo Go) cai no manual.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const TextRecognition = require('@react-native-ml-kit/text-recognition').default;
        const result = await TextRecognition.recognize(uri);
        text = String(result?.text ?? '');
      } catch { text = ''; }
      const hit = parseLabelText(text);
      Vibration.vibrate(60);
      setDraft({
        name: hit.name, size: hit.size, unit: hit.unit, qty: 1,
        priceText: hit.price != null ? hit.price.toFixed(2).replace('.', ',') : '',
        note: hit.name || hit.price != null
          ? 'Li a etiqueta. Confira nome, preço e quantidade.'
          : 'Não consegui ler a etiqueta. Preencha os campos abaixo.',
      });
    } catch {
      setError('Não consegui fotografar agora. Tente de novo.');
    } finally {
      // A foto é descartada: nunca vai para a galeria.
      if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
      setBusy(false);
    }
  }, [busy, draft]);

  const confirmDraft = () => {
    if (!draft) return;
    const name = draft.name.trim();
    const price = parseMoney(draft.priceText);
    if (!name) { setError('Informe o nome do produto.'); return; }
    if (price == null) { setError('Informe o preço, por exemplo 12,90.'); return; }
    const det = draft.size ? { size: draft.size, unit: draft.unit } : detectUnit(name);
    onAdd({
      id: uid(), name, price, qty: Math.max(1, draft.qty),
      size: det.size, unit: det.unit, bought: false,
      barcode: draft.barcode, createdAt: Date.now(),
    });
    if (draft.barcode) {
      onLearn({
        barcode: draft.barcode, name, size: det.size, unit: det.unit,
        lastPrice: price, updatedAt: Date.now(),
      });
    }
    setSessionCount((c) => c + 1);
    setDraft(null); setManualCode(''); setError('');
    lastCode.current = { code: '', at: 0 };
  };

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
        <Text style={[styles.title, { color: p.ink }]}>Permissão da câmera</Text>
        <Text style={[styles.note, { color: p.mut, textAlign: 'center' }]}>
          A Lista de Compras usa a câmera só para ler o código de barras e a
          etiqueta dos produtos. A foto da etiqueta é descartada depois da leitura.
        </Text>
        <Pressable style={[styles.primary, { backgroundColor: p.accent }]}
          onPress={() => requestPermission().catch(() => {})}>
          <Text style={{ color: p.onAccent, fontWeight: '700' }}>Permitir câmera</Text>
        </Pressable>
        <Pressable onPress={onClose} style={styles.ghost}>
          <Text style={{ color: p.mut }}>Voltar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: '#000' }]}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={
          mode === 'barcode'
            ? { barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] }
            : undefined
        }
        onBarcodeScanned={mode === 'barcode' && !draft ? onBarcodeScanned : undefined}
      />
      <View style={styles.topBar}>
        <Pressable onPress={onClose} style={styles.chip} accessibilityLabel="Fechar scanner">
          <Text style={styles.chipText}>‹ Voltar</Text>
        </Pressable>
        <Text style={styles.topTitle}>
          {mode === 'barcode' ? 'Código de barras' : 'Escanear etiqueta'}
        </Text>
        <Pressable onPress={() => setTorch((t) => !t)} style={styles.chip}
          accessibilityLabel="Lanterna">
          <Text style={styles.chipText}>{torch ? 'Lanterna ligada' : 'Lanterna'}</Text>
        </Pressable>
      </View>

      {!draft && (
        <View style={styles.hintBox}>
          <View style={styles.frame} />
          <Text style={styles.hint}>
            {busy
              ? 'Lendo…'
              : mode === 'barcode'
                ? 'Aponte para o código de barras do produto'
                : 'Enquadre a etiqueta e toque em Fotografar'}
          </Text>
          {sessionCount > 0 && (
            <Text style={styles.hintSmall}>
              {sessionCount} {sessionCount === 1 ? 'item adicionado' : 'itens adicionados'} nesta sessão
            </Text>
          )}
          {mode === 'label' && (
            <Pressable
              style={[styles.primary, { backgroundColor: p.accent, marginTop: 12 }]}
              onPress={takeLabelPhoto} disabled={busy}>
              <Text style={{ color: p.onAccent, fontWeight: '700' }}>
                {busy ? 'Lendo a etiqueta…' : 'Fotografar etiqueta'}
              </Text>
            </Pressable>
          )}
          {mode === 'barcode' && (
            <View style={styles.manualRow}>
              <TextInput
                value={manualCode} onChangeText={setManualCode}
                placeholder="Ou digite o número do código"
                placeholderTextColor="#bbb" keyboardType="numeric"
                style={styles.manualInput} returnKeyType="search"
                onSubmitEditing={() => void openDraftForCode(manualCode)}
              />
              <Pressable style={[styles.primary, { backgroundColor: p.accent }]}
                onPress={() => void openDraftForCode(manualCode)} disabled={busy}>
                <Text style={{ color: p.onAccent, fontWeight: '700' }}>Buscar</Text>
              </Pressable>
            </View>
          )}
          {!!error && <Text style={[styles.hint, { color: '#ffb4ab' }]}>{error}</Text>}
        </View>
      )}

      {draft && (
        <View style={[styles.sheet, { backgroundColor: p.card }]}>
          <Text style={[styles.title, { color: p.ink }]}>Confirmar item</Text>
          <Text style={[styles.note, { color: p.mut }]}>{draft.note}</Text>
          {!!draft.barcode && (
            <Text style={[styles.note, { color: p.mut }]}>Código {draft.barcode}</Text>
          )}
          <TextInput
            value={draft.name} placeholder="Nome do produto"
            placeholderTextColor={p.mut}
            onChangeText={(name) => setDraft({ ...draft, name })}
            style={[styles.input, { color: p.ink, borderColor: p.line }]}
          />
          <View style={styles.row}>
            <TextInput
              value={draft.priceText} placeholder="Preço (ex.: 12,90)"
              placeholderTextColor={p.mut} keyboardType="decimal-pad"
              onChangeText={(priceText) => setDraft({ ...draft, priceText })}
              style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]}
            />
            <View style={styles.qtyBox}>
              <Pressable style={[styles.qtyBtn, { backgroundColor: p.soft }]}
                onPress={() => setDraft({ ...draft, qty: Math.max(1, draft.qty - 1) })}>
                <Text style={{ color: p.ink, fontSize: 18 }}>−</Text>
              </Pressable>
              <Text style={{ color: p.ink, fontWeight: '700', minWidth: 28, textAlign: 'center' }}>
                {draft.qty}
              </Text>
              <Pressable style={[styles.qtyBtn, { backgroundColor: p.soft }]}
                onPress={() => setDraft({ ...draft, qty: draft.qty + 1 })}>
                <Text style={{ color: p.ink, fontSize: 18 }}>+</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.row}>
            <TextInput
              value={draft.size} placeholder="Tamanho (ex.: 5)"
              placeholderTextColor={p.mut} keyboardType="decimal-pad"
              onChangeText={(size) => setDraft({ ...draft, size })}
              style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]}
            />
            <TextInput
              value={draft.unit} placeholder="Unidade (kg, L, un)"
              placeholderTextColor={p.mut}
              onChangeText={(unit) => setDraft({ ...draft, unit })}
              style={[styles.input, styles.flex, { color: p.ink, borderColor: p.line }]}
            />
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
              <Text style={{ color: p.mut, fontWeight: '600' }}>
                {mode === 'barcode' ? 'Descartar e continuar' : 'Descartar'}
              </Text>
            </Pressable>
            <Pressable style={[styles.primary, styles.flex, { backgroundColor: p.accent }]}
              onPress={confirmDraft}>
              <Text style={{ color: p.onAccent, fontWeight: '700' }}>
                Adicionar{mode === 'barcode' ? ' e continuar' : ''}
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
    paddingHorizontal: 12, paddingVertical: 8,
  },
  chipText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  hintBox: {
    position: 'absolute', left: 20, right: 20, bottom: 36, alignItems: 'center', gap: 8,
  },
  frame: {
    width: '82%', height: 150, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)',
    borderRadius: 18, marginBottom: 6,
  },
  hint: { color: '#fff', fontWeight: '600', textAlign: 'center' },
  hintSmall: { color: '#ddd', fontSize: 13 },
  manualRow: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 8 },
  manualInput: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', color: '#fff', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10,
  },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 10,
  },
  title: { fontSize: 19, fontWeight: '800' },
  note: { fontSize: 13.5, lineHeight: 19 },
  input: {
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11,
    fontSize: 15,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
  qtyBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qtyBtn: {
    width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  primary: {
    borderRadius: 14, paddingHorizontal: 18, paddingVertical: 13, alignItems: 'center',
  },
  ghost: { padding: 10 },
  ghostBtn: {
    borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13,
    alignItems: 'center',
  },
});
