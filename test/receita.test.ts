import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equivalencias, lerReceita, montarPecas } from '../src/core/receita.ts';

const RECEITA = `Blusa Básica
Tamanhos: P (M - G)
Material: Fio Charme, 5 (6-7) novelos de 100 g / 150 m.
Agulhas de tricô nº 5 mm.
Amostra: 18 pts x 24 carr = 10 x 10 cm em ponto meia.

COSTAS:
Monte 86 (94-102) pts e tricote 6 cm em sanfona 2x2.
Continue em ponto meia até medir 38 (39-40) cm.
Cavas: arremate 4 pts no início das próximas 2 carreiras.
Diminua 1 pt de cada lado a cada 2 carreiras, 5 vezes.
Siga reto até a peça medir 58 cm. Arremate todos os pontos.

FRENTE: igual às costas.

MANGAS (2):
Monte 42 (46-50) pts, tricote 5 cm em sanfona 2x2.
Continue em ponto meia, aumentando 1 pt de cada lado a cada 8 carreiras, 8 vezes.
Tricote até medir 45 cm e arremate.`;

let k = 0;
const id = () => `i${k++}`;
const total = (p: { carreiras: { vezes: number }[] }) => p.carreiras.reduce((a, g) => a + g.vezes, 0);

test('lê amostra, agulha, fio, tamanhos e peças', () => {
  const r = lerReceita(RECEITA, 1);
  assert.deepEqual(r.amostra, { pontos: 18, carreiras: 24, cm: 10 });
  assert.equal(r.agulhaMm, 5);
  assert.deepEqual(r.fio, { nome: 'Fio Charme', novelos: 6, gramas: 100, metros: 150 });
  assert.deepEqual(r.tamanhos, ['P', 'M', 'G']);
  assert.deepEqual(r.pecas.map((p) => [p.nome, p.copias]), [['Costas', 1], ['Frente', 1], ['Manga', 2]]);
  assert.ok(r.linhas.filter((l) => l.texto.startsWith('Monte')).every((l) => l.ok));
});

test('monta as peças na amostra da receita', () => {
  const r = lerReceita(RECEITA, 1);
  const g = { ppc: 1.8, cpc: 2.4 };
  const ps = montarPecas(r, { origem: g, destino: g, tecnica: 'trico', fantasia: (n) => n, novoId: id });
  const costas = ps.find((p) => p.nome === 'Costas')!;
  assert.equal(costas.carreiras[0].pontos, 94);
  assert.equal(costas.carreiras[0].ponto, 'sanfona_2x2');
  assert.equal(total(costas), Math.round(58 * 2.4));
  const ult = costas.carreiras.at(-1)!;
  assert.equal(ult.pontos, 94 - 8 - 10);
  assert.equal(ps.filter((p) => p.vista === 'manga').length, 2);
});

test('adapta para outra amostra mantendo as medidas', () => {
  const r = lerReceita(RECEITA, 0);
  const ps = montarPecas(r, { origem: { ppc: 1.8, cpc: 2.4 }, destino: { ppc: 2.2, cpc: 3 }, tecnica: 'trico', fantasia: (n) => n, novoId: id });
  const costas = ps[0];
  // 86 pts × 2,2/1,8 ≈ 105 → múltiplo de 4 + 2 para a barra 2x2.
  assert.equal(costas.carreiras[0].pontos, 106);
  assert.equal(total(costas), Math.round(58 * 3));
  const e = equivalencias(r, { ppc: 2.2, cpc: 3, metrosNovelo: 100 })!;
  assert.equal(e.receita.pts10, 18);
  assert.equal(e.sua.pts10, 22);
  assert.match(e.dicaAgulha!, /mais grossa/);
  assert.ok(e.novelos!.seus >= 8);
});

test('crochê e ponto fantasia', () => {
  const r = lerReceita('Faça 30 correntinhas. Trabalhe 10 cm em ponto baixo. Continue 5 cm em ponto arroz. Arremate.');
  assert.equal(r.tecnica, 'croche');
  assert.deepEqual(r.fantasias, ['Arroz']);
  assert.equal(r.pecas[0].instrucoes[0].tipo, 'montar');
});
