import type { ModeloReceita } from '../src/core/modelo.ts';

const agora = '2026-12-18T00:00:00.000Z';

export function cachecol(): ModeloReceita {
  return {
    id: 'm1', schemaVersion: 2, nome: 'Cachecol canelado', criadoEm: agora, atualizadoEm: agora,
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

/** Casaco do MVP: barra 2x2, ponto meia, zona de fantasia e diminuições. */
export function casaco(): ModeloReceita {
  const m = raglan();
  return {
    ...m, id: 'm4', nome: 'Casaco', ponto: { codigo: 'meia' },
    amostras: [{ id: 'a1', papel: 'principal', larguraCm: 10, pontos: 20, alturaCm: 10, carreiras: 28 }],
    medidas: { unico: {} },
    molde: { tipo: 'livre', versao: 1, params: {} },
    fantasias: [{ id: 'f1', nome: 'Trança', simbolo: 'X', cor: '#c77d8f', multiploPontos: 5 }],
    pecas: [{
      id: 'costas', nome: 'Costas', vista: 'costas', direcao: 'baixo_para_cima', emRedondo: false,
      blocos: [
        { id: 'b1', tipo: 'montar', larguraCm: 50 },               // 100 pts
        { id: 'b2', tipo: 'trecho', alturaCm: 5, ponto: 'sanfona_2x2' }, // 14 carr
        { id: 'b3', tipo: 'trecho', alturaCm: 20, ponto: 'meia' },  // 56 carr
        { id: 'b4', tipo: 'forma', alturaCm: 10, larguraFinalCm: 44, onde: 'bordas', ponto: 'meia' }, // 28 carr, 100→88
        { id: 'b5', tipo: 'arrematar' },
      ],
      ajustes: [{ id: 'aj1', carreira: 20, delta: -4, onde: 'distribuido' }],
      zonas: [{ id: 'z1', ponto: 'f1', carreiras: { de: 15, ate: 70 }, colunas: { de: 45, ate: 49 }, ref: { colunas: 100, carreiras: 98 } }],
    }],
  };
}
