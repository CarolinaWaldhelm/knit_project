/**
 * Construtor livre: transforma os blocos de uma peça (medidas em cm) em
 * carreiras, com a contagem de pontos, o lado, os aumentos/diminuições e o
 * contorno 2D em escala. Tudo aqui é calculado; nada é guardado.
 *
 * Convenções:
 * - Carreira 0 = montagem; carreira 1 = a primeira depois dela.
 * - No plano, carreiras ímpares são do lado direito e pares do avesso.
 * - A grade mostra o lado direito: colunas da esquerda para a direita como no
 *   desenho; "esquerda"/"direita" referem-se ao desenho.
 */
import { calcularGauge, fmt, type Gauge } from './calculos.ts';
import type {
  Amostra, Aviso, BlocoPeca, Fantasia, Id, LadoForma, ModeloReceita, Padrao, Peca, PontoLivre, Tecnica, ZonaPonto,
} from './modelo.ts';

// ---------------------------------------------------------------------------
// Catálogo de pontos do construtor
// ---------------------------------------------------------------------------

export interface PontoCatalogo {
  id: PontoLivre;
  nome: string;
  abrev: string;
  simbolo: string;
  /** Pode ser usado numa zona (célula a célula); sanfona e liga são só de trecho. */
  zona: boolean;
}

export const PONTOS_LIVRE: Record<Tecnica, PontoCatalogo[]> = {
  trico: [
    { id: 'meia', nome: 'Ponto meia', abrev: 'm', simbolo: '', zona: true },
    { id: 'trico', nome: 'Ponto tricô', abrev: 'tr', simbolo: '–', zona: true },
    { id: 'liga', nome: 'Liga (tudo em meia)', abrev: 'm', simbolo: '', zona: false },
    { id: 'sanfona_1x1', nome: 'Barra sanfona 1x1', abrev: '', simbolo: '', zona: false },
    { id: 'sanfona_2x2', nome: 'Barra sanfona 2x2', abrev: '', simbolo: '', zona: false },
    { id: 'sanfona_3x3', nome: 'Barra sanfona 3x3', abrev: '', simbolo: '', zona: false },
    { id: 'sanfona_4x4', nome: 'Barra sanfona 4x4', abrev: '', simbolo: '', zona: false },
    { id: 'sanfona_5x5', nome: 'Barra sanfona 5x5', abrev: '', simbolo: '', zona: false },
  ],
  croche: [
    { id: 'pb', nome: 'Ponto baixo', abrev: 'pb', simbolo: '×', zona: true },
    { id: 'mpa', nome: 'Ponto médio', abrev: 'mpa', simbolo: 'T', zona: true },
    { id: 'pa', nome: 'Ponto alto', abrev: 'pa', simbolo: '‡', zona: true },
    { id: 'pbx', nome: 'Ponto baixíssimo', abrev: 'pbx', simbolo: '•', zona: true },
  ],
};

/** Barra sanfona: quantos pontos em meia e quantos em tricô (id `sanfona_AxB`, ex.: sanfona_4x4, sanfona_3x2). */
export function barraSanfona(id: PontoLivre): { meia: number; trico: number } | undefined {
  const r = /^sanfona_(\d+)x(\d+)$/.exec(id);
  if (!r) return undefined;
  const meia = Number(r[1]); const trico = Number(r[2]);
  return meia >= 1 && trico >= 1 && meia <= 20 && trico <= 20 ? { meia, trico } : undefined;
}

/** Múltiplo que deixa a barra simétrica: no plano começa e termina em meia (A + B, mais A). */
function multiploSanfona(id: PontoLivre, plano: boolean): { de: number; mais: number; nome: string } | undefined {
  const b = barraSanfona(id);
  return b && { de: b.meia + b.trico, mais: plano ? b.meia : 0, nome: `${b.meia}x${b.trico}` };
}

export function pontoBase(tecnica: Tecnica): PontoLivre {
  return tecnica === 'trico' ? 'meia' : 'pb';
}

export function infoPonto(m: Pick<ModeloReceita, 'tecnica' | 'fantasias'>, id: PontoLivre):
  { nome: string; abrev: string; simbolo: string; cor?: string; fantasia?: Fantasia } {
  const f = m.fantasias?.find((x) => x.id === id);
  if (f) return { nome: f.nome, abrev: f.nome, simbolo: f.simbolo, cor: f.cor, fantasia: f };
  const c = [...PONTOS_LIVRE.trico, ...PONTOS_LIVRE.croche].find((x) => x.id === id);
  const b = barraSanfona(id);
  if (!c && b) return { nome: `Barra sanfona ${b.meia}x${b.trico}`, abrev: '', simbolo: '' };
  return c ?? { nome: id, abrev: id, simbolo: '?' };
}

// ---------------------------------------------------------------------------
// Compilação
// ---------------------------------------------------------------------------

export interface EventoLinha {
  tipo: 'aumento' | 'diminuicao';
  /** Pontos ganhos/perdidos nesta carreira (sempre positivo). */
  pontos: number;
  onde: LadoForma | 'distribuido' | 'pontos';
  /** Com onde = 'pontos': posições contadas do início da carreira. */
  posicoes?: number[];
  origem: 'bloco' | 'ajuste';
  /** Repetição dentro do bloco de forma: "3 de 6". */
  rep?: { i: number; total: number };
}

export interface LinhaCompilada {
  n: number;
  lado: 'direito' | 'avesso';
  antes: number;
  depois: number;
  /** Primeira coluna da grade ocupada depois desta carreira. */
  esq: number;
  ponto: PontoLivre;
  /** Grupo de carreiras (ou bloco v2) de onde a carreira vem. */
  blocoId: Id;
  eventos: EventoLinha[];
  /** Células com diminuição/aumento: índice do ponto na ordem da grade (ver `partes`) → tipo. */
  marcas?: Record<number, 'dim' | 'aum'>;
  /**
   * Em redondo: a carreira na grade em duas partes, frente e costas, cada uma no seu lugar
   * (os pontos, na ordem da grade, enchem a frente e depois as costas). Sem isso: de `esq`, contínua.
   */
  partes?: Parte[];
  /** Em redondo: quantos pontos da carreira são da frente (o resto é das costas). */
  frente?: number;
  /** Diminuições: para onde inclina cada uma (mesmo índice de `marcas`). e = esquerda (2 juntos torcido), d = direita (2 juntos). */
  inclina?: Record<number, 'e' | 'd'>;
  /** Diminuições: os dois pontos da carreira anterior (índices dela, como em `marcas`) tricotados juntos, e o lado em que inclinam. */
  juntos?: { a: number; b: number; inclina: 'e' | 'd' }[];
}

/** Nome de uma diminuição, pelo lado em que inclina e pelo lado da carreira. */
export function nomeDiminuicao(inclina: 'e' | 'd' | undefined, avesso: boolean): string {
  const base = avesso ? '2 juntos em tricô' : '2 juntos';
  return inclina === 'e' ? `${base} torcido` : base;
}

/** Trecho contínuo de uma carreira na grade. */
export interface Parte { esq: number; n: number }

/** Os trechos da carreira na grade, na ordem dos pontos. */
export function trechosDaLinha(l: Pick<LinhaCompilada, 'esq' | 'depois' | 'partes'>): Parte[] {
  return l.partes ?? [{ esq: l.esq, n: l.depois }];
}

/** Colunas da grade ocupadas pela carreira, na ordem dos pontos (índice = posição em `marcas`). */
export function colunasDaLinha(l: Pick<LinhaCompilada, 'esq' | 'depois' | 'partes'>): number[] {
  return trechosDaLinha(l).flatMap((t) => Array.from({ length: t.n }, (_, i) => t.esq + i));
}

/** Índice do ponto (ordem da grade) na coluna `col`, ou -1 se a carreira não passa por ali. */
export function indiceDaColuna(l: Pick<LinhaCompilada, 'esq' | 'depois' | 'partes'>, col: number): number {
  let i = 0;
  for (const t of trechosDaLinha(l)) {
    if (col >= t.esq && col < t.esq + t.n) return i + col - t.esq;
    i += t.n;
  }
  return -1;
}

/** Em redondo, a frente fica com a metade (com número ímpar, um a mais). */
export function pontosDaFrente(total: number): number {
  return Math.ceil(total / 2);
}

