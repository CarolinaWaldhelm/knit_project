import { useId, useMemo } from 'react';
import { celula, contorno, fatorDeitada, inicioParte, larguraDesenhoCm, medidasContorno, type MedidasContorno, type PecaCompilada } from '../../core/livre.ts';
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
  // Em redondo o desenho é uma parte da volta (frente ou costas), em tamanho real.
  const k = c.parteDesenho ?? 0;
  const pm = c.partesMontagem;
  const f = pm ? 1 : fatorDeitada(c);
  const ultima = c.linhas[c.linhas.length - 1];
  const larguraMontagem = ((pm ? pm[k].n : c.montagem) / g.ptsPorCm) * f;
  const larguraFinal = ultima ? (((pm ? ultima.partes![k].n : ultima.depois)) / g.ptsPorCm) * f : larguraMontagem;
  const larguraTotal = larguraDesenhoCm(c);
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
      {cotas && <Cotas md={medidasContorno(c)} H={H} sx={sx} sy={sy} larguraTotal={larguraTotal} pts1cm={g.ptsPorCm / f} fixos={[
        { lugares: [{ x: sx(larguraTotal / 2), y: sy(H) - 6, texto: rot(sobe ? larguraFinal : larguraMontagem) }] },
        { lugares: [{ x: sx(larguraTotal / 2), y: sy(0) + 14, texto: rot(sobe ? larguraMontagem : larguraFinal) }] },
      ]} />}
    </g>
  );
}

/** Espaço (px) que as cotas pedem de cada lado do desenho. */
export function margensCotas(md?: MedidasContorno): { esq: number; dir: number } {
  if (!md) return { esq: 0, dir: 60 };
  return { esq: md.trechosEsq.length > 1 ? 50 : 8, dir: md.simetrica || md.trechosDir.length < 2 ? 46 : 92 };
}

/** Um rótulo e os lugares onde ele pode ficar, em ordem de preferência. */
interface Lugar { x: number; y: number; ancora?: 'middle' | 'start' | 'end'; base?: 'auto' | 'hanging' | 'middle'; rot?: number; texto: string; /** Tamanho da letra (px), padrão 11. */ tam?: number }
interface Rotulo {
  lugares: Lugar[]; classe?: string; forte?: string;
  /** Se nenhum lugar servir: estes rótulos no lugar dele (ex.: cm e pts separados). */
  senao?: Rotulo[];
  /** Se nenhum lugar servir: fica no último mesmo assim (no lugar certo, letra pequena). */
  forcar?: boolean;
}

/** Os mesmos lugares em letras cada vez menores: antes diminuir que sair do lugar. */
const TAMANHOS = [11, 9.5, 8, 7];
function emTamanhos(f: (tam: number) => Lugar[], tams = TAMANHOS): Lugar[] {
  return tams.flatMap((tam) => f(tam).map((l) => ({ ...l, tam })));
}

/** Caixa aproximada do texto, já girada, para ver se encosta em outro. */
function caixa(l: Lugar, forte = '') {
  const t = l.tam ?? 11;
  const w = (l.texto.length + forte.length) * t * 0.555 + 2;
  const h = t * 1.1;
  const x0 = l.ancora === 'start' ? 0 : l.ancora === 'end' ? -w : -w / 2;
  const y0 = l.base === 'hanging' ? 0 : l.base === 'middle' ? -h / 2 : -h + 2;
  const r = ((l.rot ?? 0) * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r);
  const xs: number[] = []; const ys: number[] = [];
  for (const [px, py] of [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]]) {
    xs.push(l.x + px * c - py * s); ys.push(l.y + px * s + py * c);
  }
  const dentro = (px: number, py: number) => {
    const u = (px - l.x) * c + (py - l.y) * s; const v = -(px - l.x) * s + (py - l.y) * c;
    return u > x0 + 1 && u < x0 + w - 1 && v > y0 + 1 && v < y0 + h - 1;
  };
  return { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys), dentro };
}

type Segmento = [number, number, number, number];

