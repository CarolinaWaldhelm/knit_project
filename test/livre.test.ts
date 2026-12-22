import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularGauge } from '../src/core/calculos.ts';
import {
  aplicarMudancas, celula, compilarBlocos, compilarPeca, contorno, instrucaoCarreira, lerPosicoes, reescalarPeca, zonaAtual,
} from '../src/core/livre.ts';
import { gerarMolde } from '../src/core/moldes.ts';
import { gerarResumo } from '../src/core/resumo.ts';
import { migrar } from '../src/storage/repositorio.ts';
import { cachecol, casaco, casacoV2 } from './exemplos.ts';

const costas = () => { const m = casaco(); return { m, c: compilarPeca(m, m.pecas![0]) }; };

test('posições digitadas', () => {
  assert.deepEqual(lerPosicoes('2, 9'), [2, 9]);
  assert.deepEqual(lerPosicoes('9 2;2 x 0'), [2, 9]);
  assert.deepEqual(lerPosicoes(''), []);
});

test('diminuir nos pontos 2 e 9 de uma carreira de 10', () => {
  // Avesso: o começo da carreira fica à esquerda da grade.
  const a = aplicarMudancas(10, 'avesso', [2, 9], []);
  assert.equal(a.depois, 8);
  assert.deepEqual(a.marcas, { 1: 'dim', 7: 'dim' });
  assert.equal(a.deslocEsq, 1); // uma diminuição de cada lado: a peça estreita para o centro
  // Lado direito: começa pela direita da grade.
  const d = aplicarMudancas(10, 'direito', [2, 9], []);
  assert.deepEqual(d.marcas, { 0: 'dim', 6: 'dim' });
  assert.equal(d.deslocEsq, 1);
  // Aumento depois do ponto 5
  assert.equal(aplicarMudancas(10, 'direito', [], [5]).depois, 11);
  // Posição impossível
  assert.deepEqual(aplicarMudancas(10, 'direito', [10], []).invalidas, [10]);
});

test('casaco carreira a carreira: contagem e eventos', () => {
  const { c } = costas();
  assert.equal(c.avisos.filter((a) => a.nivel !== 'info').length, 0);
  assert.equal(c.montagem, 102);
  assert.equal(c.linhas.length, 76);
  assert.equal(c.linhas[70].antes, 102);
  assert.equal(c.linhas[70].depois, 100);
  assert.equal(c.linhas[70].lado, 'direito');
  assert.deepEqual([c.linhas[74].depois, c.linhas[75].depois], [98, 96]);
  assert.deepEqual(c.linhas[75].eventos[0].rep, { i: 2, total: 2 });
  assert.deepEqual(c.linhas[75].eventos[0].posicoes, [2, 96]); // acompanha o fim da carreira
  assert.equal(c.arremate, 96);
  const g5 = c.grupos.find((g) => g.grupoId === 'g5')!;
  assert.deepEqual([g5.de, g5.ate, g5.pontosFim], [75, 76, 96]);
  assert.ok(Math.abs(g5.alturaAcumCm! - 76 / 2.8) < 1e-9);
  // diminuições nas duas bordas: a peça encolhe para o centro
  assert.equal(c.linhas[75].esq, 3);
});

test('pontos que não batem com a carreira anterior viram aviso', () => {
  const m = casaco();
  m.pecas![0].carreiras[3] = { ...m.pecas![0].carreiras[3], pontos: 104 };
  const c = compilarPeca(m, m.pecas![0]);
  assert.ok(c.avisos.some((a) => a.codigo === 'pontos_diferentes' && /termina com 100 pts e esta começa com 104/.test(a.mensagem)));
  assert.equal(c.linhas[71].antes, 104);
});

test('grade: sanfona, área de fantasia e marcas', () => {
  const { c } = costas();
  const l1 = c.linhas[0];
  assert.deepEqual([0, 1, 2, 3, 4].map((x) => celula(c, l1, x)), ['meia', 'meia', 'trico', 'trico', 'meia']);
  assert.equal(celula(c, c.linhas[19], 50), 'f1');
  assert.equal(celula(c, c.linhas[19], 30), 'meia');
  assert.ok(c.linhas[70].marcas);
});

test('instrução: dim aparece no lugar certo, avesso troca meia e tricô', () => {
  const { m, c } = costas();
  assert.equal(instrucaoCarreira(m, c, c.linhas[0]), '*2 m, 2 tr* 25x, 2 m. Termina com 102 pts.');
  assert.equal(instrucaoCarreira(m, c, c.linhas[70]), '1 m, dim, 96 m, dim, 1 m. Termina com 100 pts.');
  assert.match(instrucaoCarreira(m, c, c.linhas[15]), /^48 tr, 5 Trança, 49 tr\./);
});