/**
 * Onde pôr `quantas` diminuições (ou aumentos) numa carreira de `pontos`, em intervalos o mais
 * iguais possível. Em redondo começa no 2º ponto (diminuição) ou depois do 1º (aumento) e
 * segue a volta; no plano fica simétrico em relação ao meio.
 */
export function distribuirPosicoes(pontos: number, quantas: number, tipo: 'diminuir' | 'aumentar', emRedondo: boolean): number[] {
  const q = Math.max(0, Math.min(Math.floor(quantas), tipo === 'diminuir' ? Math.floor(pontos / 2) : pontos));
  if (!q || pontos < 2) return [];
  const passo = pontos / q;
  const max = tipo === 'diminuir' ? pontos - 1 : pontos;
  const lim = (x: number) => Math.max(1, Math.min(max, x));
  const xs: number[] = [];
  if (emRedondo) {
    for (let k = 0; k < q; k++) xs.push(lim((tipo === 'diminuir' ? 2 : 1) + Math.round(k * passo)));
  } else {
    // Metade esquerda e o espelho dela; com número ímpar, uma no meio.
    for (let k = 0; k < Math.floor(q / 2); k++) { const x = lim(Math.round((k + 0.5) * passo)); xs.push(x, lim(pontos - x)); }
    if (q % 2) xs.push(lim(Math.floor(pontos / 2)));
  }
  return [...new Set(xs)].sort((a, b) => a - b);
}

export interface GrupoCompilado {
  grupoId: Id;
  de: number;
  ate: number;
  pontosInicio: number;
  pontosFim: number;
  /** Altura somada até o fim do grupo (cm), se houver amostra. */
  alturaAcumCm?: number;
}

export interface BlocoCompilado {
  blocoId: Id;
  tipo: BlocoPeca['tipo'];
  /** Carreiras do bloco (montagem = 0–0; arremate = depois da última). */
  de: number;
  ate: number;
  pontosInicio: number;
  pontosFim: number;
  texto: string;
}

export interface PecaCompilada {
  peca: Peca;
  gauge?: Gauge;
  montagem: number;
  /** Coluna da grade onde começa a montagem. */
  esqMontagem: number;
  linhas: LinhaCompilada[];
  /** Pontos arrematados no fim (0 se a peça não termina com arremate). */
  arremate: number;
  colunas: number;
  blocos: BlocoCompilado[];
  grupos: GrupoCompilado[];
  avisos: Aviso[];
  alturaCm: number;
  larguraMaxCm: number;
  /** Padrões desenhados do modelo (para as áreas com padrão). */
  padroes?: Padrao[];
  /** Em redondo: a montagem em frente e costas, e quantas colunas a frente ocupa na grade. */
  partesMontagem?: Parte[];
  colunasFrente?: number;
  /** Em redondo: qual parte o desenho mostra (0 = frente, padrão; 1 = costas). */
  parteDesenho?: 0 | 1;
}

/** Em redondo: o mesmo resultado, para desenhar a frente (0) ou as costas (1). */
export function vistaParte(c: PecaCompilada, k: 0 | 1): PecaCompilada {
  return { ...c, parteDesenho: k };
}

/** Coluna da grade onde começa a parte desenhada (as costas vêm depois da frente e de 1 coluna vazia). */
export function inicioParte(c: PecaCompilada): number {
  return c.partesMontagem && c.parteDesenho === 1 ? (c.colunasFrente ?? 0) + 1 : 0;
}

/** Largura do desenho da peça em cm: em redondo, só a frente (o tubo deitado). */
export function larguraDesenhoCm(c: PecaCompilada): number {
  if (!c.gauge) return 0;
  if (c.partesMontagem && c.parteDesenho === 1) return (c.colunas - inicioParte(c)) / c.gauge.ptsPorCm;
  return (c.colunasFrente ?? c.colunas * fatorDeitada(c)) / c.gauge.ptsPorCm;
}

function amostraDa(m: ModeloReceita, p: Peca): Amostra | undefined {
  return m.amostras.find((a) => a.id === (p.amostraId ?? m.amostraPrincipalId)) ?? m.amostras[0];
}

export function gaugeDaPeca(m: ModeloReceita, p: Peca): Gauge | undefined {
  const a = amostraDa(m, p);
  try { return a ? calcularGauge(a) : undefined; } catch { return undefined; }
}

/** Carreiras de uma altura em cm; no plano, arredonda para par (termina do mesmo lado). */
export function carreirasDe(alturaCm: number, carrPorCm: number, plano: boolean): number {
  const x = Math.max(0, alturaCm) * carrPorCm;
  return plano ? Math.max(2, 2 * Math.round(x / 2)) : Math.max(1, Math.round(x));
}

export function pontosDe(larguraCm: number, ptsPorCm: number): number {
  return Math.max(1, Math.round(Math.max(0, larguraCm) * ptsPorCm));
}

/** Variação da coluna esquerda quando a carreira muda `delta` pontos. */
function deslocamento(delta: number, onde: LadoForma | 'distribuido'): number {
  if (onde === 'esquerda') return -delta;
  if (onde === 'direita') return 0;
  return -Math.trunc(delta / 2); // bordas e distribuído: metade de cada lado
}

/**
 * Posições dos eventos de um bloco de forma: espaçados por igual; no plano, com
 * intervalo par sempre que possível, para cair sempre no lado direito.
 */
export function posicoesEventos(carreiras: number, eventos: number, plano: boolean): number[] {
  if (eventos <= 0) return [];
  let a = Math.floor(carreiras / eventos);
  if (a < 1) return [];
  if (plano && a % 2 === 1 && a > 1) a -= 1;
  const r: number[] = [];
  for (let j = 1; j <= eventos; j++) r.push(plano && a % 2 === 0 ? j * a - 1 : j * a);
  return r;
}

const ONDE_TXT: Record<LadoForma | 'distribuido', string> = {
  bordas: 'em cada borda', esquerda: 'na borda esquerda', direita: 'na borda direita', distribuido: 'distribuídos na carreira',
};

const lista = (ns: (number | string)[]) => (ns.length === 1 ? String(ns[0]) : `${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`);

/** "dim 1 pt em cada borda" / "dim nos pontos 2 e 9" */
export function textoEvento(e: Pick<EventoLinha, 'tipo' | 'pontos' | 'onde' | 'posicoes'>): string {
  const v = e.tipo === 'aumento' ? 'aum' : 'dim';
  if (e.onde === 'pontos') {
    const ps = e.posicoes ?? [];
    return e.tipo === 'aumento'
      ? `aum 1 pt depois ${ps.length === 1 ? 'do ponto' : 'dos pontos'} ${lista(ps)}`
      : `dim ${ps.length === 1 ? 'no ponto' : 'nos pontos'} ${lista(ps)} (2 juntos)`;
  }
  const n = e.onde === 'bordas' ? e.pontos / 2 : e.pontos;
  return `${v} ${fmt(n, 1)} pt${n === 1 ? '' : 's'} ${ONDE_TXT[e.onde]}`;
}

/** "a cada 6 carr, 6x" a partir das posições. */
function textoRitmo(pos: number[]): string {
  if (pos.length === 1) return `na carreira ${pos[0]}`;
  const passo = pos[1] - pos[0];
  const regular = pos.every((p, i) => i === 0 || p - pos[i - 1] === passo);
  return regular ? `a cada ${passo} carr, ${pos.length}x` : `${pos.length}x (carreiras ${pos.join(', ')})`;
}

