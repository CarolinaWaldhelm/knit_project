import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moverSel, aparar, apagar, colar, copiar, espelharH, espelharSel, excluirColunas, excluirLinhas, inserirColunas, inserirLinhas, redimensionar } from '../src/core/padrao.ts';

// 3 × 2:  a b c
//         d e f
const B = { colunas: 3, linhas: 2, celulas: ['a', 'b', 'c', 'd', 'e', 'f'] };
const txt = (b: { colunas: number; celulas: string[] }) => b.celulas.map((v) => v || '.').join('').match(new RegExp(`.{${b.colunas}}`, 'g'))!.join('/');

test('excluir e inserir colunas e linhas no meio', () => {
  assert.equal(txt(excluirColunas(B, 1, 1)), 'ac/df');
  assert.equal(txt(excluirLinhas(B, 0, 0)), 'def');
  assert.equal(txt(inserirColunas(B, 1)), 'a.bc/d.ef');
  assert.equal(txt(inserirLinhas(B, 2)), 'abc/def/...');
  assert.equal(excluirColunas(B, 0, 2), B); // não deixa ficar sem coluna
});

test('copiar, espelhar e colar (fundo transparente cresce o desenho)', () => {
  const c = copiar(B, { c0: 0, c1: 1, r0: 0, r1: 1 });
  assert.equal(txt(c), 'ab/de');
  assert.equal(txt(espelharH(c)), 'ba/ed');
  const base = { colunas: 3, linhas: 2, celulas: ['x', '', '', '', '', ''] };
  const colado = colar(base, { colunas: 2, linhas: 1, celulas: ['', 'p'] }, 0, 0);
  assert.equal(txt(colado), 'xp./...');
  assert.equal(txt(colar(B, { colunas: 2, linhas: 1, celulas: ['p', 'q'] }, 2, 1)), 'abc./depq');
  assert.equal(txt(espelharSel(B, { c0: 0, c1: 2, r0: 0, r1: 0 }, 'h')), 'cba/def');
  assert.equal(txt(apagar(B, { c0: 1, c1: 2, r0: 1, r1: 1 })), 'abc/d..');
});

test('redimensionar com âncora e aparar o fundo', () => {
  assert.equal(txt(redimensionar(B, 5, 2, { x: 'centro', y: 'cima' })), '.abc./.def.');
  assert.equal(txt(redimensionar(B, 2, 2, { x: 'dir', y: 'cima' })), 'bc/ef');
  assert.equal(txt(aparar({ colunas: 4, linhas: 3, celulas: ['', '', '', '', '', 'x', 'y', '', '', '', '', ''] })), 'xy');
});

test('mover a seleção (limitado às bordas, fundo transparente)', () => {
  const b = { colunas: 4, linhas: 2, celulas: ['a', 'b', '', 'z', '', '', '', ''] };
  const r = moverSel(b, { c0: 0, c1: 1, r0: 0, r1: 0 }, 1, 1);
  assert.equal(txt(r.bloco), '...z/.ab.');
  assert.deepEqual(r.sel, { c0: 1, c1: 2, r0: 1, r1: 1 });
  // Não passa da borda: pede 5 para a direita, anda só até encostar.
  assert.equal(txt(moverSel(b, { c0: 0, c1: 1, r0: 0, r1: 0 }, 5, 0).bloco), '..ab/....');
});
