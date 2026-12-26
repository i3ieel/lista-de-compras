// Card "O que mudou" da Lista de Compras (beta).
//
// Mostra uma vez por versão instalada NESTE aparelho — inclusive na
// primeira instalação, para a pessoa saber que é beta e o que já
// funciona. Guardamos a última versão vista no AsyncStorage; quando
// a versão instalada muda (atualização), o card volta uma vez.
// As notas são embutidas (BUNDLED_NOTES) e devem ser atualizadas a
// cada release, junto com a versão do app.json.
import { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import appConfig from '../app.json';

// Cores locais do módulo (sem importar Palette de outro módulo).
const GREEN = '#1e7d46';
const GOLD = '#f2b705';

const CURRENT_VERSION: string = String((appConfig.expo as any)?.version ?? '0.0.0');
const SEEN_KEY = 'lista-compras:whatsnew-seen-version';
const IS_BETA = /-beta\.\d+$/i.test(CURRENT_VERSION);

/** Notas embutidas da 0.1.0-beta.1 (markdown simples: ## e -). */
export const BUNDLED_NOTES: string = `Esta é a primeira versão beta da Lista de Compras como aplicativo de verdade, a partir do site. Ainda é uma versão de teste: pode ter falhas, e o seu retorno ajuda a corrigir nas próximas.

## Novo

- Aplicativo nativo (beta): a Lista de Compras agora instala no celular e atualiza dentro do próprio aplicativo, sem precisar baixar arquivo por fora.
- Login com Google ou e-mail e senha, com a conta lembrada neste aparelho.
- Suas listas na nuvem: entram na sua conta e voltam ao trocar de celular ou reinstalar.
- Código de barras contínuo: aponte a câmera e vá lendo os produtos um atrás do outro, com nome buscado automaticamente.
- Escanear etiqueta: fotografe a etiqueta da prateleira e o aplicativo lê o nome e o preço para você.
- Temas festivos com paisagem animada, que mudam conforme a época do ano.
- Atualização dentro do aplicativo: quando sair uma versão nova (beta ou estável), o aplicativo avisa ao abrir e na barra de notificações, baixa com progresso real e instala mantendo sua conta e suas listas.

## Melhorado

- Listas com nome, quantidade de itens, total e data nos cards da tela inicial.
- Itens com preço, quantidade e detecção automática da unidade, com ordenação e totais automáticos.
- Finalizar compra com confirmação: a compra sai da tela inicial com data e hora, fica guardada para consulta e pode ser reaberta.`;

/**
 * true só quando a versão instalada ainda não foi vista NESTE
 * aparelho. Na primeira instalação também mostra uma vez.
 */
export async function shouldShowWhatsNew(): Promise<boolean> {
  try {
    const seen = await AsyncStorage.getItem(SEEN_KEY);
    return seen !== CURRENT_VERSION;
  } catch {
    return false;
  }
}

export async function markWhatsNewSeen(): Promise<void> {
  await AsyncStorage.setItem(SEEN_KEY, CURRENT_VERSION).catch(() => {});
}

/** Card "O que mudou": renderiza BUNDLED_NOTES de forma simples
 *  (títulos ##, itens - e parágrafos), selo BETA quando a versão é
 *  beta, e o botão Entendi marca como visto e fecha. */
export function WhatsNewCard({ dark = false, onClose }: {
  dark?: boolean;
  onClose: () => void;
}) {
  const closedRef = useRef(false);
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(26)).current;
  const scale = useRef(new Animated.Value(0.97)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
      Animated.timing(rise, {
        toValue: 0, duration: 480, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1, duration: 480, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true,
      }),
    ]).start();
  }, [fade, rise, scale]);

  const close = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    void markWhatsNewSeen();
    onClose();
  }, [onClose]);

  const titleColor = dark ? '#ffffff' : '#0c2b20';
  const bodyColor = dark ? '#d7e8de' : '#40534a';
  const mutedColor = dark ? '#9db3a4' : '#6b7a72';

  // Renderização simples do markdown embutido, linha a linha.
  const lines = BUNDLED_NOTES.split(/\r?\n/);
  const blocks = lines.map((raw, i) => {
    const line = raw.trim();
    if (!line) return null;
    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) {
      return (
        <Text key={i} style={{
          color: GREEN, fontWeight: '900', fontSize: 15, letterSpacing: 0.4,
          marginTop: 18, marginBottom: 2,
        }}>
          {heading[1].toUpperCase()}
        </Text>
      );
    }
    if (/^[-*•]\s+/.test(line)) {
      return (
        <View key={i} style={{ flexDirection: 'row', gap: 9, marginTop: 9 }}>
          <Text style={{ color: GREEN, fontWeight: '900', fontSize: 16, lineHeight: 22 }}>✓</Text>
          <Text style={{ flex: 1, flexShrink: 1, color: bodyColor, fontSize: 16, lineHeight: 22 }}>
            {line.replace(/^[-*•]\s+/, '')}
          </Text>
        </View>
      );
    }
    return (
      <Text key={i} style={{ color: bodyColor, fontSize: 16, lineHeight: 22, marginTop: 10 }}>
        {line}
      </Text>
    );
  });

  return (
    <Modal transparent visible animationType="none" onRequestClose={close}>
      <Animated.View style={{
        flex: 1, backgroundColor: 'rgba(3, 18, 12, 0.62)',
        justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 28, opacity: fade,
      }}>
        <Animated.View accessibilityViewIsModal style={{
          width: '100%', maxWidth: 520, alignSelf: 'center', maxHeight: '100%',
          backgroundColor: dark ? '#10251c' : '#ffffff', borderRadius: 24, padding: 20,
          borderWidth: 1.5, borderColor: 'rgba(242,183,5,0.65)',
          shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 }, elevation: 12,
          transform: [{ translateY: rise }, { scale }],
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={{ color: GREEN, fontWeight: '900', fontSize: 13, letterSpacing: 0.4 }}>
              LISTA DE COMPRAS · VERSÃO {CURRENT_VERSION}
            </Text>
            {IS_BETA && (
              <View style={{
                backgroundColor: GOLD, borderRadius: 999,
                paddingHorizontal: 9, paddingVertical: 3,
              }}>
                <Text style={{ color: '#3a2c00', fontWeight: '900', fontSize: 11, letterSpacing: 0.8 }}>
                  BETA
                </Text>
              </View>
            )}
          </View>
          <Text style={{ color: titleColor, fontWeight: '900', fontSize: 26, marginTop: 5 }}>
            O que mudou 🎉
          </Text>
          {IS_BETA && (
            <Text style={{ color: mutedColor, fontSize: 14, lineHeight: 20, marginTop: 4 }}>
              Versão beta, ainda em teste — obrigado por testar!
            </Text>
          )}
          <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator nestedScrollEnabled>
            {blocks}
          </ScrollView>
          <View style={{ flexDirection: 'row', marginTop: 18 }}>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Entendi"
              style={({ pressed }) => ({
                flex: 1, minHeight: 52, borderRadius: 16,
                alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
                backgroundColor: GREEN, opacity: pressed ? 0.88 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              })}>
              <Text style={{ color: '#ffffff', fontWeight: '900', fontSize: 16 }}>Entendi</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
