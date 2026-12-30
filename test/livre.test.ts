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
  assert.equal(instrucaoCarreira(m, c, c.linhas[70]), '1 m, 2 juntos torcido, 96 m, 2 juntos, 1 m. Termina com 100 pts.');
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
  // só a metragem do novelo + TEX: o peso do novelo sai pelo TEX (100 m × 500 tex = 50 g)
  const so = estimarFio({ ...m, fio: { ...m.fio, tex: 500, rotulo: { metros: 100, gramas: 0 } } });
  assert.equal(so.gramasNovelo, 50);
  assert.equal(so.comprar, e.comprar);
  assert.ok(Math.abs(so.partes[0].novelos! - (so.partes[0].gramas! * 1.1) / 50) < 1e-9);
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

test('frente aberta: metades, montagem ímpar e instrução por metade', async () => {
  const { metadeDaLinha, montagemDaMetade } = await import('../src/core/livre.ts');
  const m = casaco();
  const base = { ...m.pecas![0], zonas: [], abertaNoMeio: true, carreiras: [
    { id: 'a', pontos: 21, ponto: 'meia', vezes: 4 },
    { id: 'b', pontos: 21, ponto: 'meia', vezes: 1, diminuir: [2, 19] },
  ] };
  const c = compilarPeca(m, base);
  assert.deepEqual([montagemDaMetade(c, 'esq'), montagemDaMetade(c, 'dir')], [11, 10]);
  assert.ok(c.avisos.some((a) => a.codigo === 'meio_impar' && /20 ou 22/.test(a.mensagem)));
  const par = compilarPeca(m, { ...base, carreiras: [{ ...base.carreiras[0], pontos: 20 }, { ...base.carreiras[1], pontos: 20, diminuir: [2, 18] }] });
  assert.equal(par.avisos.filter((a) => a.codigo === 'meio_impar' || a.codigo === 'metades_diferentes').length, 0);
  const u = par.linhas[4];
  assert.deepEqual([metadeDaLinha(par, u, 'esq').depois, metadeDaLinha(par, u, 'dir').depois], [9, 9]);
  assert.deepEqual([metadeDaLinha(par, u, 'esq').antes, metadeDaLinha(par, u, 'dir').antes], [10, 10]);
  // carreira 5 é lado direito: cada metade começa pela direita
  assert.equal(instrucaoCarreira(m, par, u, 'dir'), '1 m, 2 juntos torcido, 7 m. Termina com 9 pts.');
  assert.equal(instrucaoCarreira(m, par, u, 'esq'), '7 m, 2 juntos, 1 m. Termina com 9 pts.');
  const r = gerarResumo({ ...m, pecas: [{ ...base, carreiras: par.peca.carreiras }] });
  assert.match(r, /Frente aberta: tricote em duas metades separadas.*10 pts \(5 cm\) na metade esquerda.*e 10 pts \(5 cm\) na direita/);
  assert.match(r, /Arrematar os 9 pts da metade esquerda e os 9 da direita\./);
});

