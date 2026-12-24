import { useId, useMemo } from 'react';
import { celula, contorno, fatorDeitada, medidasContorno, type MedidasContorno, type PecaCompilada } from '../../core/livre.ts';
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
  const textura = useMemo(() => desenharPontos(m, c), [m, c]);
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
  const rot = (w: number) => (f < 1 ? `${fmt(w)} cm · volta de ${fmt(w / f)} cm` : `${fmt(w)} cm`) + ` · ${Math.round((w / f) * g.ptsPorCm)} pts`;
  return (
    <g className="contorno">
      <clipPath id={idClip}><path d={d} /></clipPath>
      <path d={d} className="contorno__peca" />
      {textura && (
        <image href={textura} x={sx(0)} y={sy(H)} width={larguraTotal * escala} height={H * escala}
          preserveAspectRatio="none" clipPath={`url(#${idClip})`} className="contorno__textura" />
      )}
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
      {cotas && <Cotas md={medidasContorno(c)} H={H} sx={sx} sy={sy} larguraTotal={larguraTotal} pts1cm={g.ptsPorCm / f} />}
    </g>
  );
}

/** Espaço (px) que as cotas pedem de cada lado do desenho. */
export function margensCotas(md?: MedidasContorno): { esq: number; dir: number } {
  if (!md) return { esq: 0, dir: 60 };
  return { esq: md.trechosEsq.length > 1 ? 34 : 8, dir: md.simetrica || md.trechosDir.length < 2 ? 46 : 76 };
}