/** Põe os rótulos na ordem dada; cada um fica no primeiro lugar livre, ou some se não houver. */
function posicionar(rs: Rotulo[], linhas: Segmento[]) {
  const ocupadas: ReturnType<typeof caixa>[] = [];
  const corta = (a: ReturnType<typeof caixa>) => linhas.some(([x1, y1, x2, y2]) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 3));
    for (let k = 0; k <= n; k++) if (a.dentro(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n)) return true;
    return false;
  });
  const bate = (a: ReturnType<typeof caixa>) => corta(a) || ocupadas.some((b) => a.x1 < b.x2 - 1 && a.x2 > b.x1 + 1 && a.y1 < b.y2 - 1 && a.y2 > b.y1 + 1);
  const out: { l: Lugar; r: Rotulo }[] = [];
  const por = (r: Rotulo) => {
    for (const l of r.lugares) {
      const cx = caixa(l, r.forte ? r.forte + ' ' : '');
      if (bate(cx)) continue;
      ocupadas.push(cx); out.push({ l, r });
      return;
    }
    if (r.senao) { r.senao.forEach(por); return; }
    if (r.forcar && r.lugares.length) {
      const l = r.lugares[r.lugares.length - 1];
      ocupadas.push(caixa(l)); out.push({ l, r });
    }
  };
  rs.forEach(por);
  return out;
}

