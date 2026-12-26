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

## Pendências antes do primeiro build publicado

Feito em 2026-12-26: repositório público `i3ieel/lista-de-compras`
criado pelo Gabriel; token fine-grained atualizado por ele para
todos os repositórios (atuais e futuros) com criação de repositório,
sem Administração; código completo subido; keystore própria
(PKCS12, alias `listadecompras`) gerada direto nos secrets do
repositório, sem cópia em disco/chat — SHA-1
`D1:BA:57:99:A6:4B:6F:D5:51:E7:67:F3:20:85:9C:9C:0D:B3:2A:31`.
Atenção: os secrets são a única cópia da chave; decisão sobre cópia
de segurança pendente com o Gabriel.

Falta (passo do Gabriel): registrar o app Android
`com.gabriel.listadecompras` no Firebase (projeto
`calendario-de-escala-v1`, Spark gratuito) com o SHA-1 acima e
baixar/enviar o `google-services.json` final. Depois: ligar o
arquivo/`appId`, compilar no GitHub Actions e publicar a prerelease
`v0.1.0-beta.1` com `Lista-de-Compras.apk`.

## Verificações locais (código, não prova no celular)

- `npx tsc --noEmit` limpo; `npx expo-doctor` 19/20 (único aviso:
  `@react-native-ml-kit/text-recognition` não testado na New
  Architecture pelo diretório do React Native).
- `npx expo export --platform android` gerou o bundle.
- Câmera, OCR, login Google e instalação só se provam no celular.