test('resumo carreira a carreira', () => {
  const m = casaco();
  const r = gerarResumo(m, gerarMolde(m));
  assert.match(r, /Carreira 0: montar 102 pts \(51 cm\)\./);
  assert.match(r, /Carreiras 1–14 \(14 carr, 5 cm\): barra sanfona 2x2, 102 pts/);
  assert.match(r, /Carreira 71: ponto meia, 102 pts \(51 cm\); dim nos pontos 2 e 100 \(2 juntos\); termina com 100 pts \(50 cm\)\./);
  assert.match(r, /dim nos pontos 2 e 3º a partir do fim \(2 juntos\) em cada carreira; termina com 96 pts/);
  assert.match(r, /Arrematar os 96 pts\./);
  assert.match(r, /Legenda: X = Trança/);
});

test('peça em redondo: o esquema mostra o tubo deitado (metade da volta)', () => {
  const m = casaco();
  const p = { ...m.pecas![0], emRedondo: true, vista: 'corpo' as const };
  const c = compilarPeca(m, p);
  assert.ok(c.linhas.every((l) => l.lado === 'direito'));
  assert.equal(Math.max(...contorno(c).map((q) => q.x)), 51 / 2);
});

test('adaptação: recalcula as carreiras para outra amostra', () => {
  const m = casaco();
  const p = reescalarPeca(m.pecas![0], calcularGauge(m.amostras[0]), calcularGauge({ ...m.amostras[0], pontos: 24 }));
  assert.equal(p.carreiras[0].pontos, 122);
  assert.equal(p.carreiras[3].pontos, 120); // continua da carreira anterior
  assert.deepEqual(p.carreiras[2].diminuir, [2, 120]);
  const m2 = { ...m, amostras: [{ ...m.amostras[0], pontos: 24 }], pecas: [p] };
  assert.equal(compilarPeca(m2, p).avisos.filter((a) => a.codigo === 'pontos_diferentes').length, 0);
});

test('zona reescala quando a grade muda', () => {
  const z = casaco().pecas![0].zonas[0];
  const a = zonaAtual(z, 122, 76);
  assert.deepEqual([a.de, a.ate], [57, 62]);
});

test('migração v2 → v3: blocos viram carreiras com o mesmo resultado', () => {
  const v2 = casacoV2();
  const antigo = compilarBlocos(v2, v2.pecas[0]);
  const v3 = migrar(v2);
  assert.equal(v3.schemaVersion, 3);
  const p = v3.pecas![0];
  assert.equal(p.blocos, undefined);
  assert.equal(p.arrematar, true);
  const novo = compilarPeca(v3, p);
  assert.equal(novo.linhas.length, antigo.linhas.length);
  assert.equal(novo.montagem, antigo.montagem);
  assert.equal(novo.linhas.at(-1)!.depois, antigo.linhas.at(-1)!.depois);
  assert.deepEqual(novo.linhas.map((l) => l.depois), antigo.linhas.map((l) => l.depois));
  assert.ok(p.carreiras.length < 20); // carreiras iguais seguidas ficam juntas
});

test('migração v1 → v3 mantém o modelo', () => {
  const v1 = { ...cachecol(), schemaVersion: 1 };
  const v = migrar(v1);
  assert.equal(v.schemaVersion, 3);
  assert.equal(v.nome, v1.nome);
  assert.throws(() => migrar({ ...v1, schemaVersion: 4 }));
});

test('progresso: o registro mais recente vence', async () => {
  const { mesclarProgresso } = await import('../src/storage/progresso.ts');
  const local = { 'm:p': { modeloId: 'm', pecaId: 'p', carreira: 10, atualizadoEm: '2026-12-22T10:00:00Z', pendente: true } };
  const velho = mesclarProgresso(local, [{ modeloId: 'm', pecaId: 'p', carreira: 3, atualizadoEm: '2026-12-22T09:00:00Z' }]);
  assert.equal(velho.tabela['m:p'].carreira, 10);
  const novo = mesclarProgresso(local, [{ modeloId: 'm', pecaId: 'p', carreira: 12, atualizadoEm: '2026-12-22T11:00:00Z' }]);
  assert.equal(novo.tabela['m:p'].carreira, 12);
  assert.equal(novo.mudou, true);
});