/** Cotas: altura de cada trecho das laterais, altura total, larguras onde a forma muda e quanto cada diagonal entra. */
function Cotas({ md, H, sx, sy, larguraTotal, pts1cm, fixos = [] }: {
  md?: MedidasContorno; H: number; sx: (cm: number) => number; sy: (cm: number) => number; larguraTotal: number;
  /** Pontos por cm do desenho (já considerando peça deitada); sem: não mostra pontos. */
  pts1cm?: number;
  /** Larguras da base e do topo: sempre no lugar, os outros desviam delas. */
  fixos?: Rotulo[];
}) {
  if (!md) return <g className="contorno__cotas">{fixos.map((r, i) => <text key={i} x={r.lugares[0].x} y={r.lugares[0].y} textAnchor="middle">{r.lugares[0].texto}</text>)}</g>;
  const tick = 4;
  // Rótulos por prioridade: os primeiros ficam no melhor lugar; os outros desviam ou somem.
  const linhas: Segmento[] = [];
  for (const pts of [md.esquerda, md.direita]) for (let k = 1; k < pts.length; k++) linhas.push([sx(pts[k - 1].x), sy(pts[k - 1].y), sx(pts[k].x), sy(pts[k].y)]);
  const total: Rotulo[] = []; const alturas: Rotulo[] = []; const larguras: Rotulo[] = []; const recuos: Rotulo[] = []; const diags: Rotulo[] = [];
  const cadeia = (lado: 'esq' | 'dir', pts: { y: number }[], x: number) => {
    const ys = [...new Set(pts.map((p) => p.y))].sort((a, b) => a - b);
    linhas.push([x, sy(ys[0]), x, sy(ys[ys.length - 1])]);
    ys.slice(1).forEach((y, i) => {
      const a = ys[i];
      if (y - a < 0.05) return;
      // Texto em pé, ao longo da cota (como num molde); sem espaço, vai mais para fora.
      const ty = (sy(a) + sy(y)) / 2;
      const d = lado === 'esq' ? -1 : 1;
      const base = lado === 'esq' ? 'auto' : 'hanging';
      const texto = `${fmt(y - a)} cm`;
      alturas.push({ classe: 'contorno__alt', lugares: [
        ...emTamanhos(() => [{ x: x + d * 6, y: ty, rot: -90, base, texto }]),
        ...[20, 34].map((o) => ({ x: x + d * o, y: ty, rot: -90, base, texto, tam: 9 } as Lugar)),
      ] });
    });
    return (
      <g className="contorno__cadeia">
        <line x1={x} x2={x} y1={sy(ys[0])} y2={sy(ys[ys.length - 1])} />
        {ys.map((y) => <line key={y} x1={x - tick} x2={x + tick} y1={sy(y)} y2={sy(y)} />)}
      </g>
    );
  };
  const minX = Math.min(...md.esquerda.map((p) => p.x));
  const maxX = Math.max(...md.direita.map((p) => p.x));
  const cadeiaDir = !md.simetrica && md.trechosDir.length > 1;
  const xTotal = sx(Math.max(maxX, larguraTotal)) + (cadeiaDir ? 58 : 16);
  total.push({ classe: 'contorno__tot', forte: `${fmt(H)} cm`, lugares: [{ x: xTotal + 6, y: sy(H / 2), rot: -90, base: 'hanging', texto: 'altura total' }] });
  // Larguras nos níveis internos, só onde mudam.
  const internos: typeof md.niveis = [];
  let ultima = md.niveis[0]?.largura;
  for (const n of md.niveis.slice(1, -1)) {
    if (Math.abs(n.largura - ultima) > 0.5 && Math.abs(sy(n.y) - sy(H)) > 16 && Math.abs(sy(n.y) - sy(0)) > 16) {
      internos.push(n);
      const tx = (sx(n.xe) + sx(n.xd)) / 2; const texto = `${fmt(n.largura)} cm`;
      larguras.push({ classe: 'contorno__larg', lugares: [
        ...emTamanhos(() => [{ x: tx, y: sy(n.y) - 3, texto }, { x: tx, y: sy(n.y) + 3, base: 'hanging', texto }]),
        { x: tx, y: sy(n.y) - 14, texto, tam: 9 }, { x: tx, y: sy(n.y) + 14, base: 'hanging', texto, tam: 9 },
      ] });
    }
    ultima = n.largura;
  }
  // Cada diagonal: comprimento ao longo da borda e quanto ela entra, numa cota horizontal
  // na altura da ponta mais estreita, da quina até a largura maior. Duas diagonais com a mesma ponta e o
  // mesmo recuo (cintura em losango) dividem uma cota só.
  const cx = sx(larguraTotal / 2);
  const cy = sy(H / 2);
  const feitos = new Set<string>();
  const diagonais = (lado: 'esq' | 'dir') => {
    const pts = lado === 'esq' ? md.esquerda : md.direita;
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
      if (dx < 0.3) return null;
      const [x1, y1, x2, y2] = [sx(a.x), sy(a.y), sx(p.x), sy(p.y)];
      let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      if (ang > 90) ang -= 180;
      if (ang < -90) ang += 180;
      const len = Math.hypot(x2 - x1, y2 - y1);
      let nx = -(y2 - y1) / len; let ny = (x2 - x1) / len;
      if (nx * ((x1 + x2) / 2 - cx) + ny * ((y1 + y2) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      const estreitaEmCima = lado === 'esq' ? p.x > a.x : p.x < a.x;
      const [n, w] = estreitaEmCima ? [p, a] : [a, p];
      const yN = sy(n.y);
      const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2;
      const tc = `${fmt(comp)} cm`;
      // Peça simétrica: as medidas das diagonais só do lado esquerdo (o direito é igual).
      const rotular = !(md.simetrica && lado === 'dir');
      if (rotular) diags.push({ classe: 'contorno__dg', lugares: [
        ...emTamanhos((t) => [t * 0.75 + 3, -(t * 0.75 + 3)].map((o) => ({ x: mx + nx * o, y: my + ny * o, rot: ang, base: 'middle', texto: tc } as Lugar))),
        ...[16, -16].map((o) => ({ x: mx + nx * o, y: my + ny * o, rot: ang, base: 'middle', texto: tc, tam: 8 } as Lugar)),
      ] });
      const chave = `${lado}:${n.x.toFixed(2)}:${n.y.toFixed(2)}:${w.x.toFixed(2)}`;
      const repetida = feitos.has(chave);
      feitos.add(chave);
      if (!repetida) linhas.push([sx(n.x), yN, sx(w.x), yN]);
      if (!repetida && rotular) {
        const cm = `${fmt(dx)} cm`;
        const pt = pts1cm ? ` · ${Math.round(dx * pts1cm)} pts` : '';
        const tx = (sx(n.x) + sx(w.x)) / 2;
        // Encostado na linha, do lado de fora da diagonal; senão do outro lado; por último, só os cm.
        const f = estreitaEmCima ? -1 : 1;
        const bF: Lugar['base'] = estreitaEmCima ? 'auto' : 'hanging'; const bD: Lugar['base'] = estreitaEmCima ? 'hanging' : 'auto';
        // Sempre na linha da cota: inteiro (fora, dentro) e, se não couber, cm de um lado e pts do outro,
        // com a letra diminuindo até caber.
        const op = (t: string) => (tam: number): Lugar[] => [
          { x: tx, y: yN + 3 * f, base: bF, texto: t }, { x: tx, y: yN - 3 * f, base: bD, texto: t },
        ].map((l) => ({ ...l, tam }));
        recuos.push({ classe: 'contorno__dg', lugares: pt ? emTamanhos(op(cm + pt), [11, 9.5, 8]) : [], senao: [
          { classe: 'contorno__dg', forcar: true, lugares: emTamanhos(() => [{ x: tx, y: yN + 3 * f, base: bF, texto: cm }], [...TAMANHOS, 6]) },
          ...(pt ? [{ classe: 'contorno__dg', forcar: true, lugares: emTamanhos(() => [{ x: tx, y: yN - 3 * f, base: bD, texto: pt.replace(' · ', '') }], [...TAMANHOS, 6]) } as Rotulo] : []),
        ] });
      }
      return (
        <g key={`${lado}${i}`} className="contorno__recuo">
          {!repetida && <line x1={sx(n.x)} x2={sx(w.x)} y1={yN} y2={yN} />}
          <line x1={sx(w.x)} x2={sx(w.x)} y1={sy(w.y)} y2={yN} className="contorno__chamada" />
          {!repetida && <line x1={sx(n.x)} x2={sx(n.x)} y1={yN - 3} y2={yN + 3} />}
          {!repetida && <line x1={sx(w.x)} x2={sx(w.x)} y1={yN - 3} y2={yN + 3} />}
        </g>
      );
    });
  };
  const linhasEsq = md.trechosEsq.length > 1 && cadeia('esq', md.esquerda, sx(minX) - 14);
  const linhasDir = cadeiaDir && cadeia('dir', md.direita, sx(maxX) + 14);
  const dEsq = diagonais('esq'); const dDir = diagonais('dir');
  const postos = posicionar([...fixos, ...total, ...alturas, ...recuos, ...larguras, ...diags], linhas);
  return (
    <g className="contorno__cotas">
      {linhasEsq}
      {linhasDir}
      <g className="contorno__cadeia contorno__total">
        <line x1={xTotal} x2={xTotal} y1={sy(0)} y2={sy(H)} />
        <line x1={xTotal - tick} x2={xTotal + tick} y1={sy(0)} y2={sy(0)} />
        <line x1={xTotal - tick} x2={xTotal + tick} y1={sy(H)} y2={sy(H)} />
      </g>
      {internos.map((n) => (
        <g key={n.y} className="contorno__nivel">
          <line x1={sx(n.xe)} x2={sx(n.xd)} y1={sy(n.y)} y2={sy(n.y)} />
        </g>
      ))}
      {dEsq}
      {dDir}
      {postos.map(({ l, r }, i) => (
        <text key={i} className={r.classe} x={l.x} y={l.y} textAnchor={l.ancora ?? 'middle'} dominantBaseline={l.base ?? 'auto'}
          transform={l.rot ? `rotate(${l.rot} ${l.x} ${l.y})` : undefined} style={l.tam && l.tam !== 11 ? { fontSize: l.tam } : undefined}>
          {r.forte && <tspan className="contorno__forte">{r.forte} </tspan>}{l.texto}
        </text>
      ))}
    </g>
  );
}