/** Formato v2 (blocos em cm): usado só para converter peças antigas. */
export function compilarBlocos(m: ModeloReceita, p: Peca): PecaCompilada {
  const blocosV2 = p.blocos ?? [];
  const ajustesV2 = p.ajustes ?? [];
  const avisos: Aviso[] = [];
  const av = (nivel: Aviso['nivel'], codigo: string, mensagem: string) => avisos.push({ nivel, codigo, mensagem, secaoId: p.id });
  const vazio: PecaCompilada = {
    peca: p, montagem: 0, esqMontagem: 0, linhas: [], arremate: 0, colunas: 0, blocos: [], grupos: [], avisos, alturaCm: 0, larguraMaxCm: 0,
  };
  const g = gaugeDaPeca(m, p);
  if (!g) { av('erro', 'amostra_incompleta', 'Preencha a amostra no Setup para calcular a peça.'); return { ...vazio }; }
  const primeiro = blocosV2[0];
  if (!primeiro || primeiro.tipo !== 'montar') {
    av('erro', 'sem_montagem', 'A peça começa com a montagem: adicione um bloco "Montar".');
    return { ...vazio, gauge: g };
  }

  const plano = !p.emRedondo;
  const ajustes = new Map<number, NonNullable<Peca['ajustes']>>();
  for (const a of ajustesV2) ajustes.set(a.carreira, [...(ajustes.get(a.carreira) ?? []), a]);

  const linhas: LinhaCompilada[] = [];
  const blocos: BlocoCompilado[] = [];
  let pts = pontosDe(primeiro.larguraCm, g.ptsPorCm);
  const montagem = pts;
  let esq = 0;
  let arremate = 0;
  blocos.push({ blocoId: primeiro.id, tipo: 'montar', de: 0, ate: 0, pontosInicio: pts, pontosFim: pts,
    texto: `${pts} pts (${fmt(pts / g.ptsPorCm)} cm)` });

  const linha = (blocoId: Id, ponto: PontoLivre, evBloco?: EventoLinha & { delta: number }) => {
    const n = linhas.length + 1;
    const antes = pts;
    const eventos: EventoLinha[] = [];
    const aplicar = (delta: number, onde: LadoForma | 'distribuido' | 'pontos', ev: EventoLinha) => {
      if (pts + delta < 1) {
        av('erro', 'pontos_negativos', `Carreira ${n}: não há pontos suficientes para diminuir ${-delta}.`);
        return;
      }
      pts += delta;
      esq += deslocamento(delta, onde as LadoForma | 'distribuido');
      eventos.push(ev);
    };
    if (evBloco) aplicar(evBloco.delta, evBloco.onde, { tipo: evBloco.tipo, pontos: evBloco.pontos, onde: evBloco.onde, origem: 'bloco', rep: evBloco.rep });
    for (const a of ajustes.get(n) ?? []) {
      if (!a.delta) continue;
      aplicar(a.delta, a.onde, { tipo: a.delta > 0 ? 'aumento' : 'diminuicao', pontos: Math.abs(a.delta), onde: a.onde, origem: 'ajuste' });
    }
    linhas.push({ n, lado: plano && n % 2 === 0 ? 'avesso' : 'direito', antes, depois: pts, esq, ponto, blocoId, eventos });
  };

  for (const b of blocosV2.slice(1)) {
    if (arremate) { av('atencao', 'depois_arremate', 'Há blocos depois do arremate; eles foram ignorados.'); break; }
    const inicio = pts;
    const de = linhas.length + 1;
    if (b.tipo === 'montar') {
      av('atencao', 'montar_repetido', 'Só o primeiro bloco "Montar" vale; os outros foram ignorados.');
      continue;
    }
    if (b.tipo === 'arrematar') {
      arremate = pts;
      blocos.push({ blocoId: b.id, tipo: b.tipo, de: linhas.length, ate: linhas.length, pontosInicio: pts, pontosFim: 0, texto: `arrematar ${pts} pts` });
      continue;
    }
    const k = carreirasDe(b.alturaCm, g.carrPorCm, plano);
    if (b.tipo === 'trecho') {
      const mult = multiploSanfona(b.ponto, plano);
      if (mult && (pts - mult.mais) % mult.de !== 0) {
        const ideal = pts - ((pts - mult.mais) % mult.de + mult.de) % mult.de;
        av('atencao', 'sanfona_multiplo', `A barra ${mult.nome} fica simétrica com múltiplo de ${mult.de}${mult.mais ? ` + ${mult.mais}` : ''} pontos (ex.: ${ideal} ou ${ideal + mult.de}); agora são ${pts}.`);
      }
      for (let i = 0; i < k; i++) linha(b.id, b.ponto);
      blocos.push({ blocoId: b.id, tipo: b.tipo, de, ate: de + k - 1, pontosInicio: inicio, pontosFim: pts,
        texto: `${k} carr (${fmt(k / g.carrPorCm)} cm)` });
      continue;
    }
    // forma
    const alvo = pontosDe(b.larguraFinalCm, g.ptsPorCm);
    const passo = b.onde === 'bordas' ? 2 : 1;
    let delta = alvo - pts;
    if (passo === 2 && delta % 2 !== 0) delta += delta > 0 ? -1 : 1; // par: o mesmo nos dois lados
    let eventos = Math.abs(delta) / passo;
    if (eventos > k) {
      av('atencao', 'forma_curta', `A altura não dá para ${eventos} ${delta > 0 ? 'aumentos' : 'diminuições'}: aumente a altura do bloco. Feitos: ${k}.`);
      eventos = k;
    }
    const pos = posicoesEventos(k, eventos, plano);
    const tipo = delta > 0 ? 'aumento' as const : 'diminuicao' as const;
    const sinal = delta > 0 ? 1 : -1;
    for (let i = 1; i <= k; i++) {
      const j = pos.indexOf(i);
      linha(b.id, b.ponto, j < 0 ? undefined : {
        tipo, pontos: passo, onde: b.onde, origem: 'bloco', rep: { i: j + 1, total: pos.length }, delta: sinal * passo,
      });
    }
    const evTxt = pos.length ? `${textoEvento({ tipo, pontos: passo, onde: b.onde })} ${textoRitmo(pos)}` : 'sem aumentos/diminuições';
    blocos.push({ blocoId: b.id, tipo: b.tipo, de, ate: de + k - 1, pontosInicio: inicio, pontosFim: pts,
      texto: `${k} carr (${fmt(k / g.carrPorCm)} cm): ${evTxt}; termina com ${pts} pts (${fmt(pts / g.ptsPorCm)} cm)` });
  }

  for (const a of ajustesV2) {
    if (a.carreira < 1 || a.carreira > linhas.length) {
      av('atencao', 'ajuste_fora', `O ${a.delta > 0 ? 'aumento' : 'diminuição'} marcado na carreira ${a.carreira} está fora da peça.`);
    }
  }

  // Normaliza a grade: a coluna mais à esquerda passa a ser 0.
  const minEsq = Math.min(0, ...linhas.map((l) => l.esq));
  for (const l of linhas) l.esq -= minEsq;
  const esqMontagem = 0 - minEsq + 0;
  const colunas = Math.max(esqMontagem + montagem, ...linhas.map((l) => l.esq + l.depois));
  const maxPts = Math.max(montagem, ...linhas.map((l) => l.depois));

  const c: PecaCompilada = {
    peca: p, gauge: g, montagem, esqMontagem, linhas, arremate, colunas, blocos, grupos: [], avisos,
    alturaCm: linhas.length / g.carrPorCm, larguraMaxCm: maxPts / g.ptsPorCm,
  };
  avisosZonas(m, c);
  if (plano && linhas.length % 2 === 1 && arremate) av('info', 'carreiras_impar', 'A peça tem número ímpar de carreiras: o arremate cai no avesso.');
  return c;
}


// ---------------------------------------------------------------------------
// Compilação carreira a carreira (v3)
// ---------------------------------------------------------------------------

/** "2, 9" → [2, 9] (inteiros positivos, sem repetição, em ordem). */
export function lerPosicoes(texto: string): number[] {
  const ns = texto.split(/[^0-9]+/).filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ns)].sort((a, b) => a - b);
}

function avisoSanfona(ponto: PontoLivre, pts: number, plano: boolean): string | undefined {
  const mult = multiploSanfona(ponto, plano);
  if (!mult || (pts - mult.mais) % mult.de === 0) return undefined;
  const ideal = pts - ((pts - mult.mais) % mult.de + mult.de) % mult.de;
  return `A barra ${mult.nome} fica simétrica com múltiplo de ${mult.de}${mult.mais ? ` + ${mult.mais}` : ''} pontos (ex.: ${ideal} ou ${ideal + mult.de}); agora são ${pts}.`;
}

/**
 * Aplica as diminuições/aumentos de uma carreira. Posições contadas na ordem de
 * trabalho (do início da carreira). Devolve o resultado na ordem da grade
 * (esquerda → direita pelo lado direito) e quanto a borda esquerda se move.
 */
