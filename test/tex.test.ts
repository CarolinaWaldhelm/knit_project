import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultadoTex, texPorPeso, texPorVoltas, texSemUmidade } from '../src/core/tex.ts';

test('TEX pelo peso de um pedaço medido', () => {
  assert.equal(texPorPeso(10, 1.5), 150);
  assert.equal(texPorPeso(0, 1), undefined);
  const r = resultadoTex(150, true);
  assert.equal(Math.round(r.metros100g), 667);
  assert.equal(r.categoria, 'superfino');
});

test('TEX estimado pelas voltas em 2,5 cm', () => {
  // 12 voltas por polegada ≈ fio leve/médio (DK/worsted).
  const t = texPorVoltas(12)!;
  assert.ok(t > 200 && t < 450, String(t));
  assert.ok(['leve', 'medio'].includes(resultadoTex(t, false).categoria));
  // Mais voltas = fio mais fino.
  assert.ok(texPorVoltas(20)! < texPorVoltas(10)!);
});

test('TEX sem a umidade (12% do peso)', () => {
  assert.equal(texSemUmidade(250), 220);
  assert.equal(Math.round(resultadoTex(texSemUmidade(250), true).metros100g), 455);
  assert.equal(texSemUmidade(250, 0), 250);
});
