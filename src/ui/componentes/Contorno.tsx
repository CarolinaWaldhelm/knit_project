import { useId } from 'react';
import { contorno, fatorDeitada, medidasContorno, zonaAtual, type MedidasContorno, type PecaCompilada } from '../../core/livre.ts';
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
          const pd = z.padrao && m.padroes?.find((q) => q.id === z.padrao!.id);
          const fz = m.fantasias?.find((q) => q.id === (pd ? pd.celulas.find(Boolean) : z.ponto));
          const a = zonaAtual(z, c.colunas, c.linhas.length);
          const y0 = (a.cde - 1) / g.carrPorCm;
          const y1 = Math.min(a.cate, c.linhas.length) / g.carrPorCm;
          const [b, t] = sobe ? [y0, y1] : [H - y1, H - y0];
          return (
            <rect key={z.id} x={sx((a.de / g.ptsPorCm) * f)} y={sy(t)} width={((a.ate - a.de + 1) / g.ptsPorCm) * f * escala} height={(t - b) * escala}
              fill={fz?.cor ?? 'var(--fundo)'} opacity={pd ? 0.3 : fz ? 0.75 : 0.9} />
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
        </g>
      )}
      {cotas && <Cotas md={medidasContorno(c)} H={H} sx={sx} sy={sy} larguraTotal={larguraTotal} />}
    </g>
  );
}

/** Espaço (px) que as cotas pedem de cada lado do desenho. */
export function margensCotas(md?: MedidasContorno): { esq: number; dir: number } {
  if (!md) return { esq: 0, dir: 60 };
  return { esq: md.trechosEsq.length > 1 ? 34 : 8, dir: md.simetrica || md.trechosDir.length < 2 ? 46 : 76 };
}

/** Cotas: altura de cada trecho das laterais, altura total, larguras onde a forma muda e quanto cada diagonal entra. */
function Cotas({ md, H, sx, sy, larguraTotal }: {
  md?: MedidasContorno; H: number; sx: (cm: number) => number; sy: (cm: number) => number; larguraTotal: number;
}) {
  if (!md) return null;
  const tick = 4;
  const cadeia = (lado: 'esq' | 'dir', pts: { y: number }[], x: number) => {
    const ys = [...new Set(pts.map((p) => p.y))].sort((a, b) => a - b);
    return (
      <g className="contorno__cadeia">
        <line x1={x} x2={x} y1={sy(ys[0])} y2={sy(ys[ys.length - 1])} />
        {ys.map((y) => <line key={y} x1={x - tick} x2={x + tick} y1={sy(y)} y2={sy(y)} />)}
        {ys.slice(1).map((y, i) => {
          const a = ys[i];
          if (y - a < 0.05) return null;
          // Texto em pé, ao longo da cota (como num molde).
          const tx = lado === 'esq' ? x - 6 : x + 6;
          const ty = (sy(a) + sy(y)) / 2;
          return (
            <text key={y} x={tx} y={ty} textAnchor="middle" transform={`rotate(-90 ${tx} ${ty})`} dominantBaseline={lado === 'esq' ? 'auto' : 'hanging'}>
              {fmt(y - a)} cm
            </text>
          );
        })}
      </g>
    );
  };
  const minX = Math.min(...md.esquerda.map((p) => p.x));
  const maxX = Math.max(...md.direita.map((p) => p.x));
  const cadeiaDir = !md.simetrica && md.trechosDir.length > 1;
  const xTotal = sx(Math.max(maxX, larguraTotal)) + (cadeiaDir ? 44 : 16);
  // Larguras nos níveis internos, só onde mudam.
  const internos: typeof md.niveis = [];
  let ultima = md.niveis[0]?.largura;
  for (const n of md.niveis.slice(1, -1)) {
    if (Math.abs(n.largura - ultima) > 0.5) internos.push(n);
    ultima = n.largura;
  }
  const segs = (pts: typeof md.esquerda) => pts.slice(1).map((p, i) => ({ a: pts[i], p, dx: Math.abs(p.x - pts[i].x) }))
    .filter((q) => q.dx >= 0.3 && q.p.y - q.a.y >= 0.05);
  // Diagonais iguais dos dois lados, na mesma altura: um rótulo só, no meio.
  const pares = segs(md.esquerda).filter((e) => segs(md.direita).some((d) =>
    Math.abs(d.dx - e.dx) < 0.15 && Math.abs(d.a.y - e.a.y) < 0.6 && Math.abs(d.p.y - e.p.y) < 0.6));
  const emPar = (q: { a: { y: number }; dx: number }) => pares.some((e) => Math.abs(e.a.y - q.a.y) < 0.6 && Math.abs(e.dx - q.dx) < 0.15);
  const diagonais = (lado: 'esq' | 'dir') => {
    const pts = lado === 'esq' ? md.esquerda : md.direita;
    return pts.slice(1).map((p, i) => {
      const a = pts[i];
      const dx = Math.abs(p.x - a.x);
      if (dx < 0.3 || p.y - a.y < 0.05 || emPar({ a, dx })) return null;
      const my = (a.y + p.y) / 2;
      // Do lado de dentro da peça, onde há espaço.
      return (
        <text key={`${lado}${i}`} className="contorno__diag" x={lado === 'esq' ? sx(Math.max(a.x, p.x)) + 4 : sx(Math.min(a.x, p.x)) - 4}
          y={sy(my)} textAnchor={lado === 'esq' ? 'start' : 'end'} dominantBaseline="middle">
          ↔ {fmt(dx)} cm
        </text>
      );
    });
  };
  return (
    <g className="contorno__cotas">
      {md.trechosEsq.length > 1 && cadeia('esq', md.esquerda, sx(minX) - 14)}
      {cadeiaDir && cadeia('dir', md.direita, sx(maxX) + 14)}
      <g className="contorno__cadeia contorno__total">
        <line x1={xTotal} x2={xTotal} y1={sy(0)} y2={sy(H)} />
        <line x1={xTotal - tick} x2={xTotal + tick} y1={sy(0)} y2={sy(0)} />
        <line x1={xTotal - tick} x2={xTotal + tick} y1={sy(H)} y2={sy(H)} />
        <text x={xTotal + 6} y={sy(H / 2)} textAnchor="middle" dominantBaseline="hanging" transform={`rotate(-90 ${xTotal + 6} ${sy(H / 2)})`}>
          <tspan className="contorno__forte">{fmt(H)} cm</tspan> altura total
        </text>
      </g>
      {internos.map((n) => (
        <g key={n.y} className="contorno__nivel">
          <line x1={sx(n.xe)} x2={sx(n.xd)} y1={sy(n.y)} y2={sy(n.y)} />
          <text x={(sx(n.xe) + sx(n.xd)) / 2} y={sy(n.y) - 4} textAnchor="middle">{fmt(n.largura)} cm</text>
        </g>
      ))}
      {pares.map((e, i) => (
        <text key={`par${i}`} className="contorno__diag" x={sx(larguraTotal / 2)} y={sy((e.a.y + e.p.y) / 2)} textAnchor="middle" dominantBaseline="middle">
          ↔ {fmt(e.dx)} cm de cada lado
        </text>
      ))}
      {diagonais('esq')}
      {diagonais('dir')}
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
