/**
 * Leitor de receitas em texto livre (português). Sem IA: reconhece as frases
 * mais comuns de receitas de tricô e crochê e diz, linha a linha, o que
 * entendeu e o que não entendeu. A receita vira instruções em pontos e
 * carreiras da amostra da receita; `montarPecas` converte para qualquer
 * outra amostra (adaptar para outro fio e agulha).
 */
import type { GrupoCarreiras, Peca, PontoLivre, Tecnica, VistaPeca } from './modelo.ts';

export interface Gauge10 { pontos: number; carreiras: number; cm: number }

export type Instrucao =
  | { tipo: 'montar'; pts: number; ponto?: PontoLivre }
  | { tipo: 'reto'; carr?: number; cm?: number; ateCm?: number; ponto?: PontoLivre }
  | { tipo: 'forma'; mudanca: 'dim' | 'aum'; pts: number; lado: 'cada' | 'inicio' | 'fim'; cada: number; vezes: number; ponto?: PontoLivre }
  | { tipo: 'arremateBorda'; pts: number; carreiras: number }
  | { tipo: 'distribuir'; mudanca: 'dim' | 'aum'; pts: number; ponto?: PontoLivre }
  | { tipo: 'arrematar' };

export interface PecaReceita {
  nome: string;
  vista: VistaPeca;
  redondo: boolean;
  instrucoes: Instrucao[];
  /** Quantas peças iguais (ex.: 2 mangas). */
  copias: number;
}

export interface LinhaLida { texto: string; ok: boolean; resumo?: string }

export interface ReceitaLida {
  tecnica: Tecnica;
  tamanhos: string[];
  /** Quantos valores por tamanho a receita traz, ex. "80 (88-96)" = 3. */
  colunasTamanho: number;
  amostra?: Gauge10;
  agulhaMm?: number;
  fio?: { nome?: string; metros?: number; gramas?: number; novelos?: number };
  /** Pontos fantasia que a receita cita (viram pontos fantasia no projeto). */
  fantasias: string[];
  pecas: PecaReceita[];
  linhas: LinhaLida[];
}

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

const PALAVRAS: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, quinze: 15, vinte: 20,
};

/** Minúsculas, sem acento, números por extenso viram algarismos. */
export function normalizar(t: string): string {
  return t
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\b(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte)\b(?=\s+(?:pts?|pontos?|carr|carreiras?|voltas?|fileiras?|vezes|cm|novelos?|m\b))/g, (p) => String(PALAVRAS[p]))
    .replace(/\buma vez\b/g, '1 vez')
    .replace(/\b(\d+)\s*[x×]\s*(\d+)\b/g, '$1x$2');
}

/**
 * Número com variantes por tamanho: "80 (88-96)", "80/88/96", "80 (88, 96)".
 * Devolve a lista de valores; `pegar` escolhe o do tamanho.
 */
const NUM = String.raw`(\d+(?:[.,]\d+)?(?:\s*\(\s*\d+(?:[.,]\d+)?(?:\s*[-/;,]\s*\d+(?:[.,]\d+)?)*\s*\)|(?:\s*\/\s*\d+(?:[.,]\d+)?)+)?)`;

function valores(s: string): number[] {
  return (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(',', '.')));
}

// ---------------------------------------------------------------------------
// Pontos
// ---------------------------------------------------------------------------

