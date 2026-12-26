# Lista de Compras — histórico de versões

## 0.1.0-beta.11 (2026-12-26) — câmera que abre, sem piscar, e card garantido

### Corrigido
- Câmera da beta.10 (VisionCamera) não abriu no POCO do Gabriel
  ("A câmera não abriu neste aparelho"). Volta à expo-camera, que
  provou abrir e mostrar imagem na beta.8, removendo VisionCamera/
  worklets/Nitro/MLKit-vision (aplicativo mais leve). O piscar
  branco da beta.8 era a animação do obturador a cada captura de
  análise: agora animateShutter={false} + shutterSound:false,
  captura silenciosa de baixa qualidade só para o OCR no aparelho
  (@react-native-ml-kit/text-recognition), arquivo temporário
  apagado na hora, nunca na galeria. Só aceita nome+preço estáveis,
  confirmação/quantidade, salvando volta à próxima até cancelar
  manualmente, mesma etiqueta não recaptura até sair do quadro,
  botão manual, lanterna, contador e preenchimento manual.
  Erro de câmera/leitura mostra detalhe técnico ao tocar.
- Card de atualização não apareceu ao abrir mesmo com notificação
  entregue. Agora: confere ao abrir E a cada volta ao primeiro
  plano (sem espera de 5 minutos), não espera permissão de
  notificação para conferir, duas fontes redundantes (releases do
  GitHub + catálogo da loja, maior versão válida), falha de rede
  tenta de novo com espera crescente (3s a 90s) em vez de desistir
  calado, toque na notificação e notificação já na barra abrem o
  card sem exceção mesmo se a versão tinha sido dispensada, e
  "Depois" só dispensa aquela versão (maior reaparece). Lógica de
  decisão pura em src/updateLogic.ts com testes
  (src/updateLogic.test.mjs) cobrindo maior/igual/dispensada/nova
  maior após dispensar/falha e retry.

## 0.1.0-beta.10 (2026-12-26) — câmera profissional, sem tela preta

### Corrigido
- Tela preta na captura de etiqueta (teste do Gabriel na beta.9):
  o módulo de câmera caseiro (modules/label-camera) foi removido e
  substituído pela câmera profissional VisionCamera v5
  (react-native-vision-camera 5.2.5 + worklets + Nitro, compatível
  com Expo SDK 58 / React Native 0.88) com ML Kit de texto latino
  no aparelho (react-native-vision-camera-mlkit, só texto, sem
  código de barras nem outros idiomas). Mantida a opção 1 dele:
  análise em tempo real sem fotografar para procurar, sem clarão
  nem piscada; só aceita nome+preço estáveis, confirmação/
  quantidade, salvando volta à próxima até cancelar manualmente,
  mesma etiqueta não recaptura até sair do quadro, botão manual
  Ler etiqueta agora sem foto, lanterna, contador e preenchimento
  manual. Se a câmera falhar, mostra o caminho manual em vez de
  tela preta. Nenhum quadro vira arquivo nem vai para a galeria,
  sem nuvem e sem custo.

## 0.1.0-beta.9 (2026-12-26) — câmera sem fotografar e efeito do cartão

### Corrigido
- Câmera piscando branco ao procurar etiqueta (vídeo do Gabriel na
  beta.8): a captura automática tirava foto de verdade a cada
  tentativa de leitura. Agora, na opção 1 escolhida por ele, a
  câmera analisa os quadros da prévia em tempo real (módulo nativo
  local LabelCamera: CameraX ImageAnalysis + ML Kit no aparelho,
  sem ImageCapture). Nenhum obturador é disparado para analisar,
  então não há clarão nem piscada; só quando nome+preço se repetem
  estáveis ela aceita a etiqueta e abre confirmação/quantidade,
  salvando volta a procurar a próxima até cancelar manualmente.
  Botão manual continua (Ler etiqueta agora) usando o quadro atual,
  também sem foto. Nenhum quadro é salvo nem vai para a galeria.
- Efeito/animação do cartão da lista não aplicava na tela inicial:
  ondas, pontinhos e listras eram parados, as cores eram claras
  demais e o brilho não tinha âncora. Agora todos os efeitos
  aparecem e animam de verdade no cartão (discretos, atrás do
  conteúdo, parados com movimento reduzido), para listas novas e
  existentes, com prévia ao vivo na personalização da lista.

## 0.1.0-beta.8 (2026-12-26) — causa raiz da câmera

### Corrigido
- Permissão da câmera de verdade: no manifesto da beta.7 a
  permissão CAMERA estava marcada para remoção
  (tools:node="remove"), gerada pela configuração do seletor de
  foto de fundo, e apagava a permissão do leitor de etiqueta —
  por isso o botão Permitir câmera não liberava nada no aparelho.
  Configuração corrigida e compilação agora reprova se a
  permissão voltar marcada para remoção. Todo o resto da beta.7
  continua: personalização oculta com efeitos no cartão, avisos
  de nova versão e animações mais relaxadas.

## 0.1.0-beta.7 (2026-12-26) — câmera, personalização oculta e avisos

