import test from 'node:test';
import assert from 'node:assert/strict';
import { annualProgress, bingoSquares, bracket, colorLabel, colors, inMonth, letters } from './model.ts';

test('o progresso anual conta apenas casas, letras e cores que fazem parte do desafio', () => {
  const results = annualProgress({
    squares: { 0: '*', 12: '*', 24: 'livro', 25: 'fora' },
    letters: { A: 'livro', Z: 'outro' }, colors: { Azul: 'livro', Cinza: 'fora' },
  });
  assert.deepEqual(results, {
    squares: { done: 2, total: 24 }, letters: { done: 2, total: 26 }, colors: { done: 1, total: 7 },
  });
});

test('o favorito pode ser escolhido com meses vazios e reavalia a chave ao trocar um finalista', () => {
  const months = Array(12).fill('');
  months[0] = 'primeiro';
  months[6] = 'segundo';
  assert.equal(bracket(months, {}).winner, '');
  const rounds = {'r3-0':'primeiro'};
  assert.equal(bracket(months, rounds).winner, 'primeiro');
  months[0] = 'terceiro';
  assert.equal(bracket(months, rounds).winner, '');
  months[6] = '';
  assert.equal(bracket(months, {}).winner, 'terceiro');
});

test('um livro pode concorrer em cada mês em que foi concluído', () => {
  const book = {readings:[{finished:'2025-01'}, {finished:'2025-10-20'}, {finished:null}]};
  assert.ok(inMonth(book,2025,1));
  assert.ok(inMonth(book,2025,10));
  assert.equal(inMonth(book,2025,9), false);
});

test('a cartela mantém as 25 posições do diário e respeita o ano e os textos personalizados', () => {
  const pdf = bingoSquares(2026);
  assert.equal(pdf.length, 25);
  assert.deepEqual([0, 1, 5, 10, 12, 17, 19, 24].map(i => pdf[i]), [
    'Um livro de um(a) autor(a) brasileiro(a)', '500+ páginas', 'Um livro hypado de 2026',
    'Leitura de 5 luas', 'Casa livre', 'Ler mais de 3 livros no mês', 'Ler mais de 2 livros no mês', 'Ler um livro pela capa',
  ]);

  const labels = Object.freeze({ 0: 'Autoria brasileira', 5: 'Um final inesperado', 12: 'Dado legado inválido' });
  const nextYear = bingoSquares(2027, labels);
  assert.equal(nextYear[0], labels[0]);
  assert.equal(nextYear[5], labels[5]);
  assert.equal(nextYear[12], 'Casa livre');
  assert.equal(bingoSquares(2027)[5], 'Um livro hypado de 2027');
  assert.equal(bingoSquares(2026)[5], pdf[5]);
});

test('a ordem e os nomes das cores seguem a folha sem invalidar livros salvos nas chaves antigas', () => {
  const keys = Object.keys(colors);
  assert.deepEqual(keys, ['Amarelo', 'Laranja', 'Vermelho', 'Verde', 'Azul', 'Anil', 'Violeta']);
  assert.deepEqual(keys.map(colorLabel), ['Amarelo', 'Laranja', 'Vermelho', 'Verde', 'Azul claro', 'Azul escuro', 'Roxo']);
  const legacy = Object.freeze({
    squares: Object.freeze({ 0: 'livro-a', 24: '*' }), letters: Object.freeze({ Z: 'livro-b' }),
    colors: Object.freeze({ Azul: 'livro-a', Anil: 'livro-b', Violeta: 'livro-c' }),
  });
  assert.deepEqual(annualProgress(legacy), {
    squares: { done: 2, total: 24 }, letters: { done: 1, total: 26 }, colors: { done: 3, total: 7 },
  });
  assert.equal(letters.join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
});
