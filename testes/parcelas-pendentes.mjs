// AppRocha | Ensaio local com dados inventados, sem serviços externos.
// Guardar em testes/parcelas-pendentes.mjs e executar na raiz do projeto
// node --test testes/parcelas-pendentes.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ambito, lavados } from '../js/aplicacoes.js';

function simular(produto) {
  const todas = ['A', 'B'];
  const alvo = { k: 'ped', nome: 'Pedrado', serve: texto => /pedrad|venturi/i.test(texto) };
  const passagem = (id, data, produto) => ({
    id, data, estado: 'Realizado', parcelas: todas,
    produtos: [{ nome: id, ini: 'Pedrado', ...produto }]
  });
  const a = passagem('anterior', '2026-03-24', { parcelas: todas });
  const b = passagem('posterior', '2026-04-02', produto);
  const avisos = lavados({
    feitos: [a, b], alvos: [alvo], todas, desde: '2026-03-22',
    chuva: data => data === a.data ? 23 : 0, limite: 20
  });
  return { pendente: ambito(b, b.produtos[0]).pendente,
    parcelasComAviso: avisos.filter(r => r.x.id === a.id).flatMap(r => r.parcelas).sort() };
}

test('Confirmação das duas parcelas dispensa o aviso anterior', () => {
  assert.deepEqual(simular({ parcelas: ['A', 'B'] }), { pendente: false, parcelasComAviso: [] });
});
test('Confirmação só na A mantém o aviso na B', () => {
  assert.deepEqual(simular({ parcelas: ['A'] }), { pendente: false, parcelasComAviso: ['B'] });
});
test('Sem confirmação, manter a revisão das duas parcelas em aberto', () => {
  // Critério proposto. Se for criado um aviso próprio para a incerteza, verificar
  // esse estado em vez do aviso de lavagem. Nunca indicar repetição automática.
  assert.deepEqual(simular({ porConfirmar: true }), { pendente: true, parcelasComAviso: ['A', 'B'] });
});
