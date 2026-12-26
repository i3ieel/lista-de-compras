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

## Primeiro build publicado

Feito em 2026-12-26: repositório público `i3ieel/lista-de-compras`
criado pelo Gabriel; token fine-grained atualizado por ele para
todos os repositórios (atuais e futuros) com criação de repositório,
sem Administração; código completo subido; keystore própria
(PKCS12, alias `listadecompras`) gerada direto nos secrets do
repositório, sem cópia em disco/chat — SHA-1
`D1:BA:57:99:A6:4B:6F:D5:51:E7:67:F3:20:85:9C:9C:0D:B3:2A:31`.
Atenção: os secrets são a única cópia da chave; decisão sobre cópia
de segurança pendente com o Gabriel.

Feito em 2026-12-26 (acesso limitado ao Firebase): conta de serviço
`biel-firebase-apps@calendario-de-escala-v1.iam.gserviceaccount.com`
sem chave, papel personalizado mínimo (só registrar app, cadastrar
SHA-1 e baixar configuração; sem Auth de usuários, Firestore,
regras ou cobrança) e federação de identidade confiando só em
workflows de repositórios do dono `i3ieel`
(provider `projects/610370187971/locations/global/workloadIdentityPools/github-biel/providers/github`).
O workflow `.github/workflows/firebase-register.yml` registrou
`com.gabriel.listadecompras` com o SHA-1 acima, baixou e commitou o
`google-services.json` (appId
`1:610370187971:android:f5686b4e47bff20cd52876`), ligado em
`app.json` (`android.googleServicesFile`) e `src/firebase.ts`.
Apps futuros no mesmo projeto: copiar o workflow trocando
pacote/nome/SHA-1, sem passo manual do Gabriel.

## Verificações locais (código, não prova no celular)

- `npx tsc --noEmit` limpo; `npx expo-doctor` 19/20 (único aviso:
  `@react-native-ml-kit/text-recognition` não testado na New
  Architecture pelo diretório do React Native).
- `npx expo export --platform android` gerou o bundle.
- Câmera, OCR, login Google e instalação só se provam no celular.

## Beta publicada

- Prerelease `v0.1.0-beta.1` publicada em 2026-12-26 com
  `Lista-de-Compras.apk` (142.674.615 bytes), compilada no GitHub
  Actions (run 51951506767) e assinada com a chave própria
  (SHA-1 conferido no APK). Listagem na i3-Store continua
  "Em breve" até o Gabriel testar no celular e aprovar.
