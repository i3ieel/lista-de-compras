// Testes puros da decisão do card de atualização.
// Rodar: node --experimental-strip-types src/updateLogic.test.mjs
import assert from 'node:assert';
import {
  isNewerVersion, pickNewestVersion, shouldShowUpdateCard, shouldRetryCheck,
} from './updateLogic.ts';

const cur = '0.1.0-beta.10';
// versão maior / igual / menor
assert.equal(isNewerVersion('0.1.0-beta.11', cur), true);
assert.equal(isNewerVersion(cur, cur), false);
assert.equal(isNewerVersion('0.1.0-beta.9', cur), false);
assert.equal(isNewerVersion('0.1.0', cur), true); // estável > beta
assert.equal(isNewerVersion('lixo', cur), false);
// maior entre fontes
assert.equal(pickNewestVersion(['0.1.0-beta.9', '0.1.0-beta.11', null]), '0.1.0-beta.11');
assert.equal(pickNewestVersion([null, undefined]), null);
// card aparece com versão maior
assert.equal(shouldShowUpdateCard({ foundVersion: '0.1.0-beta.11', currentVersion: cur, dismissedVersion: null }), true);
// igual não aparece
assert.equal(shouldShowUpdateCard({ foundVersion: cur, currentVersion: cur, dismissedVersion: null }), false);
// fechado nesta versão não volta
assert.equal(shouldShowUpdateCard({ foundVersion: '0.1.0-beta.11', currentVersion: cur, dismissedVersion: '0.1.0-beta.11' }), false);
// nova maior após fechar reaparece
assert.equal(shouldShowUpdateCard({ foundVersion: '0.1.0-beta.12', currentVersion: cur, dismissedVersion: '0.1.0-beta.11' }), true);
// toque na notificação mostra mesmo dispensada
assert.equal(shouldShowUpdateCard({ foundVersion: '0.1.0-beta.11', currentVersion: cur, dismissedVersion: '0.1.0-beta.11', fromNotification: true }), true);
// falha de rede: tenta de novo; sucesso das duas fontes encerra
assert.equal(shouldRetryCheck({ foundVersion: null, sourcesOk: 0, sourcesTotal: 2, attempt: 0 }), true);
assert.equal(shouldRetryCheck({ foundVersion: null, sourcesOk: 1, sourcesTotal: 2, attempt: 1 }), true);
assert.equal(shouldRetryCheck({ foundVersion: null, sourcesOk: 2, sourcesTotal: 2, attempt: 0 }), false);
assert.equal(shouldRetryCheck({ foundVersion: '0.1.0-beta.11', sourcesOk: 1, sourcesTotal: 2, attempt: 0 }), false);
assert.equal(shouldRetryCheck({ foundVersion: null, sourcesOk: 0, sourcesTotal: 2, attempt: 99 }), false);
console.log('updateLogic: todos os testes passaram');