### Corrigido
- Permissão da câmera: o botão Permitir câmera agora pede a
  permissão de verdade. Se ela tiver sido negada de forma
  permanente (quando o Android não mostra mais o pedido), o botão
  vira Abrir configurações, leva direto às configurações do
  aplicativo para liberar em Permissões > Câmera e, ao voltar, a
  tela reconhece a liberação sozinha.
- Avisos de nova versão: a Lista de Compras agora se registra para
  receber notificação ao publicar beta nova (antes o registro
  estava desligado e a permissão só era pedida uma vez). A
  permissão é pedida de novo ao abrir enquanto der para pedir;
  em Configurações > Informações há o botão Avisos de nova versão
  para ativar ou abrir as configurações se estiver bloqueado.
  Toque na notificação abre a atualização dentro do aplicativo.
  Um aviso por versão, só versão maior que a última notificada.

### Novo
- Personalização da lista oculta por padrão ao criar e ao editar:
  toque em Personalizar esta lista para revelar cor, ícone e
  efeito do cartão, com expansão suave.
- Mais opções: 12 cores, 14 ícones (casa, favoritos, especial,
  café da manhã, presentes, trabalho e mais) e 6 efeitos do
  cartão na tela inicial — simples, brilho suave animado, ondas,
  pontinhos, listras e confete animado — discretos, sem atrapalhar
  a leitura e parados com movimento reduzido.

### Melhorado
- Animações de expansão, retração, troca de tela, cartões de
  atualização e O que mudou um pouco mais lentas e relaxadas em
  todo o aplicativo, sem saltinho nem tela fantasma, respeitando
  a personalização de animações e o movimento reduzido.
- Dados, conta, login, temas, categorias e etiqueta automática
  preservados. Sem código de barras.

## 0.1.0-beta.6 (2026-12-26) — correção urgente: app fechava ao abrir

### Corrigido
- Crash na abertura introduzido na beta.5: hooks de profundidade
  de tela (useRef/useEffect da transição) ficavam depois do
  retorno condicional de carregamento no App; ao terminar de
  carregar, o React quebrava com "Rendered more hooks than during
  the previous render" e o app voltava para a tela inicial.
  Hooks movidos para antes do retorno.
- Som ao marcar item (expo-audio) e foto de fundo
  (expo-image-picker) agora são carregados só ao usar, fora do
  caminho de abertura, com fallback silencioso. Funções mantidas.

## 0.1.0-beta.5 (2026-12-26) — correções do vídeo da beta.4

### Novo
- Categorias automáticas na ordem dos corredores do mercado
  (hortifruti, padaria, carnes e frios, laticínios, mercearia,
  bebidas, congelados, limpeza, higiene, pet e outros), com
  opção de desligar em Personalização > Compras e voltar à
  ordenação escolhida. Item sem categoria cai em Outros, sem
  bagunçar a lista; comprados ficam no grupo No carrinho.
- Cada lista com cor e ícone próprios, escolhíveis ao criar e ao
  editar (toque no nome da lista), visíveis no cartão e no topo.
- Foto de fundo da galeria em Personalização > Fundo e
  animações: foto salva no aparelho, com véu de contraste para
  leitura garantida, trocável e removível.
- Som e vibração ao marcar item, com som desligável em
  Personalização > Compras.
- Círculo com a foto do perfil da conta (foto real do Google
  quando houver; iniciais como reserva, nunca foto inventada)
  somente na página principal, tocando abre Perfil e conta.
  Nas Configurações o círculo não aparece.

### Melhorado
- Expansão corrigida de verdade: Finalizadas e as classes da
  Personalização (Aparência, Fundo e animações, Tela e leitura,
  Etiqueta e uso, Compras) expandem o conteúdo, com a setinha
  girando 180° e sem saltinho ao retrair. A causa era medir o
  conteúdo dentro do contêiner já colapsado em altura 0; agora a
  medição é feita fora do recorte.
- Animações de transição, expansão e retrocesso refeitas:
  avançar entra da direita, voltar entra da esquerda, sem tela
  fantasma sobreposta, sem textos misturados e sem piscada.
- Saudação da tela inicial com animação limpa: nenhuma letra
  apagada ou fora de ordem.
- Textos cortados com "…" corrigidos (subtítulos cabem ou foram
  encurtados com sentido) e cabeçalho da Personalização sem aperto.
- Engrenagem repetida removida de dentro de Configurações,
  Personalização, Perfil e Informações.
- Card com nome e e-mail removido do menu de Configurações.
- Dados, conta e login da beta.4 preservados.

## 0.1.0-beta.4 (2026-12-26) — etiqueta automática e Personalização

### Novo
- Captura de etiqueta automática: a câmera identifica a etiqueta
  sozinha e captura quando a leitura fica estável (mesmo nome e
  preço em leituras seguidas, sem capturar borrado nem a mesma
  etiqueta duas vezes), além do botão manual de fotografar.
  Confirmar nome/preço, escolher a quantidade, salvar e voltar
  automaticamente para capturar a próxima, repetindo até o usuário
  cancelar manualmente. Contador da sessão, lanterna, correção
  manual e preenchimento manual continuam; foto descartada, nunca
  na galeria. Sem código de barras.
