// Escanear etiqueta: fotografa a etiqueta da prateleira, lê
// nome/preço/unidade com OCR no próprio aparelho (ML Kit), a foto é
// apagada em seguida (não vai para a galeria) e o usuário confirma
// nome, preço e quantidade, corrigindo o que precisar. Se a leitura
// falhar, os campos manuais já vêm abertos. Depois de adicionar, dá
// para escanear outra etiqueta sem sair da tela.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, Vibration, View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import {
  Item, detectUnit, fmtBRL, parseLabelText, parseMoney, uid,
} from './lib';
import type { Palette } from './theme';
import { Icon } from './icons';

interface Draft {
  name: string; priceText: string; qty: number; size: string; unit: string;
  note: string;
}

export function LabelScannerScreen({
  palette, onAdd, onClose,
}: {
  palette: Palette;
  onAdd: (item: Item) => void;
  onClose: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [addedName, setAddedName] = useState('');
  const [sessionCount, setSessionCount] = useState(0);
  const [error, setError] = useState('');
  const cameraRef = useRef<CameraView | null>(null);
  const p = palette;

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permission?.granted]);

  const takeLabelPhoto = useCallback(async () => {
    if (busy || draft || !cameraRef.current) return;
    setBusy(true); setError(''); setAddedName('');
    let uri: string | undefined;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      uri = photo?.uri;
      if (!uri) throw new Error('no-photo');
      let text = '';
      try {
        // OCR no aparelho; módulo nativo ausente cai no manual.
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
    const det = draft.size ? { size: draft.size, unit: draft.unit || 'un' } : detectUnit(name);
    onAdd({
      id: uid(), name, price, qty: Math.max(1, draft.qty),
      size: det.size, unit: det.unit, bought: false, createdAt: Date.now(),
    });
    Vibration.vibrate(40);
    setSessionCount((c) => c + 1);
    setAddedName(name);
    setDraft(null); setError('');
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
        <View style={[styles.permissionIcon, { backgroundColor: p.soft }]}>
          <Icon name="camera" color={p.accentDark} size={34} />
        </View>
        <Text style={[styles.title, { color: p.ink }]}>Permissão da câmera</Text>
        <Text style={[styles.note, { color: p.mut, textAlign: 'center' }]}>
          A Lista de Compras usa a câmera só para ler a etiqueta dos
          produtos. A foto é descartada depois da leitura e não vai
          para a galeria.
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
      />
      <View style={styles.topBar}>
        <Pressable onPress={onClose} style={styles.chip} accessibilityLabel="Voltar">
          <Icon name="back" color="#fff" size={19} />
          <Text style={styles.chipText}>Voltar</Text>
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
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
          </View>
          <Text style={styles.hint}>
            {busy ? 'Lendo a etiqueta…' : 'Enquadre a etiqueta e toque em Fotografar'}
          </Text>
          {!!addedName && (
            <Text style={[styles.hint, { color: '#9fe8b4' }]}>
              ✓ {addedName} entrou na lista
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
              {busy ? 'Lendo a etiqueta…' : addedName ? 'Escanear outra etiqueta' : 'Fotografar etiqueta'}
            </Text>
          </Pressable>
          {!!addedName && (
            <Pressable style={[styles.primary, { backgroundColor: 'rgba(255,255,255,0.16)', alignSelf: 'stretch' }]}
              onPress={onClose}>
              <Icon name="checkCircle" color="#fff" size={19} />
              <Text style={{ color: '#fff', fontWeight: '700' }}>Pronto, voltar para a lista</Text>
            </Pressable>
          )}
          {!!error && <Text style={[styles.hint, { color: '#ffb4ab' }]}>{error}</Text>}
        </View>
      )}

      {draft && (
        <View style={[styles.sheet, { backgroundColor: p.card }]}>
          <Text style={[styles.title, { color: p.ink }]}>Confirmar item</Text>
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
              <Text style={{ color: p.onAccent, fontWeight: '800' }}>Adicionar à lista</Text>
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
    borderColor: '#fff',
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