export function aplicarMudancas(antes: number, lado: 'direito' | 'avesso', diminuir: number[], aumentar: number[]):
  { depois: number; marcas: Record<number, 'dim' | 'aum'>; deslocEsq: number; invalidas: number[] } {
  const invalidas: number[] = [];
  const ops: { p: number; t: 'dim' | 'aum' }[] = [];
  const usados = new Set<number>();
  for (const p of diminuir) {
    if (p < 1 || p >= antes || usados.has(p) || usados.has(p + 1)) { invalidas.push(p); continue; }
    usados.add(p); usados.add(p + 1); ops.push({ p, t: 'dim' });
  }
  for (const p of aumentar) {
    if (p < 1 || p > antes) { invalidas.push(p); continue; }
    ops.push({ p, t: 'aum' });
  }
  // Ordem de trabalho: '.' = ponto normal; aplica do fim para o começo para não mexer nos índices.
  const fila: string[] = Array(antes).fill('.');
  for (const o of [...ops].sort((a, b) => b.p - a.p || (a.t === 'aum' ? -1 : 1))) {
    if (o.t === 'dim') fila.splice(o.p - 1, 2, 'D');
    else fila.splice(o.p, 0, 'A');
  }
  // Lado direito começa pela direita da grade.
  const grade = lado === 'direito' ? [...fila].reverse() : fila;
  const marcas: Record<number, 'dim' | 'aum'> = {};
  grade.forEach((t, i) => { if (t === 'D') marcas[i] = 'dim'; else if (t === 'A') marcas[i] = 'aum'; });
  // A peça encolhe/cresce para o centro: o que acontece na metade esquerda move a borda esquerda.
  let deslocEsq = 0;
  for (const o of ops) {
    const x = lado === 'direito' ? antes - o.p : o.p - 1;
    if (x < antes / 2) deslocEsq += o.t === 'dim' ? 1 : -1;
  }
  return { depois: grade.length, marcas, deslocEsq, invalidas };
}

export function compilarPeca(m: ModeloReceita, p: Peca): PecaCompilada {
  const avisos: Aviso[] = [];
  const av = (nivel: Aviso['nivel'], codigo: string, mensagem: string) => avisos.push({ nivel, codigo, mensagem, secaoId: p.id });
  const g = gaugeDaPeca(m, p);
  const grupos = p.carreiras ?? [];
  const vazio: PecaCompilada = {
    peca: p, gauge: g, montagem: 0, esqMontagem: 0, linhas: [], arremate: 0, colunas: 0, blocos: [], grupos: [], avisos, alturaCm: 0, larguraMaxCm: 0,
  };
  if (!grupos.length) { av('info', 'sem_carreiras', 'Adicione a primeira carreira: quantos pontos ela tem e em que ponto.'); return vazio; }
  if (!g) av('info', 'sem_amostra', 'Preencha a amostra no Setup para ver as medidas em cm.');

  const plano = !p.emRedondo;
  const linhas: LinhaCompilada[] = [];
  const compilados: GrupoCompilado[] = [];
  const montagem = Math.max(1, Math.round(grupos[0].pontos || 1));
  let pts = montagem;
  let esq = 0;
  // Em redondo: frente e costas, cada uma com a sua borda esquerda (como duas peças planas).
  let fr = pontosDaFrente(montagem);
  let escF = 0, escB = 0;

  grupos.forEach((gr, gi) => {
    const de = linhas.length + 1;
    const vezes = Math.max(1, Math.round(gr.vezes || 1));
    const alvo = Math.max(1, Math.round(gr.pontos || 1));
    let ajuste: EventoLinha | undefined;
    if (gi > 0 && alvo !== pts) {
      const d = alvo - pts;
      av('atencao', 'pontos_diferentes', `Carreira ${de}: a anterior termina com ${pts} pts e esta começa com ${alvo}. Contei ${Math.abs(d)} ${d > 0 ? 'aumento(s)' : 'diminuição(ões)'} distribuído(s) no começo dela; se não for isso, ajuste os pontos.`);
      ajuste = { tipo: d > 0 ? 'aumento' : 'diminuicao', pontos: Math.abs(d), onde: 'distribuido', origem: 'ajuste' };
      esq -= Math.trunc(d / 2);
      const dF = pontosDaFrente(alvo) - fr; const dB = (alvo - pontosDaFrente(alvo)) - (pts - fr);
      escF -= Math.trunc(dF / 2); escB -= Math.trunc(dB / 2);
      fr = pontosDaFrente(alvo);
      pts = alvo;
    }
    const sanfona = avisoSanfona(gr.ponto, pts, plano);
    if (sanfona) av('atencao', 'sanfona_multiplo', `Carreiras ${de}–${de + vezes - 1}: ${sanfona}`);
    const dim = gr.diminuir ?? [];
    const aum = gr.aumentar ?? [];
    let avisouPos = false;
    for (let i = 1; i <= vezes; i++) {
      const n = linhas.length + 1;
      const lado = plano && n % 2 === 0 ? 'avesso' as const : 'direito' as const;
      const antes = pts;
      // Nas repetições, cada posição fica no número que a pessoa escreveu; só as bem do fim da
      // carreira (os 3 últimos pontos, ex.: a penúltima) acompanham o fim, para não sair da carreira.
      const ancorar = (xs: number[]) => xs.map((x) => (x > alvo - 4 ? antes - (alvo - x) : x));
      const dimI = ancorar(dim);
      const aumI = ancorar(aum);
      const r = aplicarMudancas(antes, lado, dimI, aumI);
      if (r.invalidas.length && !avisouPos) {
        av('atencao', 'posicao_invalida', `Carreira ${n}: não dá para ${dim.length ? 'diminuir' : 'aumentar'} no(s) ponto(s) ${lista(r.invalidas)} de uma carreira de ${antes} pts.`);
        avisouPos = true;
      }
      if (r.depois < 1) { av('erro', 'pontos_negativos', `Carreira ${n}: não sobram pontos.`); break; }
      const eventos: EventoLinha[] = [];
      if (ajuste && i === 1) eventos.push(ajuste);
      const rep = vezes > 1 ? { i, total: vezes } : undefined;
      const dOk = dimI.filter((x) => !r.invalidas.includes(x));
      const aOk = aumI.filter((x) => !r.invalidas.includes(x));
      if (dOk.length) eventos.push({ tipo: 'diminuicao', pontos: dOk.length, onde: 'pontos', posicoes: dOk, origem: 'bloco', rep });
      if (aOk.length) eventos.push({ tipo: 'aumento', pontos: aOk.length, onde: 'pontos', posicoes: aOk, origem: 'bloco', rep });
      esq += r.deslocEsq;
      pts = r.depois;
      let marcas: Record<number, 'dim' | 'aum'> | undefined = Object.keys(r.marcas).length ? r.marcas : undefined;
      // Os dois pontos de cada diminuição, na carreira de baixo (na agulha), para a grade mostrar.
      let juntos: { a: number; b: number; inclina: 'e' | 'd' }[] | undefined;
      const anterior = linhas[linhas.length - 1];
      if (dOk.length && anterior && anterior.depois === antes) {
        const br0 = antes - fr;
        const idx = (q: number) => {
          if (plano) return lado === 'direito' ? antes - q : q - 1;
          const u = antes - q; // ordem da grade [costas | frente], girada para [frente | costas]
          return u >= br0 ? u - br0 : u + fr;
        };
        juntos = dOk.map((q) => {
          const a = idx(q); const b = idx(q + 1);
          const i = Math.min(a, b);
          const [ini, tam] = plano ? [0, antes] : i < fr ? [0, fr] : [fr, br0];
          const inclina = gr.inclinacao === 'esquerda' ? 'e' as const : gr.inclinacao === 'direita' ? 'd' as const : i - ini < tam / 2 ? 'd' as const : 'e' as const;
          return { a, b, inclina };
        });
      }
      let partes: Parte[] | undefined;
      let frente: number | undefined;
      if (!plano) {
        // Cada mudança é da frente (pontos 1..fr da volta) ou das costas; na grade, cada parte é
        // desenhada da direita para a esquerda, e o que muda na sua metade esquerda move a borda esquerda dela.
        const br = antes - fr;
        let dF = 0; let dB = 0;
        const conta = (p: number, s: number) => {
          if (p <= fr) { dF += s; if (fr - p < fr / 2) escF += s > 0 ? -1 : 1; }
          else { dB += s; if (br - (p - fr) < br / 2) escB += s > 0 ? -1 : 1; }
        };
        dOk.forEach((p) => conta(p, -1));
        aOk.forEach((p) => conta(p, 1));
        const fr2 = Math.max(0, Math.min(pts, fr + dF));
        const br2 = pts - fr2;
        // Na grade (direita → esquerda) a volta fica [costas | frente]; gira para [frente | costas].
        if (marcas) {
          const m2: Record<number, 'dim' | 'aum'> = {};
          for (const [k, v] of Object.entries(marcas)) { const i = Number(k); m2[i >= br2 ? i - br2 : i + fr2] = v; }
          marcas = m2;
        }
        fr = fr2;
        partes = [{ esq: escF, n: fr2 }, { esq: escB, n: br2 }];
        frente = fr2;
      }
      // Lado de cada diminuição: acompanha a borda mais perto (na grade, metade esquerda inclina para a direita).
      let inclina: Record<number, 'e' | 'd'> | undefined;
      if (marcas) {
        for (const [k, v] of Object.entries(marcas)) {
          if (v !== 'dim') continue;
          const i = Number(k);
          let lado: 'e' | 'd';
          if (gr.inclinacao === 'esquerda') lado = 'e';
          else if (gr.inclinacao === 'direita') lado = 'd';
          else {
            const [ini, tam] = partes ? (i < partes[0].n ? [0, partes[0].n] : [partes[0].n, partes[1].n]) : [0, pts];
            lado = i - ini < tam / 2 ? 'd' : 'e';
          }
          (inclina ??= {})[i] = lado;
        }
      }
      linhas.push({ n, lado, antes, depois: pts, esq, ponto: gr.ponto, blocoId: gr.id, eventos, marcas, partes, frente, inclina, juntos });
    }
    compilados.push({ grupoId: gr.id, de, ate: linhas.length, pontosInicio: alvo, pontosFim: pts,
      alturaAcumCm: g ? linhas.length / g.carrPorCm : undefined });
  });

  const minEsq = Math.min(0, ...linhas.map((l) => l.esq));
  for (const l of linhas) l.esq -= minEsq;
  let esqMontagem = 0 - minEsq + 0;
  let colunas = Math.max(esqMontagem + montagem, ...linhas.map((l) => l.esq + l.depois));
  let partesMontagem: Parte[] | undefined;
  let colunasFrente: number | undefined;
  if (!plano && linhas.length) {
    // Frente à esquerda, costas à direita, com uma coluna vazia entre elas.
    const f0 = pontosDaFrente(montagem);
    const lin = [{ partes: [{ esq: 0, n: f0 }, { esq: 0, n: montagem - f0 }] }, ...linhas] as { partes: Parte[] }[];
    const minF = Math.min(...lin.map((l) => l.partes[0].esq));
    const minB = Math.min(...lin.map((l) => l.partes[1].esq));
    for (const l of lin) { l.partes[0].esq -= minF; l.partes[1].esq -= minB; }
    colunasFrente = Math.max(...lin.map((l) => l.partes[0].esq + l.partes[0].n));
    const larguraCostas = Math.max(...lin.map((l) => l.partes[1].esq + l.partes[1].n));
    const VAO = 1;
    for (const l of lin) l.partes[1].esq += colunasFrente + VAO;
    for (const l of linhas) l.esq = l.partes![0].n ? l.partes![0].esq : l.partes![1].esq;
    partesMontagem = lin[0].partes;
    esqMontagem = partesMontagem[0].esq;
    colunas = colunasFrente + VAO + larguraCostas;
  }
  const maxPts = Math.max(montagem, ...linhas.map((l) => l.depois));
  const c: PecaCompilada = {
    peca: p, gauge: g, montagem, esqMontagem, linhas, arremate: p.arrematar ? pts : 0, colunas, blocos: [], grupos: compilados, avisos,
    alturaCm: g ? linhas.length / g.carrPorCm : 0, larguraMaxCm: g ? maxPts / g.ptsPorCm : 0, padroes: m.padroes, partesMontagem, colunasFrente,
  };
  avisosZonas(m, c);
  if (p.abertaNoMeio && !p.emRedondo) avisosMetades(c);
  return c;
}