test('padrão desenhado repetido na área, com espaço e alternado', async () => {
  const { celulaPadrao, repeticoesNaArea } = await import('../src/core/livre.ts');
  const pd = { id: 'p1', nome: 'Bolinha', colunas: 2, linhas: 2, celulas: ['f1', '', '', 'f1'] };
  const zp = { id: 'p1', espacoPts: 2, espacoCarr: 1, alternar: true };
  const a = { de: 10, cde: 1, cate: 9 };
  // faixa 0 (carreiras 9 e 8, de cima): x 10 e 13
  assert.equal(celulaPadrao(pd, zp, a, 9, 10, 'baixo_para_cima'), 'f1');
  assert.equal(celulaPadrao(pd, zp, a, 9, 11, 'baixo_para_cima'), undefined);
  assert.equal(celulaPadrao(pd, zp, a, 8, 11, 'baixo_para_cima'), 'f1');
  assert.equal(celulaPadrao(pd, zp, a, 9, 14, 'baixo_para_cima'), 'f1'); // próxima repetição (período 4)
  assert.equal(celulaPadrao(pd, zp, a, 7, 10, 'baixo_para_cima'), undefined); // espaço de 1 carr
  // faixa 1 (carreira 6) deslocada meio período (2 pts)
  assert.equal(celulaPadrao(pd, zp, a, 6, 12, 'baixo_para_cima'), 'f1');
  assert.equal(celulaPadrao(pd, zp, a, 6, 10, 'baixo_para_cima'), undefined);
  assert.equal(repeticoesNaArea(pd, { ...zp, alternar: false }, 10, 8), 3 * 3);
  // na peça: a célula mostra o padrão e o fundo continua o ponto da carreira
  const m = { ...casaco(), padroes: [pd] };
  const p = { ...m.pecas![0], zonas: [{ id: 'z', ponto: '', padrao: zp, carreiras: { de: 1, ate: 9 }, colunas: { de: 10, ate: 19 }, ref: { colunas: 102, carreiras: 76 } }] };
  const c = compilarPeca(m, p);
  assert.equal(celula(c, c.linhas[8], 10), 'f1');
  const semArea = compilarPeca(m, { ...p, zonas: [] });
  assert.equal(celula(c, c.linhas[8], 11), celula(semArea, semArea.linhas[8], 11));
  assert.match(gerarResumo({ ...m, pecas: [p] }), /padrão Bolinha \(2 pts × 2 carr, 2 pts e 1 carr de espaço, alternado; siga a grade\)/);
});

test('padronagem centralizada fica simétrica na peça', async () => {
  const { celulaPadrao, centralizarPadrao } = await import('../src/core/livre.ts');
  // Coração de 5 pts em 30 pts com 3 de espaço: cabem 4 (4*8-3 = 29), sobra 1 → começa no 0.
  const pd = { id: 'c', nome: 'c', colunas: 5, linhas: 4, celulas: Array(20).fill('f1') };
  assert.deepEqual(centralizarPadrao(pd, 3, 2, 30, 10), { dx: 0, dy: 0 });
  // Em 40 pts: cabem 5 (5*8-3 = 37), sobram 3 → 1 de um lado e 2 do outro.
  const { dx } = centralizarPadrao(pd, 3, 2, 40, 10);
  assert.equal(dx, 1);
  const zp = { id: 'c', espacoPts: 3, espacoCarr: 2, alternar: false, dx, dy: 0 };
  const a = { de: 0, cde: 1, cate: 10 };
  const linha = Array.from({ length: 40 }, (_, col) => (celulaPadrao(pd, zp, a, 10, col, 'baixo_para_cima') ? 'x' : '.')).join('');
  assert.equal(linha, '.xxxxx...xxxxx...xxxxx...xxxxx...xxxxx..');
});

test('padronagem só com desenhos inteiros não corta nas bordas', async () => {
  const { celulaPadrao } = await import('../src/core/livre.ts');
  const pd = { id: 'c', nome: 'c', colunas: 5, linhas: 4, celulas: Array(20).fill('f1') };
  // Deslocado 3 para a direita em 20 pts: o primeiro (0–4) passaria da borda à esquerda se andasse mais.
  const zp = { id: 'c', espacoPts: 3, espacoCarr: 0, alternar: false, dx: 3, dy: 0, inteiros: true };
  const a = { de: 0, ate: 19, cde: 1, cate: 4 };
  const linha = Array.from({ length: 20 }, (_, col) => (celulaPadrao(pd, zp, a, 4, col, 'baixo_para_cima') ? 'x' : '.')).join('');
  assert.equal(linha, '...xxxxx...xxxxx....');
  // Fileira que não cabe inteira na altura (dy = 1 empurra a de baixo para fora) some.
  assert.equal(celulaPadrao(pd, { ...zp, dy: 1 }, a, 1, 3, 'baixo_para_cima'), undefined);
});

