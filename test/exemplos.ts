import type { ModeloReceita } from '../src/core/modelo.ts';

const agora = '2026-12-18T00:00:00.000Z';

export function cachecol(): ModeloReceita {
  return {
    id: 'm1', schemaVersion: 3, nome: 'Cachecol canelado', criadoEm: agora, atualizadoEm: agora,
    tecnica: 'trico',
    fio: { categoria: 'medio', rotulo: { metros: 200, gramas: 100 } },
    ferramenta: { diametroMm: 5 },
    ponto: {
      codigo: 'fantasia',
      fantasia: { nome: 'Ponto canelado', legenda: 'C1: *2 m, 2 tr*, 2 m. C2: como se apresenta.', multiploPontos: { de: 4, mais: 2 } },
      barra: { codigo: 'sanfona_2x2', alturaCm: 4 },
    },
    amostras: [{ id: 'a1', papel: 'principal', larguraCm: 10, pontos: 18, alturaCm: 10, carreiras: 24, lavadaBloqueada: true }],
    amostraPrincipalId: 'a1',
    tamanhos: [{ id: 'unico', rotulo: 'Único' }], tamanhoAtivoId: 'unico',
    medidas: { unico: { largura: 25, comprimento: 160 } },
    molde: { tipo: 'retangulo', versao: 1, params: { ourelas: 1, barra: { onde: 'inferior_superior' } } },
    secoes: [], regras: [],
  };
}

export function manta(): ModeloReceita {
  const m = cachecol();
  return {
    ...m, id: 'm2', nome: 'Manta em ponto alto', tecnica: 'croche',
    fio: { categoria: 'grosso' }, ferramenta: { diametroMm: 8 },
    ponto: { codigo: 'pa' },
    amostras: [{ id: 'a1', papel: 'principal', larguraCm: 10, pontos: 11, alturaCm: 10, carreiras: 6 }],
    medidas: { unico: { largura: 80, comprimento: 100 } },
    molde: { tipo: 'retangulo', versao: 1, params: { ourelas: 0 } },
  };
}

export function raglan(): ModeloReceita {
  const m = cachecol();
  return {
    ...m, id: 'm3', nome: 'Blusa raglan', ferramenta: { diametroMm: 4.5 },
    ponto: { codigo: 'meia', barra: { codigo: 'sanfona_2x2', alturaCm: 3 } },
    amostras: [{ id: 'a1', papel: 'principal', larguraCm: 10, pontos: 20, alturaCm: 10, carreiras: 28 }],
    medidas: { unico: { pescoco: 40, busto: 90, braco: 28, profundidade_cava: 20, axila: 4 } },
    molde: { tipo: 'raglan_topdown', versao: 1, params: { folgaCorpoCm: 10, folgaBracoCm: 5, pontosLinhaRaglan: 0 } },
  };
}

/** Casaco: barra 2x2, ponto meia, área de fantasia e diminuições por posição. */
export function casaco(): ModeloReceita {
  const m = raglan();
  return {
    ...m, id: 'm4', nome: 'Casaco', ponto: { codigo: 'meia' },
    amostras: [{ id: 'a1', papel: 'principal', larguraCm: 10, pontos: 20, alturaCm: 10, carreiras: 28 }],
    medidas: { unico: {} },
    molde: { tipo: 'livre', versao: 1, params: {} },
    fantasias: [{ id: 'f1', nome: 'Trança', simbolo: 'X', cor: '#c77d8f', multiploPontos: 5 }],
    pecas: [{
      id: 'costas', nome: 'Costas', vista: 'costas', direcao: 'baixo_para_cima', emRedondo: false, arrematar: true,
      carreiras: [
        { id: 'g1', pontos: 102, ponto: 'sanfona_2x2', vezes: 14 },
        { id: 'g2', pontos: 102, ponto: 'meia', vezes: 56 },
        { id: 'g3', pontos: 102, ponto: 'meia', vezes: 1, diminuir: [2, 100] }, // carreira 71
        { id: 'g4', pontos: 100, ponto: 'meia', vezes: 3 },
        { id: 'g5', pontos: 100, ponto: 'meia', vezes: 2, diminuir: [2, 98] },  // 75 e 76
      ],
      zonas: [{ id: 'z1', ponto: 'f1', carreiras: { de: 15, ate: 70 }, colunas: { de: 48, ate: 52 }, ref: { colunas: 102, carreiras: 76 } }],
    }],
  };
}

/** O mesmo tipo de peça no formato v2 (blocos em cm), para testar a conversão. */
export function casacoV2(): any {
  const m = casaco();
  return {
    ...m, schemaVersion: 2,
    pecas: [{
      id: 'costas', nome: 'Costas', vista: 'costas', direcao: 'baixo_para_cima', emRedondo: false,
      blocos: [
        { id: 'b1', tipo: 'montar', larguraCm: 50 },
        { id: 'b2', tipo: 'trecho', alturaCm: 5, ponto: 'sanfona_2x2' },
        { id: 'b3', tipo: 'trecho', alturaCm: 20, ponto: 'meia' },
        { id: 'b4', tipo: 'forma', alturaCm: 10, larguraFinalCm: 44, onde: 'bordas', ponto: 'meia' },
        { id: 'b5', tipo: 'arrematar' },
      ],
      ajustes: [{ id: 'aj1', carreira: 20, delta: -4, onde: 'distribuido' }],
      zonas: [],
    }],
  };
}
