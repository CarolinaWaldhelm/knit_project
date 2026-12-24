import { PONTOS_LIVRE, pontoBase } from '../core/livre.ts';
import { SCHEMA_VERSION, type ConfigPonto, type Fantasia, type ModeloReceita, type Peca, type Tecnica } from '../core/modelo.ts';
import { montarPecas, type ReceitaLida } from '../core/receita.ts';
import { novoId } from '../storage/indexeddb.ts';

export function novoModelo(tipo: 'retangulo' | 'livre' = 'retangulo'): ModeloReceita {
  const m = novoRetangulo();
  if (tipo === 'retangulo') return m;
  return {
    ...m,
    nome: m.nome.replace('Novo modelo', 'Novo projeto'),
    molde: { tipo: 'livre', versao: 1, params: {} },
    pecas: [],
    fantasias: [{ id: novoId(), nome: 'Fantasia A', simbolo: 'X', cor: '#c77d8f' }],
  };
}

function novoRetangulo(): ModeloReceita {
  const agora = new Date().toISOString();
  const amostraId = novoId();
  const data = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return {
    id: novoId(),
    schemaVersion: SCHEMA_VERSION,
    nome: `Novo modelo ${data}`,
    criadoEm: agora,
    atualizadoEm: agora,
    tecnica: 'trico',
    fio: {},
    ferramenta: { diametroMm: 4 },
    ponto: { codigo: 'meia' },
    // 0 = ainda não medido. A amostra real é sempre a fonte dos números.
    amostras: [{ id: amostraId, papel: 'principal', larguraCm: 10, pontos: 0, alturaCm: 10, carreiras: 0 }],
    amostraPrincipalId: amostraId,
    tamanhos: [{ id: 'unico', rotulo: 'Único' }],
    tamanhoAtivoId: 'unico',
    medidas: { unico: {} },
    molde: { tipo: 'retangulo', versao: 1, params: { ourelas: 1, carreirasPares: true } },
    secoes: [],
    regras: [],
  };
}

/** Trocar de técnica: mantém amostra e medidas; troca o ponto básico; preserva o fantasia. */
export function trocarTecnica(m: ModeloReceita, tecnica: Tecnica): ModeloReceita {
  if (m.tecnica === tecnica) return m;
  const ponto: ConfigPonto = m.ponto.codigo === 'fantasia'
    ? { codigo: 'fantasia', fantasia: m.ponto.fantasia }
    : { codigo: tecnica === 'trico' ? 'meia' : 'pb' };
  // Construtor livre: pontos que não existem na outra técnica viram o ponto básico dela.
  const valido = new Set([...PONTOS_LIVRE[tecnica].map((p) => p.id), ...(m.fantasias ?? []).map((f) => f.id)]);
  const pecas = m.pecas?.map((p) => ({
    ...p,
    carreiras: p.carreiras.map((g) => (valido.has(g.ponto) ? g : { ...g, ponto: pontoBase(tecnica) })),
    zonas: p.zonas.filter((z) => valido.has(z.ponto)),
  }));
  const molde = m.molde.tipo === 'retangulo'
    ? { ...m.molde, params: { ...m.molde.params, ourelas: tecnica === 'trico' ? 1 : 0, barra: undefined } }
    : m.molde;
  return {
    ...m,
    tecnica,
    ponto,
    ferramenta: { ...m.ferramenta, tipo: tecnica === 'croche' ? 'croche' : undefined },
    molde,
    pecas,
  };
}

export type ModeloPeca = 'costas' | 'frente' | 'corpo' | 'manga' | 'branco';

/**
 * Peça nova com carreiras de partida (barra + corpo), calculadas pela amostra
 * para larguras e alturas típicas. A usuária ajusta carreira a carreira.
 */
export function novaPeca(m: ModeloReceita, tipo: ModeloPeca): Peca {
  const a = m.amostras.find((x) => x.id === m.amostraPrincipalId);
  const ppc = a && a.pontos > 0 && a.larguraCm > 0 ? a.pontos / a.larguraCm : 2;
  const cpc = a && a.carreiras > 0 && a.alturaCm > 0 ? a.carreiras / a.alturaCm : 2.8;
  const redondo = tipo === 'corpo';
  const base = pontoBase(m.tecnica);
  const barra = m.tecnica === 'trico' ? 'sanfona_2x2' : base;
  // Barra 2x2: no plano múltiplo de 4 + 2; em redondo, múltiplo de 4.
  const pts = (cm: number) => {
    const n = Math.max(4, Math.round(cm * ppc));
    if (m.tecnica !== 'trico') return n;
    return redondo ? Math.round(n / 4) * 4 : Math.round((n - 2) / 4) * 4 + 2;
  };
  const carr = (cm: number) => (redondo ? Math.max(1, Math.round(cm * cpc)) : Math.max(2, 2 * Math.round((cm * cpc) / 2)));
  const largura = { costas: 50, frente: 25, corpo: 100, manga: 24, branco: 20 }[tipo];
  const altura = { costas: 40, frente: 40, corpo: 40, manga: 40, branco: 10 }[tipo];
  const n = pts(largura);
  const carreiras: Peca['carreiras'] = tipo === 'branco'
    ? [{ id: novoId(), pontos: n, ponto: base, vezes: carr(altura) }]
    : [
      { id: novoId(), pontos: n, ponto: barra, vezes: carr(5) },
      { id: novoId(), pontos: n, ponto: base, vezes: carr(altura - 5) },
    ];
  const vista = tipo === 'branco' ? 'outra' : tipo;
  const nomes = { costas: 'Costas', frente: 'Frente', corpo: 'Corpo', manga: 'Manga', branco: 'Peça' };
  const k = (m.pecas ?? []).filter((p) => p.vista === vista).length;
  return {
    id: novoId(), nome: nomes[tipo] + (k ? ` ${k + 1}` : ''), vista, direcao: 'baixo_para_cima', emRedondo: redondo,
    carreiras, arrematar: true, zonas: [],
  };
}

