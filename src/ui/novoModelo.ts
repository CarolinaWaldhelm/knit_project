import { PONTOS_LIVRE, pontoBase } from '../core/livre.ts';
import { SCHEMA_VERSION, type BlocoPeca, type ConfigPonto, type ModeloReceita, type Peca, type Tecnica } from '../core/modelo.ts';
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
    blocos: p.blocos.map((b) => ('ponto' in b && !valido.has(b.ponto) ? { ...b, ponto: pontoBase(tecnica) } : b)),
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

export type ModeloPeca = 'costas' | 'frente' | 'manga' | 'branco';

/** Peça nova com blocos de partida (medidas em cm, a usuária ajusta). */
export function novaPeca(m: ModeloReceita, tipo: ModeloPeca): Peca {
  const id = () => novoId();
  const base = pontoBase(m.tecnica);
  const barra = m.tecnica === 'trico' ? 'sanfona_2x2' : base;
  const corpo: BlocoPeca[] = [
    { id: id(), tipo: 'montar', larguraCm: 50 },
    { id: id(), tipo: 'trecho', alturaCm: 5, ponto: barra },
    { id: id(), tipo: 'trecho', alturaCm: 35, ponto: base },
    { id: id(), tipo: 'forma', alturaCm: 10, larguraFinalCm: 44, onde: 'bordas', ponto: base },
    { id: id(), tipo: 'arrematar' },
  ];
  const n = (m.pecas ?? []).filter((p) => p.vista === (tipo === 'branco' ? 'outra' : tipo)).length;
  const sufixo = n ? ` ${n + 1}` : '';
  const peca = (nome: string, vista: Peca['vista'], blocos: BlocoPeca[]): Peca => ({
    id: id(), nome: nome + sufixo, vista, direcao: 'baixo_para_cima', emRedondo: false, blocos, ajustes: [], zonas: [],
  });
  switch (tipo) {
    case 'costas': return peca('Costas', 'costas', corpo);
    case 'frente': return peca('Frente', 'frente', corpo.map((b) => (b.tipo === 'montar' ? { ...b, larguraCm: 25 } : b.tipo === 'forma' ? { ...b, larguraFinalCm: 22 } : b)));
    case 'manga': return peca('Manga', 'manga', [
      { id: id(), tipo: 'montar', larguraCm: 22 },
      { id: id(), tipo: 'trecho', alturaCm: 5, ponto: barra },
      { id: id(), tipo: 'forma', alturaCm: 35, larguraFinalCm: 34, onde: 'bordas', ponto: base },
      { id: id(), tipo: 'arrematar' },
    ]);
    default: return peca('Peça', 'outra', [{ id: id(), tipo: 'montar', larguraCm: 20 }, { id: id(), tipo: 'trecho', alturaCm: 10, ponto: base }]);
  }
}

/** Cópia de uma peça com ids novos (ex.: a outra manga). */
export function duplicarPeca(p: Peca): Peca {
  return {
    ...p, id: novoId(), nome: `${p.nome} (cópia)`,
    blocos: p.blocos.map((b) => ({ ...b, id: novoId() })),
    ajustes: p.ajustes.map((a) => ({ ...a, id: novoId() })),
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