function pontoDe(t: string, tecnica: Tecnica, fantasias: string[]): PontoLivre | undefined {
  if (tecnica === 'croche') {
    if (/\b(pbx|ponto baixissimo|correntinha baixa)\b/.test(t)) return 'pbx';
    if (/\b(mpa|meio ponto alto|ponto medio)\b/.test(t)) return 'mpa';
    if (/\b(pa|ponto alto)\b/.test(t)) return 'pa';
    if (/\b(pb|ponto baixo)\b/.test(t)) return 'pb';
  } else {
    if (/(sanfona|canelad\w*|elastico|rib)\s*(?:de\s*)?1x1|1\s*(?:pt\s*)?(?:em\s*)?meia\s*,?\s*(?:e\s*)?1\s*(?:pt\s*)?(?:em\s*)?trico/.test(t)) return 'sanfona_1x1';
    if (/(sanfona|canelad\w*|elastico|rib)\s*(?:de\s*)?2x2|2\s*(?:pts\s*)?(?:em\s*)?meia\s*,?\s*(?:e\s*)?2\s*(?:pts\s*)?(?:em\s*)?trico/.test(t)) return 'sanfona_2x2';
    if (/\b(ponto )?(liga|tricô liga|tudo em meia|todas as carreiras em meia|ponto musgo ingles)\b/.test(t)) return 'liga';
    if (/\bponto (meia|jersey)\b|\bem meia\b|\bjersey\b/.test(t)) return 'meia';
    if (/\bponto trico\b|\bem trico\b/.test(t)) return 'trico';
  }
  // Ponto que o app não conhece: vira ponto fantasia com o nome da receita.
  const f = t.match(/\bem ponto ([a-z][a-z ]{2,28}?)(?=\s*(?:\d|,|;|\.|$|ate|por|durante|nas?|nos?|e\b))/)
    ?? t.match(/\b(trancas?|tranca|arroz|musgo|xadrez|losangos?|ponto fantasia)\b/);
  if (f) {
    const nome = f[1].trim().replace(/^./, (c) => c.toUpperCase());
    if (!fantasias.includes(nome)) fantasias.push(nome);
    return `fantasia:${nome}`;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Seções (peças)
// ---------------------------------------------------------------------------

const CABECALHO = /^\s*(?:\d+[.)]\s*)?(frente(?: direita| esquerda)?|costas|mangas?|corpo|gola|pala|barra|bolsos?|capuz|peca|painel|acabamento|montagem|confeccao)\b\s*(\(\s*\d+\s*(?:x|pecas?)?\s*\))?\s*[:\-]?\s*(.*)$/;

function vistaDe(nome: string): VistaPeca {
  if (nome.startsWith('frente')) return 'frente';
  if (nome.startsWith('costas')) return 'costas';
  if (nome.startsWith('manga')) return 'manga';
  if (nome.startsWith('corpo')) return 'corpo';
  return 'outra';
}

const NOME_BONITO = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

/** `tamanho`: índice do tamanho (0 = o primeiro valor de cada número). */
export function lerReceita(texto: string, tamanho = 0): ReceitaLida {
  const r: ReceitaLida = { tecnica: 'trico', tamanhos: [], colunasTamanho: 1, fantasias: [], pecas: [], linhas: [] };
  const todo = normalizar(texto);
  if (/\b(croche|correntinhas?|pb|ponto baixo|ponto alto|agulha de croche)\b/.test(todo) && !/\bagulhas? de trico\b/.test(todo)) r.tecnica = 'croche';

  const pegar = (s: string) => {
    const v = valores(s);
    r.colunasTamanho = Math.max(r.colunasTamanho, v.length);
    return v[Math.min(tamanho, v.length - 1)] ?? 0;
  };

  let atual: PecaReceita | undefined;
  const novaPeca = (nome: string, copias = 1): PecaReceita => {
    const p: PecaReceita = { nome: NOME_BONITO(nome), vista: vistaDe(nome), redondo: false, instrucoes: [], copias };
    r.pecas.push(p);
    return p;
  };

  const brutas = texto.split(/\r?\n/);
  for (const bruta of brutas) {
    const linhaOrig = bruta.trim();
    if (!linhaOrig) continue;
    let l = normalizar(linhaOrig);
    const resumos: string[] = [];

    // Informações gerais (em qualquer linha).
    const tam = l.match(/^tamanhos?\s*:?\s*(.+)$/);
    if (tam) {
      r.tamanhos = tam[1].split(/[\s()\-/,;]+/).filter((x) => /^[a-z0-9]{1,4}$/.test(x)).map((x) => x.toUpperCase());
      r.linhas.push({ texto: linhaOrig, ok: true, resumo: `Tamanhos: ${r.tamanhos.join(', ')}` });
      continue;
    }
    const am = l.match(/(\d+)\s*(?:pts?|pontos|p)\b\s*(?:x|e|por|\/)\s*(\d+)\s*(?:carr\w*|c|voltas?|fileiras?)\b[^\d]{0,20}?(\d+(?:[.,]\d+)?)\s*(?:x\s*\d+(?:[.,]\d+)?\s*)?cm/)
      ?? (() => {
        const m2 = l.match(/(\d+(?:[.,]\d+)?)\s*(?:x\s*(?:\d+(?:[.,]\d+)?)\s*)?cm\s*[=:]\s*(\d+)\s*(?:pts?|pontos|p)\b\s*(?:x|e|por|\/)\s*(\d+)\s*(?:carr\w*|c|voltas?|fileiras?)/);
        return m2 ? [m2[0], m2[2], m2[3], m2[1]] as unknown as RegExpMatchArray : null;
      })();
    if (am && /amostra|tensao|=|equival/.test(l)) {
      r.amostra = { pontos: Number(am[1]), carreiras: Number(am[2]), cm: Number(String(am[3]).replace(',', '.')) };
      resumos.push(`Amostra: ${r.amostra.pontos} pts × ${r.amostra.carreiras} carr = ${r.amostra.cm} cm`);
      l = l.replace(am[0], ' ');
    }
    const ag = l.match(/agulhas?\b[^.\n]{0,40}?(\d+(?:[.,]\d+)?)\s*mm/) ?? l.match(/agulhas?\s*(?:n[.ºo°]*\s*)?(\d+(?:[.,]\d+)?)\b/);
    if (ag) {
      r.agulhaMm = Number(ag[1].replace(',', '.'));
      resumos.push(`Agulha: ${r.agulhaMm} mm`);
      l = l.replace(ag[0], ' ');
    }
    const nov = l.match(/(\d+)\s*(?:\(\s*[\d\s\-/,]+\)\s*)?(?:novelos?|meadas?|rolos?)/);
    const mg = l.match(/(\d+(?:[.,]\d+)?)\s*g\b[^\d\n]{0,25}(\d+(?:[.,]\d+)?)\s*m\b/) ?? (() => {
      const x = l.match(/(\d+(?:[.,]\d+)?)\s*m\b[^\d\n]{0,25}(\d+(?:[.,]\d+)?)\s*g\b/);
      return x ? [x[0], x[2], x[1]] as unknown as RegExpMatchArray : null;
    })();
    if (nov || mg || /^(fio|material|linha)\s*:/.test(l)) {
      r.fio = { ...r.fio };
      if (nov) r.fio.novelos = pegar(nov[0].replace(/novelos?|meadas?|rolos?/, ''));
      if (mg) { r.fio.gramas = Number(String(mg[1]).replace(',', '.')); r.fio.metros = Number(String(mg[2]).replace(',', '.')); }
      const nome = linhaOrig.match(/^(?:fio|material|linha)\s*:\s*([^,.;(\d]+)/i);
      if (nome) r.fio.nome = nome[1].trim();
      resumos.push(`Fio: ${[r.fio.nome, r.fio.novelos && `${r.fio.novelos} novelo(s)`, mg && `${r.fio.gramas} g = ${r.fio.metros} m`].filter(Boolean).join(' · ')}`);
      r.linhas.push({ texto: linhaOrig, ok: true, resumo: resumos.join(' · ') });
      continue;
    }

    // Cabeçalho de peça.
    const cab = l.match(CABECALHO);
    if (cab && (cab[3].length === 0 || /[:\-]/.test(l.slice(0, cab[1].length + 6)))) {
      const nome = cab[1];
      if (['acabamento', 'montagem', 'confeccao'].includes(nome)) {
        atual = undefined;
        r.linhas.push({ texto: linhaOrig, ok: true, resumo: 'Acabamento/montagem: fica no texto da receita (não vira peça).' });
        continue;
      }
      const copias = cab[2] ? Number(valores(cab[2])[0]) || 2 : nome === 'mangas' ? 2 : 1;
      atual = novaPeca(nome === 'mangas' ? 'manga' : nome, copias);
      resumos.push(`Peça: ${atual.nome}${copias > 1 ? ` (${copias} iguais)` : ''}`);
      l = cab[3];
      if (!l.trim()) { r.linhas.push({ texto: linhaOrig, ok: true, resumo: resumos.join(' · ') }); continue; }
    }

    // Instruções: frase por frase.
    const frases = l.split(/(?<!\d)[.;](?!\d)|\.\s+/).map((s) => s.trim()).filter(Boolean);
    let entendeu = resumos.length > 0;
    let naoEntendeu = false;
    for (const f of frases) {
      const res = lerFrase(f, r, () => atual ?? (atual = novaPeca('peca')), pegar);
      if (res.length) { resumos.push(...res); entendeu = true; } else if (/\d/.test(f) || /\b(tricot|trabalh|dimin|aument|arremat|mont|tec)\w*/.test(f)) naoEntendeu = true;
    }
    r.linhas.push({
      texto: linhaOrig,
      ok: entendeu && !naoEntendeu,
      resumo: resumos.length ? resumos.join(' · ') + (naoEntendeu ? ' · (parte não entendida)' : '') : naoEntendeu ? undefined : 'Texto (sem instrução)',
    });
  }

  // "Igual à frente": copia as instruções da peça citada.
  for (const p of r.pecas) {
    const ig = p.instrucoes.length === 0 && (p as PecaReceita & { igualA?: string }).igualA;
    if (ig) {
      const o = r.pecas.find((q) => q !== p && q.nome.toLowerCase().startsWith(ig));
      if (o) { p.instrucoes = structuredClone(o.instrucoes); p.redondo = o.redondo; }
    }
  }
  r.pecas = r.pecas.filter((p) => p.instrucoes.length > 0);
  return r;
}

function lerFrase(f: string, r: ReceitaLida, peca: () => PecaReceita, pegar: (s: string) => number): string[] {
  const out: string[] = [];
  const p = () => peca();
  if (/\bem redondo\b|\bagulha circular\b|\bem circular\b/.test(f)) { p().redondo = true; out.push('Em redondo'); }
  const igual = f.match(/\bigual (?:a|ao|as|aos)\s+(frente|costas|manga)/);
  if (igual) { (p() as PecaReceita & { igualA?: string }).igualA = igual[1]; out.push(`Igual a ${igual[1]}`); return out; }
  const outra = f.match(/\b(?:faca|tricote|teca|repita)\s+(?:a\s+)?(?:outra|segunda)\b/);
  if (outra) { p().copias = Math.max(2, p().copias); out.push('Fazer 2 iguais'); return out; }

  const ponto = pontoDe(f, r.tecnica, r.fantasias);
  const nomePonto = (pt?: PontoLivre) => (pt ? ` em ${pt.startsWith('fantasia:') ? pt.slice(9) : pt.replace('_', ' ')}` : '');

  // Montagem.
  const mont = f.match(new RegExp(String.raw`\b(?:mont\w*|lance\w*|coloque|faca|fazer|comece\w*)\b[^.]*?${NUM}\s*(?:pts?\b|pontos|p\b|correntinhas?|corr\b|ch\b)`));
  if (mont && /mont|lance|correntinha|corr\b|ch\b|coloque/.test(f)) {
    const n = Math.round(pegar(mont[1]));
    p().instrucoes.push({ tipo: 'montar', pts: n, ponto });
    out.push(`Montar ${n} pts${nomePonto(ponto)}`);
    f = f.replace(mont[0], ' ');
  }

  // Arremate nas bordas: "arremate 4 pts no inicio das proximas 2 carreiras".
  const arb = f.match(new RegExp(String.raw`\barremat\w*\s*${NUM}\s*(?:pts?|pontos)\s*no (?:inicio|comeco) da?s?\s*(?:proximas?|seguintes?)?\s*${NUM}?\s*(?:carr\w*|fileiras?)`));
  if (arb) {
    const n = Math.round(pegar(arb[1]));
    const k = arb[2] ? Math.round(pegar(arb[2])) : 1;
    p().instrucoes.push({ tipo: 'arremateBorda', pts: n, carreiras: k });
    out.push(`Arrematar ${n} pts no início de ${k} carr`);
    f = f.replace(arb[0], ' ');
  }

  // Diminuição/aumento distribuído numa carreira.
  const dist = f.match(new RegExp(String.raw`\b(dimin|aument)\w*\s*${NUM}\s*(?:pts?|pontos)\b[^.]*?(?:distribuid\w*|uniforme\w*|igualmente|espalhad\w*|ao longo)`));
  if (dist) {
    const n = Math.round(pegar(dist[2]));
    const mud = dist[1] === 'dimin' ? 'dim' : 'aum';
    p().instrucoes.push({ tipo: 'distribuir', mudanca: mud, pts: n, ponto });
    out.push(`${mud === 'dim' ? 'Diminuir' : 'Aumentar'} ${n} pts distribuídos`);
    f = f.replace(dist[0], ' ');
  }

  // Diminuição/aumento nas bordas, repetido.
  const forma = !dist && f.match(/\b(dimin|aument)\w*/);
  if (forma) {
    const mud = forma[1] === 'dimin' ? 'dim' : 'aum';
    const resto = f.slice(forma.index);
    const qtd = resto.match(new RegExp(String.raw`^\w+\s*${NUM}\s*(?:pts?|pontos)`));
    const cada = resto.match(new RegExp(String.raw`a cada\s*${NUM}\s*(?:carr\w*|voltas?|fileiras?)`))
      ?? (/carreiras alternadas|toda carreira par|todas as carreiras pares|carreira sim,? carreira nao/.test(resto) ? ['', '2'] : null)
      ?? (/(?:em )?todas as carreiras|toda carreira\b|em cada carreira/.test(resto) ? ['', '1'] : null);
    const vezes = resto.match(new RegExp(String.raw`${NUM}\s*vez(?:es)?`));
    const ate = resto.match(new RegExp(String.raw`ate (?:ficar|restar|ter|obter|completar)\w*\s*(?:com)?\s*${NUM}\s*(?:pts?|pontos)`));
    const lado: 'cada' | 'inicio' | 'fim' = /cada lado|ambos os lados|cada extremidade|nas (?:duas )?(?:laterais|bordas|pontas)|de cada ponta|nos dois lados/.test(resto) ? 'cada'
      : /no (?:inicio|comeco)/.test(resto) ? 'inicio' : /no final|no fim/.test(resto) ? 'fim' : 'cada';
    const pts = qtd ? Math.round(pegar(qtd[1])) : 1;
    let v = vezes ? Math.round(pegar(vezes[1])) : 0;
    const c = cada ? Math.round(pegar(String(cada[1]))) : 0;
    if (!v && ate) {
      // Calcula as vezes pela contagem final.
      const atualPts = pontosAtuais(p().instrucoes);
      const alvo = Math.round(pegar(ate[1]));
      const porVez = pts * (lado === 'cada' ? 2 : 1);
      if (atualPts && porVez) v = Math.max(1, Math.round(Math.abs(atualPts - alvo) / porVez));
    }
    if (c || v || qtd) {
      p().instrucoes.push({ tipo: 'forma', mudanca: mud, pts, lado, cada: Math.max(1, c || 1), vezes: Math.max(1, v || 1), ponto });
      const quem = lado === 'cada' ? 'de cada lado' : lado === 'inicio' ? 'no início' : 'no final';
      out.push(`${mud === 'dim' ? 'Diminuir' : 'Aumentar'} ${pts} pt ${quem}${c ? ` a cada ${c} carr` : ''}, ${Math.max(1, v || 1)} vez(es)`);
      f = f.replace(resto, ' ');
    }
  }

  // Trabalho reto: "tricote 5 cm em sanfona", "ate medir 40 cm", "12 carreiras".
  const ateCm = f.match(new RegExp(String.raw`\bate (?:a peca )?(?:medir|atingir|alcancar|completar|ter|ficar com)\s*${NUM}\s*cm`));
  const cm = !ateCm && f.match(new RegExp(String.raw`${NUM}\s*cm\b`));
  const carr = !ateCm && !cm && f.match(new RegExp(String.raw`${NUM}\s*(?:carr\w*|voltas?|fileiras?|carreiras?)\b`));
  if (ateCm) {
    const v = pegar(ateCm[1]);
    p().instrucoes.push({ tipo: 'reto', ateCm: v, ponto });
    out.push(`Seguir${nomePonto(ponto)} até ${v} cm do início`);
  } else if (cm && /tricot|trabalh|tec|faca|siga|segu|continu|cm de|cm em|\bem (?:ponto|sanfona|meia|trico|liga|pb|pa)/.test(f)) {
    const v = pegar(cm[1]);
    p().instrucoes.push({ tipo: 'reto', cm: v, ponto });
    out.push(`${v} cm${nomePonto(ponto)}`);
  } else if (carr && !/a cada/.test(f)) {
    const v = Math.round(pegar(carr[1]));
    p().instrucoes.push({ tipo: 'reto', carr: v, ponto });
    out.push(`${v} carr${nomePonto(ponto)}`);
  } else if (ponto && out.length === 0 && /\b(continue|siga|tricote|trabalhe|mude|passe)\b/.test(f)) {
    // "Continue em ponto meia" sem medida: muda o ponto para o próximo trecho.
    p().instrucoes.push({ tipo: 'reto', carr: 0, ponto });
    out.push(`Mudar para${nomePonto(ponto)}`);
  }

  if (/\barremat\w*\b/.test(f) && !arb && !/no (?:inicio|comeco)|centra/.test(f)) {
    p().instrucoes.push({ tipo: 'arrematar' });
    out.push('Arrematar');
  }
  return out;
}

/** Pontos na agulha depois das instruções (na amostra da receita, sem cm). */
function pontosAtuais(is: Instrucao[]): number {
  let n = 0;
  for (const i of is) {
    if (i.tipo === 'montar') n = i.pts;
    else if (i.tipo === 'forma') n += (i.mudanca === 'dim' ? -1 : 1) * i.pts * i.vezes * (i.lado === 'cada' ? 2 : 1);
    else if (i.tipo === 'distribuir') n += (i.mudanca === 'dim' ? -1 : 1) * i.pts;
    else if (i.tipo === 'arremateBorda') n -= i.pts * i.carreiras;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Montagem das peças (em qualquer amostra)
// ---------------------------------------------------------------------------

export interface OpcoesMontagem {
  /** Amostra da receita (pontos e carreiras por cm). Sem ela, usa a de destino. */
  origem?: { ppc: number; cpc: number };
  destino: { ppc: number; cpc: number };
  tecnica: Tecnica;
  /** Ponto fantasia por nome → id do projeto. */
  fantasia: (nome: string) => PontoLivre;
  novoId: () => string;
}

/**
 * Converte as instruções em carreiras do construtor. Com amostras diferentes,
 * larguras viram pontos pela proporção, alturas em cm continuam em cm e as
 * diminuições/aumentos são redistribuídos na mesma altura.
 */
export function montarPecas(rl: ReceitaLida, o: OpcoesMontagem): Peca[] {
  const or = o.origem ?? o.destino;
  const kx = o.destino.ppc / or.ppc;
  const ky = o.destino.cpc / or.cpc;
  const base: PontoLivre = o.tecnica === 'trico' ? 'meia' : 'pb';
  const resolver = (pt?: PontoLivre) => (pt?.startsWith('fantasia:') ? o.fantasia(pt.slice(9)) : pt);
  const pecas: Peca[] = [];

  for (const pr of rl.pecas) {
    const plano = !pr.redondo;
    const grupos: GrupoCarreiras[] = [];
    let pts = 0;
    let carrFeitas = 0;
    let ponto: PontoLivre = base;
    let arrematar = false;
    const add = (vezes: number, extra: Partial<GrupoCarreiras> = {}) => {
      if (vezes <= 0 || pts <= 0) return;
      grupos.push({ id: o.novoId(), pontos: pts, ponto, vezes, ...extra });
      carrFeitas += vezes;
    };
    const ajustaMultiplo = (n: number) => {
      if (ponto === 'sanfona_2x2') return plano ? Math.max(6, Math.round((n - 2) / 4) * 4 + 2) : Math.max(4, Math.round(n / 4) * 4);
      if (ponto === 'sanfona_1x1') return Math.max(2, Math.round(n / 2) * 2);
      return Math.max(1, n);
    };

    for (const i of pr.instrucoes) {
      if ('ponto' in i && i.ponto) ponto = resolver(i.ponto) ?? ponto;
      switch (i.tipo) {
        case 'montar':
          pts = ajustaMultiplo(Math.round(i.pts * kx));
          break;
        case 'reto': {
          let n = 0;
          if (i.carr !== undefined) n = Math.round(i.carr * ky);
          else if (i.cm !== undefined) n = Math.round(i.cm * o.destino.cpc);
          else if (i.ateCm !== undefined) n = Math.round(i.ateCm * o.destino.cpc) - carrFeitas;
          if (plano && n > 1 && i.cm !== undefined) n = 2 * Math.round(n / 2);
          add(Math.max(0, n));
          break;
        }
        case 'forma': {
          // Mesma altura (em carreiras de destino) e mesma variação de largura (em pontos de destino).
          const altura = Math.max(1, Math.round(i.cada * i.vezes * ky));
          const total = Math.max(1, Math.round(i.pts * i.vezes * kx));
          const vezes = Math.max(1, Math.round(total / i.pts));
          const cada = Math.max(1, Math.round(altura / vezes));
          for (let v = 0; v < vezes; v++) {
            add(cada - 1);
            if (pts <= 2) break;
            const pos = i.mudanca === 'dim'
              ? (i.lado === 'cada' ? bordas(pts, i.pts, 'dim') : i.lado === 'inicio' ? inicio(i.pts, 'dim') : fim(pts, i.pts, 'dim'))
              : (i.lado === 'cada' ? bordas(pts, i.pts, 'aum') : i.lado === 'inicio' ? inicio(i.pts, 'aum') : fim(pts, i.pts, 'aum'));
            const antes = pts;
            add(1, i.mudanca === 'dim' ? { diminuir: pos } : { aumentar: pos });
            grupos[grupos.length - 1].pontos = antes;
            pts = antes + (i.mudanca === 'dim' ? -pos.length : pos.length);
          }
          break;
        }
        case 'arremateBorda': {
          const n = Math.max(1, Math.round(i.pts * kx));
          for (let k = 0; k < i.carreiras && pts > n + 1; k++) {
            const antes = pts;
            add(1, { diminuir: inicio(n, 'dim') });
            grupos[grupos.length - 1].pontos = antes;
            pts = antes - n;
          }
          break;
        }
        case 'distribuir': {
          const n = Math.max(1, Math.round(i.pts * kx));
          const passo = pts / (n + 1);
          const pos = Array.from({ length: n }, (_, k) => Math.max(1, Math.min(pts - 1, Math.round(passo * (k + 1)))));
          const antes = pts;
          add(1, i.mudanca === 'dim' ? { diminuir: [...new Set(pos)] } : { aumentar: [...new Set(pos)] });
          grupos[grupos.length - 1].pontos = antes;
          pts = antes + (i.mudanca === 'dim' ? -1 : 1) * new Set(pos).size;
          break;
        }
        case 'arrematar':
          arrematar = true;
          break;
      }
    }
    if (!grupos.length) continue;
    for (let c = 0; c < pr.copias; c++) {
      pecas.push({
        id: o.novoId(), nome: pr.nome + (pr.copias > 1 ? ` ${c + 1}` : ''), vista: pr.vista,
        direcao: 'baixo_para_cima', emRedondo: pr.redondo,
        carreiras: grupos.map((g) => ({ ...g, id: o.novoId() })), arrematar: arrematar || pr.instrucoes.every((x) => x.tipo !== 'arrematar'), zonas: [],
      });
    }
  }
  return pecas;
}

/** Diminuições/aumentos nas duas bordas (contando do início da carreira). */
function bordas(pts: number, n: number, tipo: 'dim' | 'aum'): number[] {
  return [...inicio(n, tipo), ...fim(pts, n, tipo)];
}
function inicio(n: number, tipo: 'dim' | 'aum'): number[] {
  // Diminuir: junta o ponto 2 com o 3 (o 1º fica de ourela); várias: 2, 4, 6...
  return Array.from({ length: n }, (_, k) => (tipo === 'dim' ? 2 + 2 * k : 1 + k));
}
function fim(pts: number, n: number, tipo: 'dim' | 'aum'): number[] {
  return Array.from({ length: n }, (_, k) => (tipo === 'dim' ? pts - 2 - 2 * k : pts - 1 - k)).reverse();
}

// ---------------------------------------------------------------------------
// Equivalências (adaptar para outro fio e agulha)
// ---------------------------------------------------------------------------

export interface Equivalencias {
  /** Pontos e carreiras em 10 cm, da receita e da usuária. */
  receita: { pts10: number; carr10: number };
  sua: { pts10: number; carr10: number };
  /** Multiplicadores de pontos e de carreiras. */
  kx: number;
  ky: number;
  /** Dica de agulha quando ainda não há amostra própria nem a mesma tensão. */
  dicaAgulha?: string;
  /** Novelos estimados do seu fio para a mesma metragem da receita. */
  novelos?: { metrosReceita: number; seus: number };
}

export function equivalencias(
  rec: { amostra?: Gauge10; agulhaMm?: number; fio?: ReceitaLida['fio'] },
  sua: { ppc: number; cpc: number; agulhaMm?: number; metrosNovelo?: number },
): Equivalencias | undefined {
  if (!rec.amostra) return undefined;
  const rx = rec.amostra.pontos / rec.amostra.cm;
  const ry = rec.amostra.carreiras / rec.amostra.cm;
  const kx = sua.ppc / rx;
  const ky = sua.cpc / ry;
  let dicaAgulha: string | undefined;
  const dif = (sua.ppc - rx) * 10;
  if (Math.abs(dif) >= 1) {
    dicaAgulha = dif > 0
      ? `Sua amostra tem ${Math.round(dif)} pts a mais em 10 cm: para chegar na medida da receita sem recalcular, tente uma agulha mais grossa${rec.agulhaMm ? ` (ex.: ${String(rec.agulhaMm + 0.5).replace('.', ',')} mm)` : ''}. Ou mantenha a sua e use os pontos recalculados.`
      : `Sua amostra tem ${Math.round(-dif)} pts a menos em 10 cm: para chegar na medida da receita, tente uma agulha mais fina${rec.agulhaMm ? ` (ex.: ${String(Math.max(1.5, rec.agulhaMm - 0.5)).replace('.', ',')} mm)` : ''}. Ou mantenha a sua e use os pontos recalculados.`;
  }
  let novelos: Equivalencias['novelos'];
  if (rec.fio?.novelos && rec.fio.metros && sua.metrosNovelo) {
    const metrosReceita = rec.fio.novelos * rec.fio.metros;
    // Mesma área: fio com mais pontos por cm gasta mais metros (aprox. pela densidade linear).
    const fator = Math.sqrt(kx * ky);
    novelos = { metrosReceita, seus: Math.ceil((metrosReceita * fator) / sua.metrosNovelo) };
  }
  return {
    receita: { pts10: Math.round(rx * 100) / 10, carr10: Math.round(ry * 100) / 10 },
    sua: { pts10: Math.round(sua.ppc * 100) / 10, carr10: Math.round(sua.cpc * 100) / 10 },
    kx, ky, dicaAgulha, novelos,
  };
}