// ---------------------------------------------------------------------------
// Frente aberta: a peça é desenhada inteira e tricotada em duas metades.
// ---------------------------------------------------------------------------

/** Coluna da grade onde a peça se divide (com montagem ímpar, a metade da esquerda leva 1 a mais). */
export function colunaMeio(c: PecaCompilada): number {
  return c.esqMontagem + Math.ceil(c.montagem / 2);
}

export type LadoMetade = 'esq' | 'dir';

/** A parte de uma carreira que cai numa metade: colunas [de, ate) da grade e pontos antes/depois. */
export function metadeDaLinha(c: PecaCompilada, l: LinhaCompilada, lado: LadoMetade): { de: number; ate: number; antes: number; depois: number } {
  const C = colunaMeio(c);
  const fim = l.esq + l.depois;
  const de = lado === 'esq' ? l.esq : Math.max(C, l.esq);
  const ate = lado === 'esq' ? Math.min(C, fim) : fim;
  let dims = 0;
  let aums = 0;
  for (let col = de; col < ate; col++) {
    const mk = l.marcas?.[col - l.esq];
    if (mk === 'dim') dims++;
    else if (mk === 'aum') aums++;
  }
  const depois = Math.max(0, ate - de);
  return { de, ate, depois, antes: depois + dims - aums };
}

export function montagemDaMetade(c: PecaCompilada, lado: LadoMetade): number {
  const esq = colunaMeio(c) - c.esqMontagem;
  return lado === 'esq' ? esq : c.montagem - esq;
}

export const NOME_METADE: Record<LadoMetade, string> = { esq: 'metade esquerda do desenho', dir: 'metade direita do desenho' };

function avisosMetades(c: PecaCompilada) {
  const av = (nivel: Aviso['nivel'], codigo: string, mensagem: string) => c.avisos.push({ nivel, codigo, mensagem, secaoId: c.peca.id });
  if (c.montagem % 2 === 1) {
    av('atencao', 'meio_impar', `A montagem tem ${c.montagem} pts, um número ímpar: as metades ficam com ${Math.ceil(c.montagem / 2)} e ${Math.floor(c.montagem / 2)} pts. `
      + `Para ficarem iguais, use ${c.montagem - 1} ou ${c.montagem + 1} pts.`);
  }
  const u = c.linhas[c.linhas.length - 1];
  if (u) {
    const e = metadeDaLinha(c, u, 'esq').depois;
    const d = metadeDaLinha(c, u, 'dir').depois;
    if (Math.abs(e - d) > (c.montagem % 2)) {
      av('atencao', 'metades_diferentes', `No fim, as metades terminam com ${e} e ${d} pts: as diminuições ou aumentos não estão iguais dos dois lados.`);
    }
  }
}

// ---------------------------------------------------------------------------
// Padrões desenhados (bolinhas, motivos de cor) repetidos numa área
// ---------------------------------------------------------------------------

/** Ponto do padrão na célula (col, carreira n) de uma área, ou undefined no fundo/espaço. */
export function celulaPadrao(pd: Padrao, zp: NonNullable<ZonaPonto['padrao']>, a: { de: number; cde: number; cate: number; ate?: number }, n: number, col: number, direcao: Peca['direcao']): string | undefined {
  if (pd.colunas < 1 || pd.linhas < 1) return undefined;
  const px = pd.colunas + Math.max(0, zp.espacoPts);
  const py = pd.linhas + Math.max(0, zp.espacoCarr);
  // A linha de cima do desenho fica no alto da área, como a peça é vista vestida.
  const yTopo = (direcao === 'baixo_para_cima' ? a.cate - n : n - a.cde) - (zp.dy ?? 0);
  const faixa = Math.floor(yTopo / py);
  const desloc = zp.alternar && faixa % 2 === 1 ? Math.floor(px / 2) : 0;
  const x = (((col - a.de - desloc - (zp.dx ?? 0)) % px) + px) % px;
  const y = ((yTopo % py) + py) % py;
  if (x >= pd.colunas || y >= pd.linhas) return undefined;
  if (zp.inteiros) {
    // O desenho todo precisa caber na área: nada de meio motivo nas bordas.
    const x0 = col - x, y0 = yTopo - y + (zp.dy ?? 0);
    if (x0 < a.de || (a.ate !== undefined && x0 + pd.colunas - 1 > a.ate)) return undefined;
    if (y0 < 0 || y0 + pd.linhas - 1 > a.cate - a.cde) return undefined;
  }
  return pd.celulas[y * pd.colunas + x] || undefined;
}

