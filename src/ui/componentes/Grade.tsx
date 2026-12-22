import { useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { celula, colunaMeio, infoPonto, type LinhaCompilada, type PecaCompilada } from '../../core/livre.ts';
import type { ModeloReceita } from '../../core/modelo.ts';

/** Seleção em coordenadas da grade: colunas 0.., carreiras 1.. */
export interface Selecao { c0: number; c1: number; r0: number; r1: number }

const MARGEM_ESQ = 34;
const MARGEM_DIR = 18;
const MARGEM_BAIXO = 18;

function cores() {
  const s = getComputedStyle(document.documentElement);
  const v = (n: string) => s.getPropertyValue(n).trim();
  return { cartao: v('--cartao'), borda: v('--borda'), texto: v('--texto'), suave: v('--suave'), primaria: v('--primaria'),
    fundo: v('--fundo'), erro: v('--erro'), info: v('--info') };
}

/**
 * Grade da peça pelo lado direito, desenhada em canvas (uma peça de 100 × 300
 * tem 30 mil células). A carreira 1 fica embaixo quando a peça sobe e em cima
 * quando desce, para o desenho ficar como a peça vestida.
 */
export function Grade(props: {
  modelo: ModeloReceita;
  c: PecaCompilada;
  tamanho: number;
  selecao?: Selecao;
  onSelecao?: (s: Selecao | undefined) => void;
  /** Carreira em destaque (acompanhamento). */
  destaque?: number;
  /** Arrastar seleciona (true) ou rola a página (false, para telas de toque). */
  selecionar?: boolean;
}) {
  const { modelo: m, c, tamanho: T, selecao, destaque } = props;
  const base = useRef<HTMLCanvasElement>(null);
  const camada = useRef<HTMLCanvasElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const N = c.linhas.length;
  const sobe = c.peca.direcao === 'baixo_para_cima';
  const larg = MARGEM_ESQ + c.colunas * T + MARGEM_DIR;
  const alt = N * T + MARGEM_BAIXO;
  const maior = Math.max(larg, alt);
  const dpr = Math.min(window.devicePixelRatio || 1, 2, 16000 / Math.max(1, maior));
  const yDe = (n: number) => (sobe ? (N - n) * T : (n - 1) * T);

  function preparar(cv: HTMLCanvasElement) {
    cv.width = Math.round(larg * dpr);
    cv.height = Math.round(alt * dpr);
    cv.style.width = `${larg}px`;
    cv.style.height = `${alt}px`;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // Desenho das células (só muda quando a peça ou o zoom mudam).
  useLayoutEffect(() => {
    const cv = base.current;
    if (!cv) return;
    const ctx = preparar(cv);
    const k = cores();
    ctx.clearRect(0, 0, larg, alt);
    const passoNum = T >= 14 ? 1 : T >= 8 ? 5 : 10;
    ctx.font = `${Math.min(11, Math.max(8, T * 0.6))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fonteCel = `${Math.max(7, Math.floor(T * 0.7))}px system-ui, sans-serif`;
    let blocoAnterior = '';
    for (const l of c.linhas) {
      const y = yDe(l.n);
      for (let col = l.esq; col < l.esq + l.depois; col++) {
        const p = celula(c, l, col)!;
        const x = MARGEM_ESQ + col * T;
        const info = infoPonto(m, p);
        ctx.fillStyle = info.cor ?? (p === 'trico' ? k.fundo : k.cartao);
        ctx.fillRect(x, y, T, T);
        const marca = l.marcas?.[col - l.esq];
        if (marca) {
          // Diminuição (2 juntos) ▼ e aumento ▲ no ponto onde acontecem.
          ctx.fillStyle = marca === 'dim' ? k.erro : k.info;
          ctx.font = `bold ${fonteCel}`;
          ctx.fillText(marca === 'dim' ? '▼' : '▲', x + T / 2, y + T / 2 + 0.5);
        } else if (T >= 6 && info.simbolo) {
          ctx.fillStyle = info.cor ? '#fff' : k.texto;
          ctx.font = fonteCel;
          ctx.fillText(info.simbolo, x + T / 2, y + T / 2 + 0.5);
        }
      }
      if (T >= 5) {
        ctx.strokeStyle = k.borda;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let col = l.esq; col <= l.esq + l.depois; col++) {
          const x = MARGEM_ESQ + col * T + 0.5;
          ctx.moveTo(x, y); ctx.lineTo(x, y + T);
        }
        ctx.moveTo(MARGEM_ESQ + l.esq * T, y + 0.5); ctx.lineTo(MARGEM_ESQ + (l.esq + l.depois) * T, y + 0.5);
        ctx.moveTo(MARGEM_ESQ + l.esq * T, y + T - 0.5); ctx.lineTo(MARGEM_ESQ + (l.esq + l.depois) * T, y + T - 0.5);
        ctx.stroke();
      }
      // Linha forte onde muda o bloco.
      if (blocoAnterior && l.blocoId !== blocoAnterior) {
        ctx.strokeStyle = k.suave;
        ctx.lineWidth = 2;
        const yb = sobe ? y + T : y;
        ctx.beginPath(); ctx.moveTo(MARGEM_ESQ, yb); ctx.lineTo(MARGEM_ESQ + c.colunas * T, yb); ctx.stroke();
      }
      blocoAnterior = l.blocoId;
      // Número da carreira e marca de aumento/diminuição.
      ctx.font = `${Math.min(11, Math.max(8, T * 0.6))}px system-ui, sans-serif`;
      if (l.n % passoNum === 0 || l.n === 1) {
        ctx.fillStyle = k.suave;
        ctx.fillText(String(l.n), MARGEM_ESQ / 2, y + T / 2);
      }
      if (l.eventos.length) {
        const dim = l.eventos.some((e) => e.tipo === 'diminuicao');
        ctx.fillStyle = dim ? k.erro : k.info;
        ctx.fillText(dim ? '▼' : '▲', MARGEM_ESQ + c.colunas * T + MARGEM_DIR / 2, y + T / 2);
      }
    }
    // Frente aberta: onde a peça se divide em duas metades.
    if (c.peca.abertaNoMeio && !c.peca.emRedondo) {
      const xm = MARGEM_ESQ + colunaMeio(c) * T;
      ctx.strokeStyle = k.primaria;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(xm, 0); ctx.lineTo(xm, N * T); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Numeração das colunas embaixo.
    ctx.fillStyle = k.suave;
    const passoCol = T >= 14 ? 5 : T >= 6 ? 10 : 20;
    for (let col = 0; col < c.colunas; col++) {
      if ((col + 1) % passoCol === 0 || col === 0) ctx.fillText(String(col + 1), MARGEM_ESQ + col * T + T / 2, N * T + MARGEM_BAIXO / 2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, m.fantasias, T, dpr]);

  // Seleção e destaque numa camada por cima (redesenha a cada movimento).
  useLayoutEffect(() => {
    const cv = camada.current;
    if (!cv) return;
    const ctx = preparar(cv);
    const k = cores();
    ctx.clearRect(0, 0, larg, alt);
    if (destaque && destaque >= 1 && destaque <= N) {
      const y = yDe(destaque);
      ctx.strokeStyle = k.primaria;
      ctx.lineWidth = 3;
      ctx.strokeRect(MARGEM_ESQ - 2, y - 1, c.colunas * T + 4, T + 2);
    }
    if (selecao) {
      const yA = yDe(selecao.r0), yB = yDe(selecao.r1);
      const y = Math.min(yA, yB);
      const h = Math.abs(yA - yB) + T;
      ctx.fillStyle = k.primaria;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(MARGEM_ESQ + selecao.c0 * T, y, (selecao.c1 - selecao.c0 + 1) * T, h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = k.primaria;
      ctx.lineWidth = 2;
      ctx.strokeRect(MARGEM_ESQ + selecao.c0 * T, y, (selecao.c1 - selecao.c0 + 1) * T, h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecao, destaque, c, T, dpr]);

  // Mantém a carreira em destaque visível.
  useEffect(() => {
    if (!destaque || !caixa.current) return;
    const el = caixa.current;
    const y = yDe(destaque);
    if (y < el.scrollTop || y + T > el.scrollTop + el.clientHeight) el.scrollTop = y - el.clientHeight / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destaque, T]);

  // Arrastar para selecionar.
  const inicio = useRef<{ col: number; n: number } | undefined>(undefined);
  const ponto = (e: PointerEvent) => {
    const r = (e.target as HTMLElement).getBoundingClientRect();
    const x = e.clientX - r.left - MARGEM_ESQ;
    const y = e.clientY - r.top;
    const col = Math.min(c.colunas - 1, Math.max(0, Math.floor(x / T)));
    const i = Math.min(N - 1, Math.max(0, Math.floor(y / T)));
    return { col, n: sobe ? N - i : i + 1 };
  };
  const sel = (a: { col: number; n: number }, b: { col: number; n: number }): Selecao =>
    ({ c0: Math.min(a.col, b.col), c1: Math.max(a.col, b.col), r0: Math.min(a.n, b.n), r1: Math.max(a.n, b.n) });
  const interativo = !!props.onSelecao && props.selecionar !== false;

  if (!N) return <p className="descricao">A grade aparece quando a peça tiver carreiras.</p>;
  return (
    <div className="grade" ref={caixa}>
      <div className="grade__tela" style={{ width: larg, height: alt }}>
        <canvas ref={base} aria-hidden="true" />
        <canvas
          ref={camada}
          className="grade__camada"
          style={{ touchAction: interativo ? 'none' : 'auto', cursor: interativo ? 'crosshair' : 'default' }}
          role="img"
          aria-label={`Grade da peça ${c.peca.nome}: ${N} carreiras e até ${c.colunas} pontos`}
          onPointerDown={interativo ? (e) => {
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            inicio.current = ponto(e);
            props.onSelecao!(sel(inicio.current, inicio.current));
          } : undefined}
          onPointerMove={interativo ? (e) => { if (inicio.current) props.onSelecao!(sel(inicio.current, ponto(e))); } : undefined}
          onPointerUp={interativo ? () => { inicio.current = undefined; } : undefined}
        />
      </div>
    </div>
  );
}

/** Legenda dos símbolos usados na peça. */
export function LegendaGrade({ modelo: m, c }: { modelo: ModeloReceita; c: PecaCompilada }) {
  const usados = new Set<string>();
  const amostra = (l: LinhaCompilada) => { for (let col = l.esq; col < l.esq + l.depois; col++) usados.add(celula(c, l, col)!); };
  c.linhas.forEach(amostra);
  return (
    <ul className="legenda">
      {[...usados].map((p) => {
        const i = infoPonto(m, p);
        return (
          <li key={p}>
            <span className={`legenda__cel${p === 'trico' ? ' legenda__cel--trico' : ''}`} style={i.cor ? { background: i.cor, color: '#fff' } : undefined}>{i.simbolo}</span>
            {i.nome}
          </li>
        );
      })}
      {c.linhas.some((l) => l.eventos.some((e) => e.tipo === 'diminuicao')) && <li><span className="legenda__marca legenda__marca--dim">▼</span>diminuição (2 juntos)</li>}
      {c.linhas.some((l) => l.eventos.some((e) => e.tipo === 'aumento')) && <li><span className="legenda__marca legenda__marca--aum">▲</span>aumento</li>}
    </ul>
  );
}