test('fio: peso da amostra → gramas, metros e novelos', async () => {
  const { estimarFio, gramasPorPonto } = await import('../src/core/fio.ts');
  const m = casaco();
  // 20 pts × 28 carr em 10 × 10 cm pesando 5,6 g → 0,01 g por ponto
  m.amostras = [{ ...m.amostras[0], peso: { gramas: 5.6 } }];
  assert.ok(Math.abs(gramasPorPonto(m.amostras[0])! - 0.01) < 1e-12);
  // amostra inteira 15 × 15 cm pesando 12,6 g: mesmo fio
  assert.ok(Math.abs(gramasPorPonto({ ...m.amostras[0], peso: { gramas: 12.6, larguraCm: 15, alturaCm: 15 } })! - 0.01) < 1e-12);
  m.fio = { ...m.fio, tex: undefined, rotulo: { metros: 100, gramas: 50 } };
  const e = estimarFio(m);
  const c = compilarPeca(m, m.pecas![0]);
  const pts = c.montagem + c.linhas.reduce((s, l) => s + (l.antes + l.depois) / 2, 0);
  assert.ok(Math.abs(e.gramas! - pts * 0.01) < 1e-9);
  assert.ok(Math.abs(e.metros! - e.gramas! * 2) < 1e-9);
  assert.equal(e.comprar, Math.ceil((e.gramas! / 50) * 1.1));
  assert.deepEqual(e.falta, []);
  // sem rótulo: só gramas
  const s = estimarFio({ ...m, fio: { ...m.fio, rotulo: undefined } });
  assert.equal(s.comprar, undefined);
  assert.deepEqual(s.falta, ['rotulo']);
  const r = gerarResumo(m, gerarMolde(m));
  assert.match(r, /Fio estimado: ≈ \d+ g \/ \d+ m → \d+ novelos? de 50 g \(com 10% de margem\)/);
});

test('fio: molde retângulo conta pontos × carreiras', async () => {
  const { estimarFio } = await import('../src/core/fio.ts');
  const m = cachecol();
  m.amostras = m.amostras.map((a) => ({ ...a, peso: { gramas: 10 } }));
  const saida = gerarMolde(m);
  const e = estimarFio(m, saida);
  const esperado = saida.secoes.reduce((t, s) => t + s.pontos! * s.carreiras!, 0);
  assert.equal(e.pontos, esperado);
  assert.ok(e.gramas! > 0);
});

test('medidas do desenho: lateral reta + diminuição, altura total à parte', async () => {
  const { medidasContorno } = await import('../src/core/livre.ts');
  const m = casaco();
  const p = { ...m.pecas![0], zonas: [], carreiras: [
    { id: 'a', pontos: 104, ponto: 'meia', vezes: 94 },                     // 33,6 cm reto
    { id: 'b', pontos: 104, ponto: 'meia', vezes: 28, diminuir: [2, 102] }, // 10 cm diminuindo 1 pt de cada lado por carreira
  ] };
  const c = compilarPeca(m, p);
  const md = medidasContorno(c)!;
  assert.ok(md.simetrica);
  assert.equal(md.trechosEsq.length, 2);
  assert.ok(Math.abs(md.trechosEsq[0].altura - 94 / 2.8) < 0.05);
  assert.ok(Math.abs(md.trechosEsq[1].altura - 28 / 2.8) < 0.05);
  assert.ok(Math.abs(md.trechosEsq[1].dx - 14) < 0.05); // 28 pts a menos de cada lado = 14 cm
  assert.ok(Math.abs(md.altura - 122 / 2.8) < 1e-9);
  assert.deepEqual(md.niveis.map((n) => Math.round(n.largura * 10) / 10), [52, 52, 24]);
  // diminuindo em carreiras alternadas os degraus não viram trechos
  const q = { ...p, carreiras: [p.carreiras[0], { id: 'b', pontos: 104, ponto: 'meia', vezes: 1, diminuir: [2, 102] }, { id: 'c', pontos: 102, ponto: 'meia', vezes: 1 },
    { id: 'd', pontos: 102, ponto: 'meia', vezes: 1, diminuir: [2, 100] }, { id: 'e', pontos: 100, ponto: 'meia', vezes: 1 },
    { id: 'f', pontos: 100, ponto: 'meia', vezes: 1, diminuir: [2, 98] }, { id: 'g', pontos: 98, ponto: 'meia', vezes: 1 }] };
  assert.equal(medidasContorno(compilarPeca(m, q))!.trechosEsq.length, 2);
});