test('desenho colado à mão e borracha', async () => {
  const { areaDoCarimbo } = await import('../src/core/livre.ts');
  const pd = { id: 'c', nome: 'c', colunas: 5, linhas: 4, celulas: Array(20).fill('f1') };
  // Passando da borda esquerda e do topo: recorta e alinha.
  assert.deepEqual(areaDoCarimbo(pd, { col: -2, n: 11 }, 30, 10, 'baixo_para_cima'), { de: 0, ate: 2, cde: 8, cate: 10, dx: -2, dy: -1 });
  assert.deepEqual(areaDoCarimbo(pd, { col: 3, n: 1 }, 30, 10, 'cima_para_baixo'), { de: 3, ate: 7, cde: 1, cate: 4, dx: 0, dy: 0 });
  assert.equal(areaDoCarimbo(pd, { col: 40, n: 5 }, 30, 10, 'baixo_para_cima'), undefined);
});

test('distribuir diminuições: intervalos iguais, simétricos', async () => {
  const { distribuirPosicoes } = await import('../src/core/livre.ts');
  assert.deepEqual(distribuirPosicoes(184, 2, 'diminuir', true), [2, 94]);
  assert.deepEqual(distribuirPosicoes(184, 4, 'diminuir', true), [2, 48, 94, 140]);
  assert.deepEqual(distribuirPosicoes(184, 2, 'aumentar', true), [1, 93]);
  // no plano: simétrico em relação ao meio
  const p = distribuirPosicoes(100, 4, 'diminuir', false);
  assert.equal(p.length, 4);
  assert.equal(p[0] - 1, 100 - (p[3] + 1));
});

test('em redondo: frente e costas lado a lado, cada uma com as suas diminuições', async () => {
  const { compilarPeca, colunasDaLinha, contorno } = await import('../src/core/livre.ts');
  const m = casaco();
  const p = { ...m.pecas![0], emRedondo: true, zonas: [], carreiras: [
    { id: 'a', pontos: 184, ponto: 'meia', vezes: 4 },
    { id: 'b', pontos: 184, ponto: 'meia', vezes: 3, diminuir: [2, 94] },
  ] };
  const c = compilarPeca(m, p);
  const ult = c.linhas.at(-1)!;
  assert.equal(ult.depois, 178);
  assert.equal(ult.frente, 89);
  assert.equal(ult.partes!.length, 2);
  // a frente fica à esquerda, uma coluna vazia, depois as costas
  assert.equal(c.colunasFrente, 92);
  assert.equal(ult.partes![1].esq >= 93, true);
  assert.equal(colunasDaLinha(ult).length, 178);
  // as posições ficam como foram escritas, em todas as carreiras repetidas
  const ev = ult.eventos.find((e) => e.tipo === 'diminuicao')!;
  assert.deepEqual(ev.posicoes, [2, 94]);
  // o desenho é a frente: ~92 pts de largura, não 184
  const xs = contorno(c).map((q) => q.x);
  const larg = Math.max(...xs) - Math.min(...xs);
  assert.ok(Math.abs(larg - 92 / c.gauge!.ptsPorCm) < 1e-6);
});

test('diminuições inclinam acompanhando a borda (ou todas para um lado)', async () => {
  const { compilarPeca, instrucaoCarreira } = await import('../src/core/livre.ts');
  const m = casaco();
  const plano = (inclinacao?: 'esquerda' | 'direita') => compilarPeca(m, { ...m.pecas![0], emRedondo: false, zonas: [], carreiras: [
    { id: 'a', pontos: 100, ponto: 'meia', vezes: 1, diminuir: [2, 97], inclinacao },
  ] });
  const c = plano();
  const l = c.linhas[0];
  // lado direito: o ponto 2 fica na borda direita da grade → inclina para a esquerda; o 97, na esquerda → para a direita
  assert.deepEqual(Object.values(l.inclina!).sort(), ['d', 'e']);
  const t = instrucaoCarreira(m, c, l);
  assert.match(t, /^1 m, 2 juntos torcido, 93 m, 2 juntos, 2 m\./);
  assert.deepEqual(Object.values(plano('direita').linhas[0].inclina!), ['d', 'd']);
  // em redondo: 2 e 94 ficam na ponta direita da frente e das costas → as duas para a esquerda
  const r = compilarPeca(m, { ...m.pecas![0], emRedondo: true, zonas: [], carreiras: [{ id: 'a', pontos: 184, ponto: 'meia', vezes: 1, diminuir: [2, 94] }] });
  assert.deepEqual(Object.values(r.linhas[0].inclina!), ['e', 'e']);
  assert.match(instrucaoCarreira(m, r, r.linhas[0]), /frente \(91 pts\): 1 m, 2 juntos torcido, 89 m · costas \(91 pts\): 1 m, 2 juntos torcido, 89 m/);
});

