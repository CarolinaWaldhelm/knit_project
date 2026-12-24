/**
 * Operações sobre um padrão desenhado: excluir/inserir colunas e linhas,
 * copiar/recortar/colar um pedaço, espelhar. Tudo puro (devolve um novo).
 */
import type { Padrao } from './modelo.ts';

export const MAX_PADRAO = 80;

/** Pedaço retangular do desenho (área de transferência). */
export interface Bloco { colunas: number; linhas: number; celulas: string[] }
/** Retângulo em colunas/linhas do desenho (inclusivo). */
export interface Sel { c0: number; c1: number; r0: number; r1: number }

const cel = (b: Bloco, x: number, y: number) => b.celulas[y * b.colunas + x] ?? '';

function montar(colunas: number, linhas: number, f: (x: number, y: number) => string): Bloco {
  const celulas: string[] = [];
  for (let y = 0; y < linhas; y++) for (let x = 0; x < colunas; x++) celulas.push(f(x, y));
  return { colunas, linhas, celulas };
}

export function normalizar(s: Sel, b: Bloco): Sel {
  const lim = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
  return {
    c0: lim(Math.min(s.c0, s.c1), b.colunas), c1: lim(Math.max(s.c0, s.c1), b.colunas),
    r0: lim(Math.min(s.r0, s.r1), b.linhas), r1: lim(Math.max(s.r0, s.r1), b.linhas),
  };
}

export function excluirColunas<T extends Bloco>(b: T, de: number, ate: number): T {
  const n = ate - de + 1;
  if (n <= 0 || b.colunas - n < 1) return b;
  return { ...b, ...montar(b.colunas - n, b.linhas, (x, y) => cel(b, x < de ? x : x + n, y)) };
}

export function excluirLinhas<T extends Bloco>(b: T, de: number, ate: number): T {
  const n = ate - de + 1;
  if (n <= 0 || b.linhas - n < 1) return b;
  return { ...b, ...montar(b.colunas, b.linhas - n, (x, y) => cel(b, x, y < de ? y : y + n)) };
}

/** Insere n colunas vazias antes da coluna `em` (em = colunas: no fim). */
export function inserirColunas<T extends Bloco>(b: T, em: number, n = 1): T {
  n = Math.min(n, MAX_PADRAO - b.colunas);
  if (n <= 0) return b;
  return { ...b, ...montar(b.colunas + n, b.linhas, (x, y) => (x < em ? cel(b, x, y) : x < em + n ? '' : cel(b, x - n, y))) };
}

export function inserirLinhas<T extends Bloco>(b: T, em: number, n = 1): T {
  n = Math.min(n, MAX_PADRAO - b.linhas);
  if (n <= 0) return b;
  return { ...b, ...montar(b.colunas, b.linhas + n, (x, y) => (y < em ? cel(b, x, y) : y < em + n ? '' : cel(b, x, y - n))) };
}

export function copiar(b: Bloco, s: Sel): Bloco {
  const q = normalizar(s, b);
  return montar(q.c1 - q.c0 + 1, q.r1 - q.r0 + 1, (x, y) => cel(b, q.c0 + x, q.r0 + y));
}

export function apagar<T extends Bloco>(b: T, s: Sel): T {
  const q = normalizar(s, b);
  return { ...b, celulas: b.celulas.map((v, i) => {
    const x = i % b.colunas; const y = Math.floor(i / b.colunas);
    return x >= q.c0 && x <= q.c1 && y >= q.r0 && y <= q.r1 ? '' : v;
  }) };
}

export const espelharH = (b: Bloco): Bloco => montar(b.colunas, b.linhas, (x, y) => cel(b, b.colunas - 1 - x, y));
export const espelharV = (b: Bloco): Bloco => montar(b.colunas, b.linhas, (x, y) => cel(b, x, b.linhas - 1 - y));

/**
 * Cola o bloco com o canto de cima à esquerda em (x, y). O desenho cresce se
 * o bloco passar da borda (até o máximo). Com `transparente`, o fundo do bloco
 * não apaga o que já estava lá.
 */
