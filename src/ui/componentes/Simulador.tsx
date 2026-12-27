import type { ReactElement } from 'react';
import { CAIMENTO } from '../../core/catalogo.ts';
import { diametroFio, fmt, type Caimento, type ClasseCaimento } from '../../core/calculos.ts';
import type { ModeloReceita, Tecnica } from '../../core/modelo.ts';
import type { Derivados } from '../derivados.ts';

const ROTULO: Record<ClasseCaimento, string> = {
  duro: 'Duro / fechado',
  firme: 'Firme',
  equilibrado: 'Equilibrado',
  solto: 'Solto / fluido',
  esburacado: 'Esburacado',
};
const EXPLICA: Record<ClasseCaimento, string> = {
  duro: 'Tecido rígido e pesado. Experimente uma agulha maior.',
  firme: 'Tecido encorpado, bom para bolsas, almofadas e peças estruturadas.',
  equilibrado: 'Boa relação entre fio, agulha e ponto.',
  solto: 'Tecido macio, com caimento. Bom para xales e peças fluidas.',
  esburacado: 'Os pontos tendem a abrir. Experimente uma agulha menor.',
};
const FONTE = { amostra: 'pela sua amostra', estimativa: 'estimado pelo fio e agulha', indisponivel: '' };
const CONF = { alta: 'alta', media: 'média', baixa: 'baixa', nenhuma: '' };
const ESCALA: ClasseCaimento[] = ['duro', 'firme', 'equilibrado', 'solto', 'esburacado'];

/** Medidas reais do tecido para desenhar em escala (mm). */
export interface Tecido {
  /** Espessura do fio. */
  fioMm: number;
  /** Largura e altura de um ponto. */
  pontoMm: number;
  carreiraMm: number;
  /** meia/jersey, tricô (liga), ou ponto de crochê. */
  desenho: 'meia' | 'trico' | 'pbx' | 'pb' | 'mpa' | 'pa';
}

/** Altura ÷ largura típica do ponto, para quando ainda não há amostra. */
const PROPORCAO: Record<Tecido['desenho'], number> = { meia: 0.72, trico: 0.66, pbx: 0.55, pb: 0.85, mpa: 1.25, pa: 1.8 };

/**
 * Junta o que se sabe do projeto: fio pelo TEX (ou categoria), ponto pela amostra
 * (ou pelo fio e a agulha). Sem fio e sem agulha não há o que desenhar.
 */
export function tecidoSimulado(m: ModeloReceita, d: Derivados): Tecido | undefined {
  const codigo = m.ponto.codigo;
  const desenho: Tecido['desenho'] = m.tecnica === 'trico'
    ? (codigo === 'trico' ? 'trico' : 'meia')
    : (['pbx', 'pb', 'mpa', 'pa'].includes(codigo) ? codigo as Tecido['desenho'] : 'pb');
  const agulha = m.ferramenta.diametroMm || undefined;
  const fio = diametroFio(m.fio)?.mm ?? (agulha ? agulha / CAIMENTO.razaoAgulhaIdeal[m.tecnica] : undefined);
  if (!fio) return undefined;
  const g = d.gauge;
  const pontoMm = g ? 10 / g.ptsPorCm
    : agulha ? agulha * (CAIMENTO.razaoPontoIdeal[m.tecnica] / CAIMENTO.razaoAgulhaIdeal[m.tecnica])
    : fio * CAIMENTO.razaoPontoIdeal[m.tecnica];
  const carreiraMm = g ? 10 / g.carrPorCm : pontoMm * PROPORCAO[desenho];
  return { fioMm: fio, pontoMm, carreiraMm, desenho };
}

const LADO = 180; // px do quadro