test('diminuição: os dois pontos unidos ficam na carreira de baixo', async () => {
  const { compilarPeca } = await import('../src/core/livre.ts');
  const m = casaco();
  const plano = compilarPeca(m, { ...m.pecas![0], emRedondo: false, zonas: [], carreiras: [
    { id: 'a', pontos: 20, ponto: 'meia', vezes: 2 },
    { id: 'b', pontos: 20, ponto: 'meia', vezes: 2, diminuir: [2] },
  ] });
  // carreira 3 (direito, 20 pts): pontos 2 e 3 contados da direita → colunas 18 e 17
  assert.deepEqual(plano.linhas[2].juntos, [{ a: 18, b: 17, inclina: 'e' }]);
  // carreira 4 (avesso, 19 pts): pontos 2 e 3 contados da esquerda → 1 e 2
  assert.deepEqual(plano.linhas[3].juntos, [{ a: 1, b: 2, inclina: 'd' }]);
  const r = compilarPeca(m, { ...m.pecas![0], emRedondo: true, zonas: [], carreiras: [
    { id: 'a', pontos: 184, ponto: 'meia', vezes: 1 },
    { id: 'b', pontos: 184, ponto: 'meia', vezes: 1, diminuir: [2, 94] },
  ] });
  // frente = índices 0–91 (ponto 1 = 91), costas 92–183 (ponto 93 = 183)
  assert.deepEqual(r.linhas[1].juntos, [{ a: 90, b: 89, inclina: 'e' }, { a: 182, b: 181, inclina: 'e' }]);
});

test('barra sanfona de qualquer medida (4x4, 3x2)', async () => {
  const { compilarPeca, celula, instrucaoCarreira, barraSanfona } = await import('../src/core/livre.ts');
  assert.deepEqual(barraSanfona('sanfona_4x4'), { meia: 4, trico: 4 });
  assert.equal(barraSanfona('meia'), undefined);
  const m = casaco();
  const c = compilarPeca(m, { ...m.pecas![0], emRedondo: false, zonas: [], carreiras: [{ id: 'a', pontos: 20, ponto: 'sanfona_4x4', vezes: 2 }] });
  const l = c.linhas[0];
  assert.equal(Array.from({ length: 20 }, (_, i) => celula(c, l, l.esq + i) === 'meia' ? 'm' : 't').join(''), 'mmmmttttmmmmttttmmmm');
  assert.match(instrucaoCarreira(m, c, l), /^\*4 m, 4 tr\* 2x, 4 m\./);
  // no avesso troca: o que é meia por fora é tricô
  assert.match(instrucaoCarreira(m, c, c.linhas[1]), /^\*4 tr, 4 m\* 2x, 4 tr\./);
  assert.ok(!c.avisos.some((a) => a.codigo === 'sanfona_multiplo'));
  const c2 = compilarPeca(m, { ...m.pecas![0], emRedondo: false, zonas: [], carreiras: [{ id: 'a', pontos: 22, ponto: 'sanfona_3x2', vezes: 1 }] });
  assert.match(c2.avisos.find((a) => a.codigo === 'sanfona_multiplo')!.mensagem, /barra 3x2 .* múltiplo de 5 \+ 3/);
});