/**
 * Deslocamento que deixa o desenho simétrico na área: as repetições inteiras
 * ficam no meio e o que sobra é dividido igualmente entre as bordas (nada de
 * um motivo inteiro de um lado e meio do outro).
 */
export function centralizarPadrao(pd: Padrao, espacoPts: number, espacoCarr: number, largura: number, altura: number): { dx: number; dy: number } {
  const meio = (tam: number, motivo: number, esp: number) => {
    const n = Math.max(1, Math.floor((tam + esp) / (motivo + esp)));
    return Math.floor((tam - (n * (motivo + esp) - esp)) / 2);
  };
  return { dx: meio(largura, pd.colunas, Math.max(0, espacoPts)), dy: meio(altura, pd.linhas, Math.max(0, espacoCarr)) };
}

/**
 * Área ocupada por um desenho colado à mão (pode passar da borda: a parte de
 * fora não aparece). dx/dy alinham o desenho dentro da área recortada.
 */
export function areaDoCarimbo(pd: Padrao, ancora: { col: number; n: number }, colunas: number, carreiras: number, direcao: Peca['direcao']) {
  const c0 = ancora.col, de = Math.max(0, c0), ate = Math.min(colunas - 1, c0 + pd.colunas - 1);
  const topo = ancora.n;
  let cde: number, cate: number, dy: number;
  if (direcao === 'baixo_para_cima') {
    cate = Math.min(carreiras, topo); cde = Math.max(1, topo - pd.linhas + 1); dy = cate - topo;
  } else {
    cde = Math.max(1, topo); cate = Math.min(carreiras, topo + pd.linhas - 1); dy = topo - cde;
  }
  if (de > ate || cde > cate) return undefined;
  return { de, ate, cde, cate, dx: c0 - de, dy };
}

/** Quantas repetições inteiras do padrão cabem numa área (aproximado, por faixa). */
export function repeticoesNaArea(pd: Padrao, zp: NonNullable<ZonaPonto['padrao']>, largura: number, altura: number): number {
  const px = pd.colunas + Math.max(0, zp.espacoPts);
  const py = pd.linhas + Math.max(0, zp.espacoCarr);
  const faixas = Math.floor((altura + Math.max(0, zp.espacoCarr)) / py);
  let total = 0;
  for (let f = 0; f < faixas; f++) {
    const desloc = zp.alternar && f % 2 === 1 ? Math.floor(px / 2) : 0;
    total += Math.max(0, Math.floor((largura - desloc + Math.max(0, zp.espacoPts)) / px));
  }
  return total;
}

/** Nome da área: o ponto, ou "padrão X". */
export function nomeZona(m: ModeloReceita, z: ZonaPonto): string {
  if (z.padrao) return `padrão ${m.padroes?.find((p) => p.id === z.padrao!.id)?.nome ?? '(apagado)'}`;
  return nomeTextura(m, z.ponto);
}

/**
 * Converte uma peça v2 (blocos em cm) em grupos de carreiras: compila os
 * blocos e junta carreiras seguidas iguais.
 */
export function blocosParaCarreiras(m: ModeloReceita, p: Peca): Peca {
  const c = compilarBlocos(m, p);
  const grupos: Peca['carreiras'] = [];
  for (const l of c.linhas) {
    const dim: number[] = [];
    const aum: number[] = [];
    let extra = 0; // mudança distribuída: vira posições espalhadas
    for (const e of l.eventos) {
      const lista = e.tipo === 'diminuicao' ? dim : aum;
      const ult = e.tipo === 'diminuicao' ? l.antes - 1 : l.antes;
      if (e.onde === 'bordas') lista.push(1, ult);
      else if (e.onde === 'esquerda') lista.push(l.lado === 'direito' ? ult : 1);
      else if (e.onde === 'direita') lista.push(l.lado === 'direito' ? 1 : ult);
      else { for (let j = 1; j <= e.pontos; j++) lista.push(Math.max(1, Math.round((j * l.antes) / (e.pontos + 1)) - (e.tipo === 'diminuicao' ? 1 : 0))); extra++; }
    }
    void extra;
    const u = grupos[grupos.length - 1];
    if (u && !dim.length && !aum.length && !u.diminuir && !u.aumentar && u.ponto === l.ponto && u.pontos === l.antes) { u.vezes++; continue; }
    grupos.push({ id: `${l.blocoId}-${l.n}`, pontos: l.antes, ponto: l.ponto, vezes: 1,
      diminuir: dim.length ? [...new Set(dim)].sort((a, b) => a - b) : undefined,
      aumentar: aum.length ? [...new Set(aum)].sort((a, b) => a - b) : undefined });
  }
  // Grupos seguidos com a mesma diminuição/aumento também se juntam se a contagem bater.
  return { ...p, carreiras: grupos, arrematar: (p.blocos ?? []).some((b) => b.tipo === 'arrematar'), blocos: undefined, ajustes: undefined };
}

// ---------------------------------------------------------------------------
// Grade: zonas e células
// ---------------------------------------------------------------------------

/** Zona nas dimensões atuais da grade (reescalada se a amostra mudou). */
export function zonaAtual(z: ZonaPonto, colunas: number, carreiras: number): ZonaPonto['colunas'] & { cde: number; cate: number } {
  const ec = z.ref.colunas > 0 && z.ref.colunas !== colunas ? colunas / z.ref.colunas : 1;
  const er = z.ref.carreiras > 0 && z.ref.carreiras !== carreiras ? carreiras / z.ref.carreiras : 1;
  const de = Math.round(z.colunas.de * ec);
  const ate = Math.max(de, Math.round((z.colunas.ate + 1) * ec) - 1);
  const cde = Math.max(1, Math.round((z.carreiras.de - 1) * er) + 1);
  const cate = Math.max(cde, Math.round(z.carreiras.ate * er));
  return { de, ate, cde, cate };
}

/** Ponto de uma célula (lado direito), ou undefined fora da peça. */
export function celula(c: PecaCompilada, l: LinhaCompilada, col: number): PontoLivre | undefined {
  const i = indiceDaColuna(l, col);
  if (i < 0) return undefined;
  const zs = c.peca.zonas;
  for (let i = zs.length - 1; i >= 0; i--) {
    let z = zonaAtual(zs[i], c.colunas, c.linhas.length);
    let zp = zs[i].padrao;
    if (zp?.ancora) {
      const pd = c.padroes?.find((x) => x.id === zp!.id);
      const a = pd && areaDoCarimbo(pd, zp.ancora, c.colunas, c.linhas.length, c.peca.direcao);
      if (!a) continue;
      z = a; zp = { ...zp, espacoPts: 0, espacoCarr: 0, alternar: false, dx: a.dx, dy: a.dy };
    }
    if (!(l.n >= z.cde && l.n <= z.cate && col >= z.de && col <= z.ate)) continue;
    if (zs[i].apagar) break; // borracha: fica o ponto da carreira
    if (!zp) return zs[i].ponto;
    // Área com padrão: onde o desenho está vazio aparece o que estiver por baixo.
    const pd = c.padroes?.find((x) => x.id === zp.id);
    const v = pd && celulaPadrao(pd, zp, z, l.n, col, c.peca.direcao);
    if (v) return v;
  }
  const barra = barraSanfona(l.ponto);
  if (barra) return i % (barra.meia + barra.trico) < barra.meia ? 'meia' : 'trico';
  switch (l.ponto) {
    case 'liga': return l.n % 2 === 1 ? 'meia' : 'trico';
    default: return l.ponto;
  }
}

function avisosZonas(m: ModeloReceita, c: PecaCompilada) {
  for (const z of c.peca.zonas) {
    if (z.apagar || z.padrao) continue;
    const a = zonaAtual(z, c.colunas, c.linhas.length);
    const f = m.fantasias?.find((x) => x.id === z.ponto);
    const larg = a.ate - a.de + 1;
    if (f?.multiploPontos && f.multiploPontos > 1 && larg % f.multiploPontos !== 0) {
      c.avisos.push({ nivel: 'atencao', codigo: 'zona_multiplo', secaoId: c.peca.id,
        mensagem: `A zona de ${f.nome} tem ${larg} pts; o ponto pede múltiplo de ${f.multiploPontos}.` });
    }
    if (a.cde > c.linhas.length) {
      c.avisos.push({ nivel: 'atencao', codigo: 'zona_fora', secaoId: c.peca.id,
        mensagem: `Uma zona de ${infoPonto(m, z.ponto).nome} começa depois da última carreira.` });
    }
  }
}

