# Lista de Compras (beta)

Aplicativo nativo (React Native/Expo) da Lista de Compras do Gabriel,
a partir da base do site. Começa em versão **beta**
(`0.1.0-beta.1`, selo BETA no app) até ele aprovar a estável.

- Pacote Android: `com.gabriel.listadecompras`
- Login: Google + e-mail/senha, Firebase Spark (grátis, sem cartão),
  mesmo projeto dos outros aplicativos (`calendario-de-escala-v1`);
  dados em `users/{uid}.listaCompras` no Firestore.
- Atualização: card de nova versão ao abrir, download com progresso
  real e instalação dentro do app, lendo as releases de
  `i3ieel/lista-de-compras` (prereleases beta aceitas). Notificação
  por checagem em segundo plano a cada 15 min, uma vez por versão
  maior que a última notificada. Push instantâneo desligado por
  enquanto (servidor da loja ainda não conhece este app; a listagem
  na i3-Store continua "Em breve" até aprovação do Gabriel).
- Compilação: GitHub Actions manual (`.github/workflows/build-local.yml`),
  Gradle com keystore própria nos secrets do repositório. Publicar a
  release a cada compilação para a atualização aparecer.

## Pendências antes do primeiro build publicado (passos do Gabriel)

1. Criar o repositório público `i3ieel/lista-de-compras` e incluir
   ele no escopo do token (Contents e Workflows, leitura e escrita;
   Actions leitura).
2. Registrar o app Android `com.gabriel.listadecompras` no Firebase
   (projeto `calendario-de-escala-v1`), com o SHA-1 da chave de
   assinatura, e baixar o `google-services.json` final.
3. Guardar a keystore própria nos secrets do repositório
   (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) — nunca no chat.

## Verificações locais (código, não prova no celular)

- `npx tsc --noEmit` limpo; `npx expo-doctor` 19/20 (único aviso:
  `@react-native-ml-kit/text-recognition` não testado na New
  Architecture pelo diretório do React Native).
- `npx expo export --platform android` gerou o bundle.
- Câmera, OCR, login Google e instalação só se provam no celular.
