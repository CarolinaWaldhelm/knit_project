/**
 * Estimativa de fio: a amostra pesada dá os gramas por ponto; o projeto,
 * quantos pontos são tricotados. Com o rótulo do novelo (metros e gramas)
 * isso vira metros e número de novelos.
 */
import { calcularGauge, texDoRotulo } from './calculos.ts';
import { compilarTodas, type PecaCompilada } from './livre.ts';
import type { Amostra, ModeloReceita } from './modelo.ts';
import type { SaidaMolde } from './moldes.ts';

/** Margem de segurança sobre a estimativa (diferença de tensão, costuras, arremates). */
export const MARGEM_FIO = 0.1;

/** Gramas por ponto, pela amostra pesada. */
export function gramasPorPonto(a: Amostra): number | undefined {
  if (!a.peso || !(a.peso.gramas > 0)) return undefined;
  let g;
  try { g = calcularGauge(a); } catch { return undefined; }
  const largura = a.peso.larguraCm && a.peso.larguraCm > 0 ? a.peso.larguraCm : a.larguraCm;
  const altura = a.peso.alturaCm && a.peso.alturaCm > 0 ? a.peso.alturaCm : a.alturaCm;
  const pontos = largura * g.ptsPorCm * altura * g.carrPorCm;
  return pontos > 0 ? a.peso.gramas / pontos : undefined;
}

/** Pontos de uma peça do construtor livre (média de cada carreira + a montagem). */
export function pontosDaPeca(c: PecaCompilada): number {
  return c.linhas.reduce((s, l) => s + (l.antes + l.depois) / 2, c.linhas.length ? c.montagem : 0);
}

/** novelos: quanto da peça em novelos, já com a margem (sem arredondar). */
export interface ParteFio { nome: string; pontos: number; gramas?: number; novelos?: number }

export interface EstimativaFio {
  partes: ParteFio[];
  /** Seções sem comprimento definido, que ficaram de fora da conta. */
  fora: string[];
  pontos: number;
  gramas?: number;
  metros?: number;
  /** Novelos exatos (sem margem) e quantos comprar (com margem, arredondado para cima). */
  novelos?: number;
  comprar?: number;
  gramasNovelo?: number;
  /** O que falta preencher para chegar aos novelos. */
  falta: ('peso_amostra' | 'rotulo')[];
}

export function estimarFio(m: ModeloReceita, saida?: SaidaMolde): EstimativaFio {
  const principal = m.amostras.find((a) => a.id === m.amostraPrincipalId) ?? m.amostras[0];
  const gppPrincipal = principal ? gramasPorPonto(principal) : undefined;
  const gppDe = (amostraId?: string) => {
    const a = amostraId ? m.amostras.find((x) => x.id === amostraId) : undefined;
    return (a && gramasPorPonto(a)) ?? gppPrincipal;
  };
  const partes: ParteFio[] = [];
  const fora: string[] = [];
  if (m.molde.tipo === 'livre') {
    for (const c of compilarTodas(m)) {
      if (!c.linhas.length) continue;
      const pontos = pontosDaPeca(c);
      const gpp = gppDe(c.peca.amostraId);
      partes.push({ nome: c.peca.nome, pontos, gramas: gpp && pontos * gpp });
    }
  } else {
    const secoes = saida?.secoes ?? m.secoes ?? [];
    for (const s of secoes) {
      if (!s.pontos || !s.carreiras) { fora.push(s.nome); continue; }
      // Seção que se divide em outras (ex.: pala do raglan) cresce até a soma delas.
      const filhas = secoes.filter((x) => x.derivaDe === s.id && x.pontos);
      const fim = filhas.length ? filhas.reduce((t, x) => t + x.pontos!, 0) : s.pontos;
      const pontos = ((s.pontos + fim) / 2) * s.carreiras;
      const gpp = gppDe(s.amostraId);
      partes.push({ nome: s.nome, pontos, gramas: gpp && pontos * gpp });
    }
  }
  const pontos = partes.reduce((t, p) => t + p.pontos, 0);
  const falta: EstimativaFio['falta'] = [];
  const temGramas = partes.length > 0 && partes.every((p) => p.gramas !== undefined);
  if (!temGramas) falta.push('peso_amostra');
  const gramas = temGramas ? partes.reduce((t, p) => t + p.gramas!, 0) : undefined;
  // Rótulo do novelo: basta o peso ou a metragem (o outro sai pelo TEX).
  const rm = m.fio.rotulo?.metros ?? 0, rg = m.fio.rotulo?.gramas ?? 0;
  const tex = m.fio.tex ?? (rm > 0 && rg > 0 ? texDoRotulo(rm, rg) : undefined);
  const gramasNovelo = rg > 0 ? rg : rm > 0 && tex ? (rm * tex) / 1000 : undefined;
  if (!gramasNovelo) falta.push('rotulo');
  const metros = gramas !== undefined && tex ? (gramas / tex) * 1000 : undefined;
  const novelos = gramas !== undefined && gramasNovelo ? gramas / gramasNovelo : undefined;
  const comprar = novelos !== undefined ? Math.max(1, Math.ceil(novelos * (1 + MARGEM_FIO) - 1e-9)) : undefined;
  if (gramasNovelo) for (const p of partes) if (p.gramas !== undefined) p.novelos = (p.gramas * (1 + MARGEM_FIO)) / gramasNovelo;
  return { partes, fora, pontos, gramas, metros, novelos, comprar, gramasNovelo, falta };
}