- Configurações (engrenagem) com aba própria de Personalização,
  organizada por classes: Aparência (tema festivo, claro/escuro/do
  celular, cor de destaque), Fundo e animações (paisagem,
  animação, intensidade, animações da tela, saudação), Tela e
  leitura (espaçamento, tamanho das letras), Etiqueta e uso
  (captura automática, sensibilidade, vibração, sugestões) e
  Compras (ordenação padrão, confirmar ao finalizar), com
  restaurar padrões. Tudo salvo no aparelho.
- Menu de Configurações organizado: Personalização, Perfil e
  conta e Informações do aplicativo, cada um na sua página.

### Melhorado
- Animações de expansão corrigidas: painéis que expandem e
  retraem sem o saltinho ao voltar à posição original (o painel
  não desmonta mais ao fechar; altura animada em pixels).
- Escolha de temas saiu da tela inicial para Configurações >
  Personalização; Finalizadas continua na tela inicial.
- Ícone de configurações é uma engrenagem de verdade.
- Dados, conta e login da beta.3 preservados.

## 0.1.0-beta.3 (2026-12-26) — interfaces reorganizadas

### Melhorado
- Organização visual completa: hierarquia clara em todas as telas
  (login, tela inicial, lista, adicionar/editar item, escanear
  etiqueta, temas, finalizadas e conta), uma ação principal por
  tela, secundárias discretas, espaçamentos consistentes e tamanhos
  de toque confortáveis.
- Conjunto de ícones vetoriais consistente (mesmo estilo, peso e
  tamanho), um ícone próprio para cada ação e cada tema.
- Animações leves e bem distribuídas: entrada suave de tela,
  painéis com altura real, setinha girando, barra de progresso da
  compra animando; ícones estáticos, sem pulo, piscada ou
  duplicação; movimento reduzido respeitado.
- Tela inicial: Tema e Finalizadas lado a lado no mesmo tamanho,
  saudação discreta em uma linha, busca com ícone, cartões de lista
  com data e apagar no rodapé do cartão.
- Dentro da lista: andamento da compra com progresso, campos com
  rótulo, ordenação em uma linha só, editar/apagar por ícone e
  totais do carrinho e da lista na barra inferior limpa.
- Escanear etiqueta: moldura com cantos marcados, lanterna com
  ícone e confirmação com campos rotulados.
- Dados, conta e login da beta.2 preservados; nenhuma função
  removida e o código de barras continua fora.
- Testada pelo Gabriel no celular e aprovada ("Ficou bom, pode
  publicar"); publicada exatamente o APK testado, sem recompilar.

## 0.1.0-beta.2 (2026-12-26) — montada de forma mais profissional

### Novo
- Busca de listas na tela inicial.
- Sugestões de itens já comprados ao digitar, com último preço e
  unidade preenchidos.
- Histórico nas Finalizadas: média das últimas compras e variação
  da última em relação à anterior.
- Escanear outra etiqueta sem sair da tela, com contador da sessão.

### Melhorado
- Escanear etiqueta com confirmação e correção manual mais simples;
  foto descartada, nunca vai para a galeria.
- Adicionar/editar item com nome, preço, quantidade, tamanho e
  unidade editáveis na mesma tela.
- Item comprado vai para o fim; totais da lista e do carrinho sempre
  visíveis.
- APK mais leve (sem bibliotecas de emulador).
- Dados, conta e login da beta.1 preservados na atualização.

### Removido
- Código de barras por completo (botão, câmera contínua, leitura e
  aprendizado), a pedido do Gabriel: não funcionava como ele queria.

## 0.1.0-beta.1 (2026-12-26) — primeira versão beta

### Novo
- Primeira versão beta do aplicativo, a partir da base do site: listas
  com nome, itens, total e data; criar, renomear e apagar listas.
- Login com Google e com e-mail/senha (mesma conta dos outros
  aplicativos), sessão lembrada e listas salvas na nuvem.
- Itens com preço, quantidade, unidade automática e editável,
  ordenação, totais automáticos e marcar como comprado.
- Código de barras contínuo (Open Food Facts + aprendizado local,
  entrada manual, lanterna e contador da sessão).
- Escanear etiqueta pela câmera, com leitura no aparelho e foto
  descartada (não vai para a galeria).
- Finalizar compra e Finalizadas (reabrir, apagar, somente leitura).
- Temas festivos com paisagem animada de fundo, saudação discreta com
  letras animando em loop e tema Padrão seguindo a festividade mais
  próxima.
- Atualização dentro do próprio aplicativo, com card de nova versão
  na abertura, download com progresso real, "O que mudou" na versão
  recém-instalada e notificação de atualização.

### Melhorado
- Ícones Tema/Finalizadas pequenos, meio quadrados, no topo, com
  setinha girando; painéis com animação leve, sem sobreposição.

> Versão beta: fica assim, com selo BETA no app, até o Gabriel testar
> no celular e aprovar a versão estável.
