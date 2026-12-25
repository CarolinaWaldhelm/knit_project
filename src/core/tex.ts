/**
 * Calculadora de TEX (gramas por 1000 m) para fios sem rótulo.
 * Pesando um pedaço medido o resultado é exato; enrolando o fio (voltas em
 * 2,5 cm, o "WPI") é uma estimativa pela espessura.
 */
import { CAIMENTO, CATEGORIAS } from './catalogo.ts';
import type { CategoriaFio } from './modelo.ts';

export type Categoria = Exclude<CategoriaFio, 'nao_sei'>;

export interface ResultadoTex {
  tex: number;
  /** Metros em 100 g. */
  metros100g: number;
  /** Diâmetro aproximado do fio (mm). */
  diametroMm: number;
  categoria: Categoria;
  agulhaTrico: [number, number];
  agulhaCroche: [number, number];
  /** Pesar dá o valor real; enrolar, só uma estimativa. */
  exato: boolean;
}

/** TEX pelo peso de um comprimento conhecido (ou pelo rótulo). */
export function texPorPeso(metros: number, gramas: number): number | undefined {
  return metros > 0 && gramas > 0 ? (gramas / metros) * 1000 : undefined;
}

/** TEX estimado por quantas voltas do fio cabem em 2,5 cm, lado a lado, sem apertar. */
export function texPorVoltas(voltas: number, emCm = 2.54): number | undefined {
  if (!(voltas > 0) || !(emCm > 0)) return undefined;
  const d = (emCm * 10) / voltas;
  return (d / CAIMENTO.kDiametroTex) ** 2;
}

/** Categoria de espessura mais próxima pelo diâmetro (comparando em escala logarítmica). */
export function categoriaPorDiametro(d: number): Categoria {
  let melhor: Categoria = 'medio';
  let dist = Infinity;
  for (const [k, v] of Object.entries(CATEGORIAS) as [Categoria, (typeof CATEGORIAS)[Categoria]][]) {
    const x = Math.abs(Math.log(d / v.diametroMm));
    if (x < dist) { dist = x; melhor = k; }
  }
  return melhor;
}

export function resultadoTex(tex: number, exato: boolean): ResultadoTex {
  const diametroMm = CAIMENTO.kDiametroTex * Math.sqrt(tex);
  const categoria = categoriaPorDiametro(diametroMm);
  const c = CATEGORIAS[categoria];
  return { tex, metros100g: 100_000 / tex, diametroMm, categoria, agulhaTrico: c.agulhaTrico, agulhaCroche: c.agulhaCroche, exato };
}

/**
 * Fio guardado puxa umidade, e parte do peso medido é água. Tira essa parte:
 * com 12%, o TEX sem umidade é 88% do medido.
 */
export function texSemUmidade(tex: number, umidadePct = 12): number {
  const p = Math.max(0, Math.min(90, umidadePct));
  return tex * (1 - p / 100);
}
