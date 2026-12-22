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
  Amostra, Aviso, BlocoPeca, Fantasia, Id, LadoForma, ModeloReceita, Peca, PontoLivre, Tecnica, ZonaPonto,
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
  ],
  croche: [
    { id: 'pb', nome: 'Ponto baixo', abrev: 'pb', simbolo: '×', zona: true },
    { id: 'mpa', nome: 'Ponto médio', abrev: 'mpa', simbolo: 'T', zona: true },
    { id: 'pa', nome: 'Ponto alto', abrev: 'pa', simbolo: '‡', zona: true },
    { id: 'pbx', nome: 'Ponto baixíssimo', abrev: 'pbx', simbolo: '•', zona: true },
  ],
};

export function pontoBase(tecnica: Tecnica): PontoLivre {
  return tecnica === 'trico' ? 'meia' : 'pb';
}

export function infoPonto(m: Pick<ModeloReceita, 'tecnica' | 'fantasias'>, id: PontoLivre):
  { nome: string; abrev: string; simbolo: string; cor?: string; fantasia?: Fantasia } {
  const f = m.fantasias?.find((x) => x.id === id);
  if (f) return { nome: f.nome, abrev: f.nome, simbolo: f.simbolo, cor: f.cor, fantasia: f };
  const c = [...PONTOS_LIVRE.trico, ...PONTOS_LIVRE.croche].find((x) => x.id === id);
  return c ?? { nome: id, abrev: id, simbolo: '?' };
}

// ---------------------------------------------------------------------------
// Compilação
// ---------------------------------------------------------------------------

