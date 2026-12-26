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

/** Notas embutidas da 0.1.0-beta.5 (markdown simples: ## e -). */
export const BUNDLED_NOTES: string = `Nova versão beta da Lista de Compras, corrigindo os problemas que você viu no vídeo da beta.4. Ainda é versão de teste, e o seu retorno ajuda a corrigir nas próximas.

## Novo

- Itens agrupados por corredores do mercado: hortifruti, carnes, limpeza, bebidas e mais, na ordem de passar pegando. Dá para desligar em Personalização > Compras.
- Cada lista com cor e ícone próprios, ao criar e ao editar, para reconhecer Casa, Churrasco e Trabalho de relance.
- Foto da sua galeria como fundo do aplicativo, com véu para ler bem, em Personalização > Fundo e animações.
- Som e vibração ao marcar item no carrinho, desligável nas personalizações.
- Círculo com a foto do seu perfil na página principal: toque nele para abrir Perfil e conta. Nas Configurações ele não aparece, porque lá já tem o Perfil e conta.

## Melhorado

- Finalizadas e as classes da Personalização agora expandem e retraem de verdade, com a setinha girando suave e sem saltinho ao voltar.
- Transições entre telas refeitas: avançar e voltar sem tela fantasma, sem textos misturados e sem piscada.
- Saudação da tela inicial com animação limpa, sem letras apagadas.
- Textos que estavam cortados agora cabem, e a engrenagem repetida dentro das Configurações saiu.
- O card com nome e e-mail saiu do menu de Configurações.
- Suas listas, conta e login continuam como estavam: nada foi perdido na atualização.`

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
