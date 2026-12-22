import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carreirasDe, celula, compilarPeca, contorno, instrucaoCarreira, posicoesEventos, zonaAtual } from '../src/core/livre.ts';
import { gerarMolde } from '../src/core/moldes.ts';
import { gerarResumo } from '../src/core/resumo.ts';
import { migrar } from '../src/storage/repositorio.ts';
import { casaco, cachecol } from './exemplos.ts';

const costas = () => { const m = casaco(); return { m, c: compilarPeca(m, m.pecas![0]) }; };

test('carreiras em cm: par no plano', () => {
  assert.equal(carreirasDe(5, 2.8, true), 14);
  assert.equal(carreirasDe(5.2, 2.8, true), 14); // 14,56 → 14
  assert.equal(carreirasDe(5.5, 2.8, true), 16); // 15,4 → 16
  assert.equal(carreirasDe(5.5, 2.8, false), 15);
});

test('eventos espaçados e no lado direito', () => {
  assert.deepEqual(posicoesEventos(28, 6, true), [3, 7, 11, 15, 19, 23]); // a cada 4
  assert.deepEqual(posicoesEventos(28, 6, false), [4, 8, 12, 16, 20, 24]);
  assert.deepEqual(posicoesEventos(10, 0, true), []);
});

test('casaco: contagem, carreiras e eventos', () => {
  const { c } = costas();
  assert.equal(c.avisos.filter((a) => a.nivel === 'erro').length, 0);
  assert.equal(c.montagem, 100);
  assert.equal(c.linhas.length, 14 + 56 + 28);
  assert.equal(c.linhas[0].lado, 'direito');
  assert.equal(c.linhas[1].lado, 'avesso');
  // ajuste na carreira 20: 100 → 96
  assert.equal(c.linhas[19].antes, 100);
  assert.equal(c.linhas[19].depois, 96);
  // forma: 96 → 88 = 4 eventos de 2 pts em 28 carreiras (a cada 6, no lado direito)
  const forma = c.blocos.find((b) => b.blocoId === 'b4')!;
  assert.equal(forma.pontosFim, 88);
  assert.equal(c.arremate, 88);
  const ev = c.linhas.filter((l) => l.eventos.some((e) => e.origem === 'bloco'));
  assert.equal(ev.length, 4);
  assert.ok(ev.every((l) => l.lado === 'direito'));
  assert.deepEqual(ev.map((l) => l.eventos[0].rep), [1, 2, 3, 4].map((i) => ({ i, total: 4 })));
});

test('grade: sanfona, zona e bordas', () => {
  const { c } = costas();
  const l1 = c.linhas[0];
  assert.deepEqual([0, 1, 2, 3, 4].map((x) => celula(c, l1, x)), ['meia', 'meia', 'trico', 'trico', 'meia']);
  const l20 = c.linhas[19];
  assert.equal(celula(c, l20, 47), 'f1'); // zona
  assert.equal(celula(c, l20, 30), 'meia');
  // diminuições nas bordas tiram colunas dos dois lados
  const ultima = c.linhas[c.linhas.length - 1];
  assert.equal(ultima.esq, 6);
  assert.equal(celula(c, ultima, 5), undefined);
  assert.equal(c.colunas, 100);
});

test('instrução por carreira: avesso troca meia e tricô', () => {
  const { m, c } = costas();
  // 100 pts não fecham a sanfona 2x2 (4 + 2): começa em tricô pela direita, e há aviso
  assert.equal(instrucaoCarreira(m, c, c.linhas[0]), '*2 tr, 2 m* 25x. Termina com 100 pts.');
  assert.ok(c.avisos.some((a) => a.codigo === 'sanfona_multiplo' && /98 ou 102/.test(a.mensagem)));
  const l16 = c.linhas[15]; // avesso, com zona
  assert.match(instrucaoCarreira(m, c, l16), /^45 tr, 5 Trança, 50 tr\./);
  const l17 = c.linhas[16]; // direito: lido da direita para a esquerda
  assert.match(instrucaoCarreira(m, c, l17), /^50 m, 5 Trança, 45 m\./);
});

test('zona reescala quando a amostra muda', () => {
  const m = casaco();
  m.amostras[0] = { ...m.amostras[0], pontos: 24 }; // 120 pts
  const c = compilarPeca(m, m.pecas![0]);
  assert.equal(c.montagem, 120);
  const z = zonaAtual(m.pecas![0].zonas[0], c.colunas, c.linhas.length);
  assert.deepEqual([z.de, z.ate], [54, 59]);
});

test('contorno 2D em cm', () => {
  const { c } = costas();
  const pts = contorno(c);
  assert.equal(pts[0].x, 0); assert.equal(pts[0].y, 0);
  const topo = Math.max(...pts.map((p) => p.y));
  assert.equal(topo, 98 / 2.8);
  assert.equal(Math.max(...pts.map((p) => p.x)), 50);
  // de cima para baixo: a montagem fica no alto
  const m = casaco();
  m.pecas![0].direcao = 'cima_para_baixo';
  assert.equal(contorno(compilarPeca(m, m.pecas![0]))[0].y, 35);
});

test('resumo do construtor livre', () => {
  const m = casaco();
  const s = gerarMolde(m);
  assert.equal(s.secoes.length, 1);
  const r = gerarResumo(m, s);
  assert.match(r, /Carreira 0: montar 100 pts \(50 cm\)/);
  assert.match(r, /dim 1 pt em cada borda a cada 6 carr, 4x/);
  assert.match(r, /Carreira 20: dim 4 pts distribuídos na carreira \(fica com 96 pts\)/);
  assert.match(r, /Legenda: X = Trança/);
});

test('avisos: sem montagem e diminuição demais', () => {
  const m = casaco();
  const p = m.pecas![0];
  assert.equal(compilarPeca(m, { ...p, blocos: p.blocos.slice(1) }).avisos[0].codigo, 'sem_montagem');
  const c = compilarPeca(m, { ...p, ajustes: [{ id: 'x', carreira: 2, delta: -500, onde: 'bordas' }] });
  assert.ok(c.avisos.some((a) => a.codigo === 'pontos_negativos'));
});

test('migração v1 → v2 mantém o modelo', () => {
  const v1 = { ...cachecol(), schemaVersion: 1 };
  const v2 = migrar(v1);
  assert.equal(v2.schemaVersion, 2);
  assert.equal(v2.nome, v1.nome);
  assert.throws(() => migrar({ ...v1, schemaVersion: 3 }));
});

test('progresso: o registro mais recente vence', async () => {
  const { mesclarProgresso } = await import('../src/storage/progresso.ts');
  const local = { 'm:p': { modeloId: 'm', pecaId: 'p', carreira: 10, atualizadoEm: '2026-12-22T10:00:00Z', pendente: true } };
  const velho = mesclarProgresso(local, [{ modeloId: 'm', pecaId: 'p', carreira: 3, atualizadoEm: '2026-12-22T09:00:00Z' }]);
  assert.equal(velho.tabela['m:p'].carreira, 10);
  assert.equal(velho.mudou, false);
  const novo = mesclarProgresso(local, [{ modeloId: 'm', pecaId: 'p', carreira: 12, atualizadoEm: '2026-12-22T11:00:00Z' }]);
  assert.equal(novo.tabela['m:p'].carreira, 12);
  assert.equal(novo.tabela['m:p'].pendente, false);
  assert.equal(novo.mudou, true);
});