export interface EventoLinha {
  tipo: 'aumento' | 'diminuicao';
  /** Pontos ganhos/perdidos nesta carreira (sempre positivo). */
  pontos: number;
  onde: LadoForma | 'distribuido';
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
  blocoId: Id;
  eventos: EventoLinha[];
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
  avisos: Aviso[];
  alturaCm: number;
  larguraMaxCm: number;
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

/** "dim 1 pt em cada borda" */
export function textoEvento(e: Pick<EventoLinha, 'tipo' | 'pontos' | 'onde'>): string {
  const v = e.tipo === 'aumento' ? 'aum' : 'dim';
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

export function compilarPeca(m: ModeloReceita, p: Peca): PecaCompilada {
  const avisos: Aviso[] = [];
  const av = (nivel: Aviso['nivel'], codigo: string, mensagem: string) => avisos.push({ nivel, codigo, mensagem, secaoId: p.id });
  const vazio: PecaCompilada = {
    peca: p, montagem: 0, esqMontagem: 0, linhas: [], arremate: 0, colunas: 0, blocos: [], avisos, alturaCm: 0, larguraMaxCm: 0,
  };
  const g = gaugeDaPeca(m, p);
  if (!g) { av('erro', 'amostra_incompleta', 'Preencha a amostra no Setup para calcular a peça.'); return { ...vazio }; }
  const primeiro = p.blocos[0];
  if (!primeiro || primeiro.tipo !== 'montar') {
    av('erro', 'sem_montagem', 'A peça começa com a montagem: adicione um bloco "Montar".');
    return { ...vazio, gauge: g };
  }

  const plano = !p.emRedondo;
  const ajustes = new Map<number, typeof p.ajustes>();
  for (const a of p.ajustes) ajustes.set(a.carreira, [...(ajustes.get(a.carreira) ?? []), a]);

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
    const aplicar = (delta: number, onde: LadoForma | 'distribuido', ev: EventoLinha) => {
      if (pts + delta < 1) {
        av('erro', 'pontos_negativos', `Carreira ${n}: não há pontos suficientes para diminuir ${-delta}.`);
        return;
      }
      pts += delta;
      esq += deslocamento(delta, onde);
      eventos.push(ev);
    };
    if (evBloco) aplicar(evBloco.delta, evBloco.onde, { tipo: evBloco.tipo, pontos: evBloco.pontos, onde: evBloco.onde, origem: 'bloco', rep: evBloco.rep });
    for (const a of ajustes.get(n) ?? []) {
      if (!a.delta) continue;
      aplicar(a.delta, a.onde, { tipo: a.delta > 0 ? 'aumento' : 'diminuicao', pontos: Math.abs(a.delta), onde: a.onde, origem: 'ajuste' });
    }
    linhas.push({ n, lado: plano && n % 2 === 0 ? 'avesso' : 'direito', antes, depois: pts, esq, ponto, blocoId, eventos });
  };

  for (const b of p.blocos.slice(1)) {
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
      const mult = b.ponto === 'sanfona_1x1' ? { de: 2, mais: plano ? 1 : 0 } : b.ponto === 'sanfona_2x2' ? { de: 4, mais: plano ? 2 : 0 } : undefined;
      if (mult && (pts - mult.mais) % mult.de !== 0) {
        const ideal = pts - ((pts - mult.mais) % mult.de + mult.de) % mult.de;
        av('atencao', 'sanfona_multiplo', `A barra ${b.ponto === 'sanfona_1x1' ? '1x1' : '2x2'} fica simétrica com múltiplo de ${mult.de}${mult.mais ? ` + ${mult.mais}` : ''} pontos (ex.: ${ideal} ou ${ideal + mult.de}); agora são ${pts}.`);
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

  for (const a of p.ajustes) {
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
    peca: p, gauge: g, montagem, esqMontagem, linhas, arremate, colunas, blocos, avisos,
    alturaCm: linhas.length / g.carrPorCm, larguraMaxCm: maxPts / g.ptsPorCm,
  };
  avisosZonas(m, c);
  if (plano && linhas.length % 2 === 1 && arremate) av('info', 'carreiras_impar', 'A peça tem número ímpar de carreiras: o arremate cai no avesso.');
  return c;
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
  if (col < l.esq || col >= l.esq + l.depois) return undefined;
  const zs = c.peca.zonas;
  for (let i = zs.length - 1; i >= 0; i--) {
    const z = zonaAtual(zs[i], c.colunas, c.linhas.length);
    if (l.n >= z.cde && l.n <= z.cate && col >= z.de && col <= z.ate) return zs[i].ponto;
  }
  const i = col - l.esq;
  switch (l.ponto) {
    case 'sanfona_1x1': return i % 2 === 0 ? 'meia' : 'trico';
    case 'sanfona_2x2': return i % 4 < 2 ? 'meia' : 'trico';
    case 'liga': return l.n % 2 === 1 ? 'meia' : 'trico';
    default: return l.ponto;
  }
}

function avisosZonas(m: ModeloReceita, c: PecaCompilada) {
  for (const z of c.peca.zonas) {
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
export function instrucaoCarreira(m: ModeloReceita, c: PecaCompilada, l: LinhaCompilada): string {
  const cols: number[] = [];
  for (let col = l.esq; col < l.esq + l.depois; col++) cols.push(col);
  if (l.lado === 'direito') cols.reverse();
  const trocar = m.tecnica === 'trico' && l.lado === 'avesso';
  const partes: { p: PontoLivre; n: number }[] = [];
  for (const col of cols) {
    let p = celula(c, l, col) ?? '';
    if (trocar && p === 'meia') p = 'trico';
    else if (trocar && p === 'trico') p = 'meia';
    const u = partes[partes.length - 1];
    if (u && u.p === p) u.n++;
    else partes.push({ p, n: 1 });
  }
  const nome = (x: { p: PontoLivre; n: number }) => { const i = infoPonto(m, x.p); return `${x.n} ${i.fantasia ? i.nome : i.abrev}`; };
  const seq = partes.length === 1 ? `tudo em ${infoPonto(m, partes[0].p).nome.toLowerCase()}` : comRepeticoes(partes, nome);
  const ev = l.eventos.map((e) => textoEvento(e) + (e.rep ? ` (${e.rep.i}ª de ${e.rep.total})` : ''));
  return `${seq}${ev.length ? `; ${ev.join('; ')}` : ''}. Termina com ${l.depois} pts.`;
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
  const x = (col: number) => col / g.ptsPorCm;
  const esqs = [{ n: 0, esq: c.esqMontagem, pts: c.montagem }, ...c.linhas.map((l) => ({ n: l.n, esq: l.esq, pts: l.depois }))];
  const esquerda = esqs.map((r) => ({ x: x(r.esq), y: y(r.n) }));
  const direita = esqs.map((r) => ({ x: x(r.esq + r.pts), y: y(r.n) })).reverse();
  return [...esquerda, ...direita];
}

export function nomeTextura(m: ModeloReceita, p: PontoLivre): string {
  const i = infoPonto(m, p);
  return i.fantasia ? i.nome : i.nome.toLowerCase();
}

/** Passo a passo da peça, usado pelo resumo copiável (em ordem de carreira). */
export function textoPeca(m: ModeloReceita, c: PecaCompilada): string[] {
  const g = c.gauge;
  if (!g || !c.linhas.length && !c.montagem) return [];
  const dir = c.peca.direcao === 'baixo_para_cima' ? 'de baixo para cima' : 'de cima para baixo';
  const itens: { n: number; ordem: number; t: string }[] = [];
  for (const b of c.blocos) {
    const bloco = c.peca.blocos.find((x) => x.id === b.blocoId)!;
    if (b.tipo === 'montar') {
      itens.push({ n: 0, ordem: 0, t: m.tecnica === 'croche'
        ? `Carreira 0: correntinha de ${b.pontosFim} pts (+ as correntinhas de subida do ponto) = ${fmt(b.pontosFim / g.ptsPorCm)} cm.`
        : `Carreira 0: montar ${b.pontosFim} pts (${fmt(b.pontosFim / g.ptsPorCm)} cm).` });
    } else if (b.tipo === 'arrematar') {
      itens.push({ n: b.de + 0.5, ordem: 9, t: `Arrematar os ${b.pontosInicio} pts.` });
    } else {
      const ponto = 'ponto' in bloco ? nomeTextura(m, bloco.ponto) : '';
      itens.push({ n: b.de, ordem: 1, t: `Carreiras ${b.de}–${b.ate}, ${ponto}: ${b.texto}.` });
    }
  }
  for (const a of c.peca.ajustes) {
    const l = c.linhas[a.carreira - 1];
    if (!l || !a.delta) continue;
    itens.push({ n: a.carreira, ordem: 3, t: `Carreira ${a.carreira}: ${textoEvento({ tipo: a.delta > 0 ? 'aumento' : 'diminuicao', pontos: Math.abs(a.delta), onde: a.onde })} (fica com ${l.depois} pts).` });
  }
  for (const z of c.peca.zonas) {
    const a = zonaAtual(z, c.colunas, c.linhas.length);
    if (a.cde > c.linhas.length) continue;
    itens.push({ n: a.cde, ordem: 2, t: `Carreiras ${a.cde}–${Math.min(a.cate, c.linhas.length)}: ${infoPonto(m, z.ponto).nome} nas colunas ${a.de + 1}–${a.ate + 1} da grade (contando da esquerda, pelo lado direito).` });
  }
  itens.sort((x, y) => x.n - y.n || x.ordem - y.ordem);
  return [
    `${c.peca.nome.toUpperCase()} (${dir}${c.peca.emRedondo ? ', em redondo' : ', no plano'}): ${fmt(c.larguraMaxCm)} cm de largura máxima × ${fmt(c.alturaCm)} cm.`,
    ...itens.map((x) => x.t),
  ];
}

export function compilarTodas(m: ModeloReceita): PecaCompilada[] {
  return (m.pecas ?? []).map((p) => compilarPeca(m, p));
}