/** Cópia de uma peça com ids novos (ex.: a outra manga). */
export function duplicarPeca(p: Peca): Peca {
  return {
    ...p, id: novoId(), nome: `${p.nome} (cópia)`,
    carreiras: p.carreiras.map((g) => ({ ...g, id: novoId() })),
    zonas: p.zonas.map((z) => ({ ...z, id: novoId() })),
  };
}

/** Adaptação: cópia independente, com link para o original. */
export function adaptacao(m: ModeloReceita): ModeloReceita {
  const agora = new Date().toISOString();
  return {
    ...structuredClone(m),
    id: novoId(), nome: `${m.nome} (adaptação)`, criadoEm: agora, atualizadoEm: agora,
    derivadoDe: { modeloId: m.id, nome: m.nome, em: agora },
    resultado: undefined,
  };
}

// ---------------------------------------------------------------------------
// Novo projeto do zero (formato) e a partir de uma receita em texto
// ---------------------------------------------------------------------------

const CORES_FANTASIA = ['#c77d8f', '#5b8db8', '#7da36b', '#d09a4e', '#8c6bb1', '#4fa3a5'];

/** Projeto em branco com uma primeira peça em redondo ou no plano. */
export function projetoDoZero(nome: string, tecnica: Tecnica, formato: 'redondo' | 'plano'): ModeloReceita {
  let m = novoModelo('livre');
  if (nome.trim()) m.nome = nome.trim();
  m = trocarTecnica(m, tecnica);
  const p = novaPeca(m, formato === 'redondo' ? 'corpo' : 'branco');
  p.nome = formato === 'redondo' ? 'Peça em redondo' : 'Peça';
  p.emRedondo = formato === 'redondo';
  if (formato === 'redondo') p.vista = 'outra';
  return { ...m, pecas: [p] };
}

/** Pontos e carreiras por cm da amostra principal (sem amostra: undefined). */
export function gaugeDoModelo(m: ModeloReceita): { ppc: number; cpc: number } | undefined {
  const a = m.amostras.find((x) => x.id === m.amostraPrincipalId);
  return a && a.pontos > 0 && a.carreiras > 0 && a.larguraCm > 0 && a.alturaCm > 0
    ? { ppc: a.pontos / a.larguraCm, cpc: a.carreiras / a.alturaCm } : undefined;
}

/**
 * Peças da receita na amostra do projeto. Os pontos fantasia que a receita cita
 * entram no projeto (reaproveita os de mesmo nome).
 */
export function pecasDaReceita(m: ModeloReceita, rl: ReceitaLida): { pecas: Peca[]; fantasias: Fantasia[] } {
  const fantasias = [...(m.fantasias ?? [])];
  const porNome = (nome: string) => {
    let f = fantasias.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
    if (!f) {
      f = { id: novoId(), nome, simbolo: nome.slice(0, 1).toUpperCase(), cor: CORES_FANTASIA[fantasias.length % CORES_FANTASIA.length], tipo: 'ponto' };
      fantasias.push(f);
    }
    return f.id;
  };
  const destino = gaugeDoModelo(m) ?? { ppc: 2, cpc: 2.8 };
  const origem = rl.amostra ? { ppc: rl.amostra.pontos / rl.amostra.cm, cpc: rl.amostra.carreiras / rl.amostra.cm } : undefined;
  const pecas = montarPecas(rl, { origem, destino, tecnica: m.tecnica, fantasia: porNome, novoId });
  return { pecas, fantasias };
}

export function projetoDaReceita(texto: string, tamanho: number, rl: ReceitaLida, sua?: { pts10: number; carr10: number; agulhaMm?: number }): ModeloReceita {
  let m = novoModelo('livre');
  m = trocarTecnica(m, rl.tecnica);
  const primeira = texto.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  if (primeira && primeira.length <= 60 && rl.linhas[0]?.resumo === 'Texto (sem instrução)') m.nome = primeira;
  else m.nome = 'Projeto da receita';
  const a = m.amostras[0];
  const g = sua ?? (rl.amostra ? { pts10: (rl.amostra.pontos / rl.amostra.cm) * 10, carr10: (rl.amostra.carreiras / rl.amostra.cm) * 10 } : undefined);
  if (g) m.amostras = [{ ...a, larguraCm: 10, alturaCm: 10, pontos: Math.round(g.pts10 * 10) / 10, carreiras: Math.round(g.carr10 * 10) / 10 }];
  const agulha = sua?.agulhaMm ?? rl.agulhaMm;
  if (agulha) m.ferramenta = { ...m.ferramenta, diametroMm: agulha };
  if (rl.fio?.metros && rl.fio.gramas && !sua) m.fio = { ...m.fio, nome: rl.fio.nome, rotulo: { metros: rl.fio.metros, gramas: rl.fio.gramas } };
  m.fantasias = [];
  const { pecas, fantasias } = pecasDaReceita(m, rl);
  return {
    ...m, pecas, fantasias,
    receitaOriginal: { texto, tamanho, amostra: rl.amostra, agulhaMm: rl.agulhaMm, fio: rl.fio },
  };
}