/** Miniatura da peça, para listas. */
export function MiniContorno({ modelo, c, tamanho = 64 }: { modelo: ModeloReceita; c: PecaCompilada; tamanho?: number }) {
  const g = c.gauge;
  if (!g || !c.linhas.length) return <svg width={tamanho} height={tamanho} aria-hidden="true" className="mini-contorno" />;
  const w = larguraDesenhoCm(c);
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
  const ini = inicioParte(c);
  const k = c.parteDesenho ?? 0;
  cv.width = c.partesMontagem ? (k === 1 ? c.colunas - ini : c.colunasFrente ?? c.colunas) : c.colunas; cv.height = L;
  const ctx = cv.getContext('2d');
  if (!ctx) return undefined;
  const cores = new Map<string, string>();
  for (const f of m.fantasias ?? []) cores.set(f.id, f.cor);
  const sobe = c.peca.direcao === 'baixo_para_cima';
  let algo = false;
  c.linhas.forEach((l, i) => {
    const yy = sobe ? L - 1 - i : i;
    // Em redondo, o desenho é uma parte (frente ou costas) de cada carreira.
    const t = l.partes ? l.partes[k] : { esq: l.esq, n: l.depois };
    for (let col = t.esq; col < t.esq + t.n; col++) {
      const p = celula(c, l, col);
      if (!p || p === 'meia' || p === 'pb' || p === 'mpa' || p === 'pa' || p === 'pbx') continue;
      ctx.fillStyle = cores.get(p) ?? (p === 'trico' ? 'rgba(90, 50, 65, 0.2)' : 'rgba(90, 50, 65, 0.1)');
      ctx.fillRect(col - ini, yy, 1, 1);
      algo = true;
    }
  });
  return algo ? cv.toDataURL() : undefined;
}