/** O tecido desenhado em escala: fio e pontos com as medidas reais, então folgas e buracos aparecem como na amostra. */
function Desenho({ t, tecnica }: { t: Tecido; tecnica: Tecnica }) {
  // Janela de pelo menos 3 cm, ou 6 pontos para fios muito grossos.
  const janela = Math.max(30, t.pontoMm * 6, t.carreiraMm * 5);
  const k = LADO / janela; // px por mm
  const w = t.pontoMm * k, h = t.carreiraMm * k, f = Math.max(1.2, t.fioMm * k);
  const cols = Math.ceil(LADO / w) + 2, lins = Math.ceil(LADO / h) + 2;
  const fios: ReactElement[] = [];
  const traco = (key: string, dd: string) => (
    <g key={key}>
      <path d={dd} className="tecido__sombra" strokeWidth={f + Math.max(0.8, f * 0.18)} />
      <path d={dd} className="tecido__fio" strokeWidth={f} />
      <path d={dd} className="tecido__brilho" strokeWidth={f * 0.28} />
    </g>
  );

  if (t.desenho === 'meia') {
    // Cada ponto é um V: duas pernas inclinadas que se encontram embaixo, no meio do ponto.
    // Desenha de cima para baixo: a carreira de baixo fica por cima, como no tecido.
    for (let l = -1; l < lins; l++) for (let c = -1; c < cols; c++) {
      const x = c * w, y = l * h, meio = x + w / 2;
      const ab = Math.min(w * 0.25, f * 0.5); // as pernas não saem do ponto
      fios.push(traco(`${l}e${c}`, `M${x + ab} ${y - h * 0.15} Q${x + w * 0.3} ${y + h * 0.75} ${meio - f * 0.15} ${y + h * 1.05}`));
      fios.push(traco(`${l}d${c}`, `M${x + w - ab} ${y - h * 0.15} Q${x + w * 0.7} ${y + h * 0.75} ${meio + f * 0.15} ${y + h * 1.05}`));
    }
  } else if (t.desenho === 'trico') {
    // Ponto tricô: em cada carreira aparecem as duas laçadas de cada ponto (a de cima e a de baixo),
    // como "bolinhas" deitadas que se encaixam.
    for (let l = -1; l < lins; l++) {
      for (const [k, dy] of [[0, -h / 4], [1, h / 4]] as const) {
        const y = l * h + h / 2 + dy;
        let dd = `M${-w} ${y}`;
        for (let c = -1; c < cols; c++) {
          const x = c * w, sobe = (c + l + k) % 2 === 0;
          dd += ` Q${x + w / 2} ${y + (sobe ? -h * 0.32 : h * 0.32)} ${x + w} ${y}`;
        }
        fios.push(traco(`t${l}-${k}`, dd));
      }
    }
  } else {
    // Crochê: em cada carreira, a correntinha de cima (laçadas deitadas) e a "perna" de cada ponto.
    const voltas = t.desenho === 'pa' ? 2 : t.desenho === 'mpa' ? 1 : 0;
    for (let l = -1; l < lins; l++) {
      const yb = (l + 1) * h, yt = l * h;
      for (let c = -1; c < cols; c++) {
        const x = c * w + (l % 2 ? w * 0.08 : 0), meio = x + w / 2;
        if (t.desenho !== 'pbx') fios.push(traco(`p${l}-${c}`, `M${meio - w * 0.05} ${yb} L${meio + w * 0.05} ${yt + f * 0.6}`));
        for (let v = 0; v < voltas; v++) {
          const yy = yt + (h * (v + 1)) / (voltas + 1);
          fios.push(traco(`v${l}-${c}-${v}`, `M${meio - w * 0.22} ${yy + h * 0.08} L${meio + w * 0.22} ${yy - h * 0.08}`));
        }
        const a = Math.min(h * 0.2, f * 0.45);
        fios.push(traco(`c${l}-${c}`, `M${x + w * 0.1} ${yt + a} Q${x + w * 0.5} ${yt - a} ${x + w * 0.9} ${yt + a} Q${x + w * 0.5} ${yt + a * 3} ${x + w * 0.1} ${yt + a}`));
      }
    }
  }
  const barra = 10 * k; // 1 cm
  return (
    <svg className="simulador__quadro" viewBox={`0 0 ${LADO} ${LADO}`} role="img"
      aria-label={`Tecido em escala: fio de ${fmt(t.fioMm, 1)} mm, ponto de ${fmt(t.pontoMm, 1)} × ${fmt(t.carreiraMm, 1)} mm${tecnica === 'croche' ? ' (crochê)' : ''}`}>
      <defs><clipPath id="sim-clip"><rect width={LADO} height={LADO} rx="12" /></clipPath></defs>
      <rect width={LADO} height={LADO} rx="12" className="simulador__fundo" />
      <g clipPath="url(#sim-clip)" fill="none" strokeLinecap="round" strokeLinejoin="round">{fios}</g>
      <g className="simulador__regua">
        <rect x="8" y={LADO - 22} width={barra + 46} height="16" rx="8" />
        <line x1="14" x2={14 + barra} y1={LADO - 14} y2={LADO - 14} />
        <text x={20 + barra} y={LADO - 10}>1 cm</text>
      </g>
    </svg>
  );
}

export function Simulador({ caimento, tecnica, tecido }: { caimento: Caimento; tecnica: Tecnica; tecido?: Tecido }) {
  const { indice, classe } = caimento;
  return (
    <div className="simulador">
      {tecido ? <Desenho t={tecido} tecnica={tecnica} /> : (
        <svg className="simulador__quadro" viewBox={`0 0 ${LADO} ${LADO}`} role="img" aria-label="Simulação indisponível">
          <rect width={LADO} height={LADO} rx="12" className="simulador__fundo" />
          <text x={LADO / 2} y={LADO / 2 + 12} textAnchor="middle" className="simulador__vazio">?</text>
        </svg>
      )}
      <div className="simulador__texto">
        {classe ? (
          <>
            <p className="simulador__classe">{ROTULO[classe]}</p>
            <ol className="simulador__escala" aria-label="Escala de caimento">
              {ESCALA.map((c) => <li key={c} className={c === classe ? 'is-ativa' : ''} title={ROTULO[c]} />)}
            </ol>
            <p>{EXPLICA[classe]}</p>
            <p className="simulador__meta">
              Índice {fmt(indice!, 2)} · {FONTE[caimento.fonte]} · confiança {CONF[caimento.confianca]}
            </p>
            {tecido && <p className="simulador__meta">Em escala: fio de {fmt(tecido.fioMm, 1)} mm, ponto de {fmt(tecido.pontoMm, 1)} × {fmt(tecido.carreiraMm, 1)} mm.</p>}
          </>
        ) : (
          <p>Informe a agulha e o TEX da linha (ou faça a amostra) para ver a simulação.</p>
        )}
        <p className="simulador__aviso">Estimativa visual. A sua amostra real sempre prevalece.</p>
      </div>
    </div>
  );
}
