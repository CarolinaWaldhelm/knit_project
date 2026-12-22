import { useId } from 'react';
import { contorno, fatorDeitada, zonaAtual, type PecaCompilada } from '../../core/livre.ts';
import { fmt } from '../../core/calculos.ts';
import type { ModeloReceita } from '../../core/modelo.ts';

/**
 * Desenho 2D da peça em escala (cm), como fica vestida. Zonas de ponto
 * fantasia aparecem com a cor do ponto, recortadas pelo contorno.
 */
export function Contorno({ modelo: m, c, escala, cotas = true, x = 0, y = 0 }: {
  modelo: ModeloReceita; c: PecaCompilada; escala: number; cotas?: boolean; x?: number; y?: number;
}) {
  const idClip = `clip-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const g = c.gauge;
  const pts = contorno(c);
  if (!g || !pts.length) return null;
  const H = c.alturaCm;
  const sx = (cm: number) => x + cm * escala;
  const sy = (cm: number) => y + (H - cm) * escala; // SVG: y cresce para baixo
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ') + 'Z';
  const sobe = c.peca.direcao === 'baixo_para_cima';
  const f = fatorDeitada(c);
  const larguraMontagem = (c.montagem / g.ptsPorCm) * f;
  const ultima = c.linhas[c.linhas.length - 1];
  const larguraFinal = ultima ? (ultima.depois / g.ptsPorCm) * f : larguraMontagem;
  const larguraTotal = (c.colunas / g.ptsPorCm) * f;
  // Em redondo o desenho é o tubo deitado: mostra a largura deitada e a volta inteira.
  const rot = (w: number) => (f < 1 ? `${fmt(w)} cm · volta de ${fmt(w / f)} cm` : `${fmt(w)} cm`);
  return (
    <g className="contorno">
      <clipPath id={idClip}><path d={d} /></clipPath>
      <path d={d} className="contorno__peca" />
      <g clipPath={`url(#${idClip})`}>
        {c.peca.zonas.map((z) => {
          const fz = m.fantasias?.find((q) => q.id === z.ponto);
          const a = zonaAtual(z, c.colunas, c.linhas.length);
          const y0 = (a.cde - 1) / g.carrPorCm;
          const y1 = Math.min(a.cate, c.linhas.length) / g.carrPorCm;
          const [b, t] = sobe ? [y0, y1] : [H - y1, H - y0];
          return (
            <rect key={z.id} x={sx((a.de / g.ptsPorCm) * f)} y={sy(t)} width={((a.ate - a.de + 1) / g.ptsPorCm) * f * escala} height={(t - b) * escala}
              fill={fz?.cor ?? 'var(--fundo)'} opacity={fz ? 0.75 : 0.9} />
          );
        })}
      </g>
      <path d={d} className="contorno__borda" />
      {cotas && (
        <g className="contorno__cotas">
          <text x={sx(larguraTotal / 2)} y={sy(sobe ? 0 : H) + (sobe ? 14 : -6)} textAnchor="middle">
            {rot(sobe ? larguraMontagem : larguraFinal)}
          </text>
          <text x={sx(larguraTotal / 2)} y={sy(sobe ? H : 0) + (sobe ? -6 : 14)} textAnchor="middle">
            {rot(sobe ? larguraFinal : larguraMontagem)}
          </text>
          <text x={sx(larguraTotal) + 6} y={sy(H / 2)} dominantBaseline="middle">{fmt(H)} cm</text>
        </g>
      )}
    </g>
  );
}

/** Miniatura da peça, para listas. */
export function MiniContorno({ modelo, c, tamanho = 64 }: { modelo: ModeloReceita; c: PecaCompilada; tamanho?: number }) {
  const g = c.gauge;
  if (!g || !c.linhas.length) return <svg width={tamanho} height={tamanho} aria-hidden="true" className="mini-contorno" />;
  const w = (c.colunas / g.ptsPorCm) * fatorDeitada(c);
  const e = (tamanho - 8) / Math.max(w, c.alturaCm);
  return (
    <svg width={tamanho} height={tamanho} aria-hidden="true" className="mini-contorno">
      <Contorno modelo={modelo} c={c} escala={e} cotas={false} x={(tamanho - w * e) / 2} y={(tamanho - c.alturaCm * e) / 2} />
    </svg>
  );
}