/** Cotas: altura de cada trecho das laterais, altura total, larguras onde a forma muda e quanto cada diagonal entra. */
function Cotas({ md, H, sx, sy, larguraTotal, pts1cm }: {
  md?: MedidasContorno; H: number; sx: (cm: number) => number; sy: (cm: number) => number; larguraTotal: number;
  /** Pontos por cm do desenho (já considerando peça deitada); sem: não mostra pontos. */
  pts1cm?: number;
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
          if (y - a < 0.05 || Math.abs(sy(a) - sy(y)) < 26) return null;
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
  let ultimoY = sy(md.niveis[0]?.y ?? 0);
  for (const n of md.niveis.slice(1, -1)) {
    // Só onde a largura muda, e sem encostar no rótulo anterior nem no do topo.
    if (Math.abs(n.largura - ultima) > 0.5 && Math.abs(sy(n.y) - ultimoY) > 16 && Math.abs(sy(n.y) - sy(H)) > 16) {
      internos.push(n);
      ultimoY = sy(n.y);
    }
    ultima = n.largura;
  }
  // Cada diagonal: comprimento ao longo da borda (por fora) e quanto ela entra, numa cota horizontal
  // na altura da ponta mais estreita, da quina até a largura maior.
  const cx = sx(larguraTotal / 2);
  const cy = sy(H / 2);
  const diagonais = (lado: 'esq' | 'dir') => {
    const pts = lado === 'esq' ? md.esquerda : md.direita;
    // Trechos inclinados seguidos, no mesmo sentido (ex.: arremate da cava + diminuições), viram uma diagonal só.
    const corridas: { a: typeof pts[0]; p: typeof pts[0]; comp: number }[] = [];
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1]; const b = pts[k];
      const dxk = b.x - a.x;
      if (Math.abs(dxk) < 0.05 || b.y - a.y < 0) continue;
      const ult = corridas[corridas.length - 1];
      if (ult && ult.p === a && Math.sign(ult.p.x - ult.a.x) === Math.sign(dxk)) { ult.p = b; ult.comp += Math.hypot(dxk, b.y - a.y); }
      else corridas.push({ a, p: b, comp: Math.hypot(dxk, b.y - a.y) });
    }
    return corridas.map(({ a, p, comp }, i) => {
      const dx = Math.abs(p.x - a.x);
      const dy = p.y - a.y;
      if (dx < 0.3) return null;
      const [x1, y1, x2, y2] = [sx(a.x), sy(a.y), sx(p.x), sy(p.y)];
      let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      if (ang > 90) ang -= 180;
      if (ang < -90) ang += 180;
      const len = Math.hypot(x2 - x1, y2 - y1);
      // Normal apontando para fora da peça (para longe do centro).
      let nx = -(y2 - y1) / len; let ny = (x2 - x1) / len;
      if (nx * ((x1 + x2) / 2 - cx) + ny * ((y1 + y2) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      // Ponta estreita: a que está mais para dentro.
      const estreitaEmCima = lado === 'esq' ? p.x > a.x : p.x < a.x;
      const [n, w] = estreitaEmCima ? [p, a] : [a, p];
      const yN = sy(n.y);
      const cm = `${fmt(dx)} cm`;
      const pt = pts1cm ? `${Math.round(dx * pts1cm)} pts` : '';
      // Cabe numa linha? Senão, os pontos vão do outro lado da linha da cota e o comprimento da diagonal vai para dentro.
      const cabe = !pt || (cm.length + pt.length + 3) * 6 < Math.abs(sx(w.x) - sx(n.x));
      const off = cabe ? 11 : -11;
      const mx = (x1 + x2) / 2 + nx * off; const my = (y1 + y2) / 2 + ny * off;
      return (
        <g key={`${lado}${i}`} className="contorno__diag">
          {Math.abs(y2 - y1) >= 18 && (
            <text x={mx} y={my} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ang} ${mx} ${my})`}>
              {fmt(comp)} cm
            </text>
          )}
          <g className="contorno__recuo">
            <line x1={sx(n.x)} x2={sx(w.x)} y1={yN} y2={yN} />
            <line x1={sx(w.x)} x2={sx(w.x)} y1={sy(w.y)} y2={yN} className="contorno__chamada" />
            <line x1={sx(n.x)} x2={sx(n.x)} y1={yN - 3} y2={yN + 3} />
            <line x1={sx(w.x)} x2={sx(w.x)} y1={yN - 3} y2={yN + 3} />
            {(() => {
              const tx = (sx(n.x) + sx(w.x)) / 2;
              const fora = estreitaEmCima ? -4 : 4; const base = estreitaEmCima ? 'auto' : 'hanging';
              if (cabe || !pt) return <text x={tx} y={yN + fora} textAnchor="middle" dominantBaseline={base}>{pt ? `${cm} · ${pt}` : cm}</text>;
              return (
                <>
                  <text x={tx} y={yN + fora} textAnchor="middle" dominantBaseline={base}>{cm}</text>
                  <text x={tx} y={yN - fora} textAnchor="middle" dominantBaseline={estreitaEmCima ? 'hanging' : 'auto'}>{pt}</text>
                </>
              );
            })()}
          </g>
        </g>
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

/**
 * Um pixel por ponto: barra e tricô (mais escuro), cores e pontos fantasia
 * dos padrões. Vira a imagem que preenche o desenho da peça.
 */
function desenharPontos(m: ModeloReceita, c: PecaCompilada): string | undefined {
  const L = c.linhas.length;
  if (typeof document === 'undefined' || !L || !c.colunas || L * c.colunas > 400_000) return undefined;
  const cv = document.createElement('canvas');
  cv.width = c.colunas; cv.height = L;
  const ctx = cv.getContext('2d');
  if (!ctx) return undefined;
  const cores = new Map<string, string>();
  for (const f of m.fantasias ?? []) cores.set(f.id, f.cor);
  const sobe = c.peca.direcao === 'baixo_para_cima';
  let algo = false;
  c.linhas.forEach((l, i) => {
    const yy = sobe ? L - 1 - i : i;
    for (let col = l.esq; col < l.esq + l.depois; col++) {
      const p = celula(c, l, col);
      if (!p || p === 'meia' || p === 'pb' || p === 'mpa' || p === 'pa' || p === 'pbx') continue;
      ctx.fillStyle = cores.get(p) ?? (p === 'trico' ? 'rgba(90, 50, 65, 0.2)' : 'rgba(90, 50, 65, 0.1)');
      ctx.fillRect(col, yy, 1, 1);
      algo = true;
    }
  });
  return algo ? cv.toDataURL() : undefined;
}