export function colar<T extends Bloco>(b: T, bloco: Bloco, x: number, y: number, transparente = true): T {
  const colunas = Math.min(MAX_PADRAO, Math.max(b.colunas, x + bloco.colunas));
  const linhas = Math.min(MAX_PADRAO, Math.max(b.linhas, y + bloco.linhas));
  return { ...b, ...montar(colunas, linhas, (cx, cy) => {
    const v = cx < b.colunas && cy < b.linhas ? cel(b, cx, cy) : '';
    const bx = cx - x; const by = cy - y;
    if (bx < 0 || by < 0 || bx >= bloco.colunas || by >= bloco.linhas) return v;
    const w = cel(bloco, bx, by);
    return w || !transparente ? w : v;
  }) };
}

/** Espelha só a parte selecionada, no lugar. */
export function espelharSel<T extends Bloco>(b: T, s: Sel, eixo: 'h' | 'v'): T {
  const q = normalizar(s, b);
  const pedaco = copiar(b, q);
  return colar(apagar(b, q), eixo === 'h' ? espelharH(pedaco) : espelharV(pedaco), q.c0, q.r0, false);
}

/** Muda o tamanho mantendo o desenho no lugar escolhido (corta ou acrescenta nas bordas). */
export function redimensionar<T extends Bloco>(b: T, colunas: number, linhas: number, ancora: { x: 'esq' | 'centro' | 'dir'; y: 'cima' | 'centro' | 'baixo' }): T {
  colunas = Math.max(1, Math.min(MAX_PADRAO, colunas));
  linhas = Math.max(1, Math.min(MAX_PADRAO, linhas));
  const dx = ancora.x === 'esq' ? 0 : ancora.x === 'dir' ? colunas - b.colunas : Math.floor((colunas - b.colunas) / 2);
  const dy = ancora.y === 'cima' ? 0 : ancora.y === 'baixo' ? linhas - b.linhas : Math.floor((linhas - b.linhas) / 2);
  return { ...b, ...montar(colunas, linhas, (x, y) => {
    const ox = x - dx; const oy = y - dy;
    return ox >= 0 && oy >= 0 && ox < b.colunas && oy < b.linhas ? cel(b, ox, oy) : '';
  }) };
}

/** Linhas e colunas vazias nas bordas, para "Cortar o fundo que sobra". */
export function aparar<T extends Bloco>(b: T): T {
  let c0 = b.colunas, c1 = -1, r0 = b.linhas, r1 = -1;
  b.celulas.forEach((v, i) => {
    if (!v) return;
    const x = i % b.colunas; const y = Math.floor(i / b.colunas);
    c0 = Math.min(c0, x); c1 = Math.max(c1, x); r0 = Math.min(r0, y); r1 = Math.max(r1, y);
  });
  if (c1 < 0) return b;
  return { ...b, ...copiar(b, { c0, c1, r0, r1 }) };
}

export type { Padrao };

/**
 * Move o desenho selecionado dx colunas e dy linhas, sem sair do desenho
 * (o deslocamento é limitado às bordas). O fundo do pedaço não apaga o que
 * estiver no lugar novo. Devolve o desenho e a seleção já movida.
 */
export function moverSel<T extends Bloco>(b: T, s: Sel, dx: number, dy: number): { bloco: T; sel: Sel } {
  const q = normalizar(s, b);
  dx = Math.max(-q.c0, Math.min(b.colunas - 1 - q.c1, dx));
  dy = Math.max(-q.r0, Math.min(b.linhas - 1 - q.r1, dy));
  const sel = { c0: q.c0 + dx, c1: q.c1 + dx, r0: q.r0 + dy, r1: q.r1 + dy };
  if (!dx && !dy) return { bloco: b, sel };
  return { bloco: colar(apagar(b, q), copiar(b, q), sel.c0, sel.r0), sel };
}