/**
 * Instrução de uma carreira na ordem de trabalho. Lado direito: da direita
 * para a esquerda do desenho; avesso: da esquerda para a direita, com meia e
 * tricô trocados (o que é meia no direito se faz em tricô no avesso).
 */
export function instrucaoCarreira(m: ModeloReceita, c: PecaCompilada, l: LinhaCompilada, metade?: LadoMetade): string {
  let depois = l.depois;
  let trechos: number[][];
  if (metade) {
    const faixa = metadeDaLinha(c, l, metade);
    depois = faixa.depois;
    const cols: number[] = [];
    for (let col = faixa.de; col < faixa.ate; col++) cols.push(col);
    trechos = [cols];
  } else trechos = trechosDaLinha(l).map((t) => Array.from({ length: t.n }, (_, i) => t.esq + i));
  if (!trechos.some((t) => t.length)) return 'Nenhum ponto nesta metade.';
  // Lado direito: cada trecho da direita para a esquerda (em redondo: a frente e depois as costas).
  if (l.lado === 'direito') trechos.forEach((t) => t.reverse());
  const trocar = m.tecnica === 'trico' && l.lado === 'avesso';
  const nome = (x: { p: PontoLivre; n: number }) => {
    if (x.p === '__dimd' || x.p === '__dime') { const t = nomeDiminuicao(x.p === '__dime' ? 'e' : 'd', l.lado === 'avesso'); return x.n === 1 ? t : `${x.n}x ${t}`; }
    if (x.p === '__aum') return x.n === 1 ? 'aum' : `${x.n}x aum`;
    const i = infoPonto(m, x.p); return `${x.n} ${i.fantasia ? i.nome : i.abrev}`;
  };
  const sequencia = (cols: number[]) => {
    const partes: { p: PontoLivre; n: number }[] = [];
    for (const col of cols) {
      const ic = indiceDaColuna(l, col);
      const marca = l.marcas?.[ic];
      let p = marca === 'dim' ? `__dim${l.inclina?.[ic] ?? 'd'}` : marca ? `__${marca}` : celula(c, l, col) ?? '';
      if (trocar && p === 'meia') p = 'trico';
      else if (trocar && p === 'trico') p = 'meia';
      const u = partes[partes.length - 1];
      if (u && u.p === p) u.n++;
      else partes.push({ p, n: 1 });
    }
    return partes.length === 1 ? `tudo em ${nomeTextura(m, partes[0].p)}` : comRepeticoes(partes, nome);
  };
  const seq = trechos.length === 2
    ? `frente (${trechos[0].length} pts): ${sequencia(trechos[0])} · costas (${trechos[1].length} pts): ${sequencia(trechos[1])}`
    : sequencia(trechos[0]);
  // Diminuições/aumentos por posição já aparecem na sequência ("dim" = 2 juntos).
  const ev = metade ? [] : l.eventos.filter((e) => e.onde !== 'pontos').map((e) => textoEvento(e));
  return `${seq}${ev.length ? `; ${ev.join('; ')}` : ''}. Termina com ${depois} pts.`;
}

/** "*2 m, 2 tr* 25x, 2 m": agrupa a sequência que se repete desde o início. */
function comRepeticoes<T extends { p: string; n: number }>(partes: T[], nome: (x: T) => string): string {
  const igual = (a: T, b: T) => a.p === b.p && a.n === b.n;
  for (let P = 1; P <= Math.min(6, Math.floor(partes.length / 2)); P++) {
    let reps = 1;
    while ((reps + 1) * P <= partes.length && partes.slice(reps * P, (reps + 1) * P).every((x, i) => igual(x, partes[i]))) reps++;
    if (reps >= 3 || (reps === 2 && P > 1)) {
      const resto = partes.slice(reps * P);
      return [`*${partes.slice(0, P).map(nome).join(', ')}* ${reps}x`, ...resto.map(nome)].join(', ');
    }
  }
  return partes.map(nome).join(', ');
}

// ---------------------------------------------------------------------------
// Contorno 2D (cm) e resumo em texto
// ---------------------------------------------------------------------------

/** Polígono da peça em cm, origem embaixo à esquerda, como a peça fica vestida. */
export function contorno(c: PecaCompilada): { x: number; y: number }[] {
  const g = c.gauge;
  if (!g || !c.linhas.length) return [];
  const H = c.linhas.length / g.carrPorCm;
  const y = (n: number) => (c.peca.direcao === 'baixo_para_cima' ? n / g.carrPorCm : H - n / g.carrPorCm);
  // Em redondo: a frente (o tubo deitado), com a forma que as mudanças dela dão.
  const f = c.partesMontagem ? 1 : fatorDeitada(c);
  const ini = inicioParte(c);
  const x = (col: number) => ((col - ini) / g.ptsPorCm) * f;
  const k = c.parteDesenho ?? 0;
  const esqs = c.partesMontagem
    ? [{ n: 0, esq: c.partesMontagem[k].esq, pts: c.partesMontagem[k].n }, ...c.linhas.map((l) => ({ n: l.n, esq: l.partes![k].esq, pts: l.partes![k].n }))]
    : [{ n: 0, esq: c.esqMontagem, pts: c.montagem }, ...c.linhas.map((l) => ({ n: l.n, esq: l.esq, pts: l.depois }))];
  const esquerda = esqs.map((r) => ({ x: x(r.esq), y: y(r.n) }));
  const direita = esqs.map((r) => ({ x: x(r.esq + r.pts), y: y(r.n) })).reverse();
  return [...esquerda, ...direita];
}

export interface Pt { x: number; y: number }

/** Simplifica uma linha (Douglas-Peucker): tira os degraus de carreira a carreira. */
function simplificar(pts: Pt[], tol: number): Pt[] {
  if (pts.length <= 2) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let iMax = 0;
  let dMax = 0;
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b.y - a.y) * pts[i].x - (b.x - a.x) * pts[i].y + b.x * a.y - b.y * a.x) / L;
    if (d > dMax) { dMax = d; iMax = i; }
  }
  if (dMax <= tol) return [a, b];
  return [...simplificar(pts.slice(0, iMax + 1), tol).slice(0, -1), ...simplificar(pts.slice(iMax), tol)];
}

export interface TrechoLateral { de: number; ate: number; altura: number; dx: number }
export interface MedidasContorno {
  altura: number;
  /** Lados simplificados, de baixo (y = 0) para cima. */
  esquerda: Pt[];
  direita: Pt[];
  /** Trechos de cada lateral: altura e quanto a borda entra (dx > 0, diminuindo) ou sai (dx < 0). */
  trechosEsq: TrechoLateral[];
  trechosDir: TrechoLateral[];
  /** Larguras nas alturas onde a forma muda (inclui a base e o topo). */
  niveis: { y: number; largura: number; xe: number; xd: number }[];
  /** As duas laterais mudam nas mesmas alturas. */
  simetrica: boolean;
}

/** Medidas do desenho: alturas de cada trecho da lateral, larguras em cada mudança. */
export function medidasContorno(c: PecaCompilada): MedidasContorno | undefined {
  const pts = contorno(c);
  if (!pts.length || !c.gauge) return undefined;
  const k = pts.length / 2;
  const porY = (xs: Pt[]) => [...xs].sort((p, q) => p.y - q.y);
  // Tolerância: meio ponto ou 4 mm, o que for maior; some com os degraus de diminuir em carreiras alternadas.
  const tol = Math.max(0.4, 0.75 / c.gauge.ptsPorCm, 1.1 / c.gauge.carrPorCm);
  const esquerda = simplificar(porY(pts.slice(0, k)), tol);
  const direita = simplificar(porY(pts.slice(k)), tol);
  const trechos = (lado: Pt[], sinal: number) => lado.slice(1).map((p, i) => ({
    de: lado[i].y, ate: p.y, altura: p.y - lado[i].y, dx: sinal * (p.x - lado[i].x),
  })).filter((t) => t.altura > 0.05);
  const em = (lado: Pt[], y: number) => {
    for (let i = 1; i < lado.length; i++) {
      const [a, b] = [lado[i - 1], lado[i]];
      if (y <= b.y + 1e-9) return b.y === a.y ? b.x : a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
    }
    return lado[lado.length - 1].x;
  };
  const porChave = new Map<number, number>();
  for (const p of [...esquerda, ...direita]) if (!porChave.has(Math.round(p.y * 10))) porChave.set(Math.round(p.y * 10), p.y);
  const ys = [...porChave.values()].sort((a, b) => a - b);
  const niveis = ys.map((y) => { const xe = em(esquerda, y); const xd = em(direita, y); return { y, xe, xd, largura: xd - xe }; });
  const chave = (l: Pt[]) => l.map((p) => Math.round(p.y * 10)).join(',');
  const altura = Math.max(...pts.map((p) => p.y));
  return {
    altura, esquerda, direita, niveis,
    trechosEsq: trechos(esquerda, 1), trechosDir: trechos(direita, -1),
    simetrica: chave(esquerda) === chave(direita),
  };
}

export function nomeTextura(m: ModeloReceita, p: PontoLivre): string {
  const i = infoPonto(m, p);
  return i.fantasia ? i.nome : i.nome.toLowerCase();
}

/** Passo a passo da peça, usado pelo resumo copiável (em ordem de carreira). */
export function textoPeca(m: ModeloReceita, c: PecaCompilada): string[] {
  if (!c.linhas.length) return [];
  const g = c.gauge;
  const cm = (pts: number) => (g ? ` (${fmt(pts / g.ptsPorCm)} cm)` : '');
  const dir = c.peca.direcao === 'baixo_para_cima' ? 'de baixo para cima' : 'de cima para baixo';
  const itens: { n: number; ordem: number; t: string }[] = [];
  itens.push({ n: 0, ordem: 0, t: m.tecnica === 'croche'
    ? `Carreira 0: correntinha de ${c.montagem} pts${cm(c.montagem)} (+ as correntinhas de subida do ponto).`
    : `Carreira 0: montar ${c.montagem} pts${cm(c.montagem)}.` });
  const aberta = c.peca.abertaNoMeio && !c.peca.emRedondo;
  if (aberta) {
    const e = montagemDaMetade(c, 'esq');
    const d = montagemDaMetade(c, 'dir');
    itens.push({ n: 0, ordem: 0.5, t: `Frente aberta: tricote em duas metades separadas, cada uma com a sua montagem: ${e} pts${cm(e)} na metade esquerda do desenho `
      + `e ${d} pts${cm(d)} na direita (a metade esquerda do desenho é a frente direita de quem veste). As duas seguem as carreiras abaixo; `
      + `cada diminuição ou aumento fica na metade onde cai. Na aba Tricotar dá para acompanhar cada metade.` });
  }
  for (const gc of c.grupos) {
    const gr = c.peca.carreiras.find((x) => x.id === gc.grupoId)!;
    const k = gc.ate - gc.de + 1;
    const faixa = k === 1 ? `Carreira ${gc.de}` : `Carreiras ${gc.de}–${gc.ate} (${k} carr${g ? `, ${fmt(k / g.carrPorCm)} cm` : ''})`;
    // Repetida, a posição da 2ª metade é contada do fim ("3º a partir do fim").
    const pos = (xs: number[]) => {
      if (k === 1) return lista(xs);
      return lista(xs.map((x) => (x <= gc.pontosInicio / 2 ? String(x) : `${gc.pontosInicio - x + 1}º a partir do fim`)));
    };
    const muda = [
      gr.diminuir?.length && `dim ${gr.diminuir.length === 1 ? 'no ponto' : 'nos pontos'} ${pos(gr.diminuir)} (2 juntos)`,
      gr.aumentar?.length && `aum 1 pt depois ${gr.aumentar.length === 1 ? 'do ponto' : 'dos pontos'} ${pos(gr.aumentar)}`,
    ].filter(Boolean).join('; ');
    const cada = k > 1 && muda ? ' em cada carreira' : '';
    const fim = gc.pontosFim !== gc.pontosInicio ? `; termina com ${gc.pontosFim} pts${cm(gc.pontosFim)}` : '';
    itens.push({ n: gc.de, ordem: 1, t: `${faixa}: ${nomeTextura(m, gr.ponto)}, ${gc.pontosInicio} pts${cm(gc.pontosInicio)}${muda ? `; ${muda}${cada}` : ''}${fim}.` });
  }
  const u = c.linhas[c.linhas.length - 1];
  if (c.arremate && aberta && u) {
    itens.push({ n: c.linhas.length + 0.5, ordem: 9, t: `Arrematar os ${metadeDaLinha(c, u, 'esq').depois} pts da metade esquerda e os ${metadeDaLinha(c, u, 'dir').depois} da direita.` });
  } else if (c.arremate) itens.push({ n: c.linhas.length + 0.5, ordem: 9, t: `Arrematar os ${c.arremate} pts.` });
  for (const z of c.peca.zonas) {
    if (z.apagar) continue;
    const a = zonaAtual(z, c.colunas, c.linhas.length);
    if (a.cde > c.linhas.length) continue;
    const pd = z.padrao && m.padroes?.find((x) => x.id === z.padrao!.id);
    const comoPadrao = z.padrao && pd
      ? `padrão ${pd.nome} (${pd.colunas} pts × ${pd.linhas} carr${z.padrao.espacoPts || z.padrao.espacoCarr ? `, ${z.padrao.espacoPts} pts e ${z.padrao.espacoCarr} carr de espaço` : ''}${z.padrao.alternar ? ', alternado' : ''}; siga a grade)`
      : infoPonto(m, z.ponto).nome;
    itens.push({ n: a.cde, ordem: 2, t: `Carreiras ${a.cde}–${Math.min(a.cate, c.linhas.length)}: ${comoPadrao} nas colunas ${a.de + 1}–${a.ate + 1} da grade (contando da esquerda, pelo lado direito).` });
  }
  itens.sort((x, y) => x.n - y.n || x.ordem - y.ordem);
  const medidas = g ? `: ${fmt(c.larguraMaxCm)} cm de largura máxima × ${fmt(c.alturaCm)} cm` : '';
  return [`${c.peca.nome.toUpperCase()} (${dir}${c.peca.emRedondo ? ', em redondo' : ', no plano'})${medidas}.`, ...itens.map((x) => x.t)];
}

/** Peça em redondo é um tubo: deitada, a largura é metade da volta. */
export function fatorDeitada(c: Pick<PecaCompilada, 'peca'>): number {
  return c.peca.emRedondo ? 0.5 : 1;
}

/**
 * Adaptação: refaz as carreiras de uma peça para outra amostra, mantendo as
 * medidas (pontos e carreiras na proporção). Onde o original continuava da
 * carreira anterior, a cópia também continua.
 */
export function reescalarPeca(p: Peca, de: Gauge, para: Gauge): Peca {
  const rp = para.ptsPorCm / de.ptsPorCm;
  const rc = para.carrPorCm / de.carrPorCm;
  const plano = !p.emRedondo;
  const pos = (xs?: number[]) => (xs?.length ? [...new Set(xs.map((x) => Math.max(1, Math.round(x * rp))))].sort((a, b) => a - b) : undefined);
  let fimOrig = 0;
  let fimNovo = 0;
  const carreiras = p.carreiras.map((g, i) => {
    const continua = i > 0 && g.pontos === fimOrig;
    const pontos = continua ? fimNovo : Math.max(1, Math.round(g.pontos * rp));
    let vezes = Math.max(1, Math.round(g.vezes * rc));
    if (plano && g.vezes % 2 === 0 && vezes % 2 === 1) vezes += 1; // mantém o lado em que termina
    const diminuir = pos(g.diminuir);
    const aumentar = pos(g.aumentar);
    const saldo = (aumentar?.length ?? 0) - (diminuir?.length ?? 0);
    fimOrig = g.pontos + ((g.aumentar?.length ?? 0) - (g.diminuir?.length ?? 0)) * g.vezes;
    fimNovo = pontos + saldo * vezes;
    return { ...g, pontos, vezes, diminuir, aumentar };
  });
  return { ...p, carreiras };
}

export function compilarTodas(m: ModeloReceita): PecaCompilada[] {
  return (m.pecas ?? []).map((p) => compilarPeca(m, p));
}
