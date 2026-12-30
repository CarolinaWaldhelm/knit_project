import { useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { celula, colunaMeio, colunasDaLinha, infoPonto, trechosDaLinha, type LinhaCompilada, type PecaCompilada } from '../../core/livre.ts';
import type { ModeloReceita } from '../../core/modelo.ts';
import { fmt } from '../../core/calculos.ts';

/** Seleção em coordenadas da grade: colunas 0.., carreiras 1.. */
export interface Selecao { c0: number; c1: number; r0: number; r1: number }

const MARGEM_ESQ = 34;
const MARGEM_DIR = 18;
const MARGEM_BAIXO = 18;

/** Espaço em volta da peça: com as medidas, a peça fica solta no meio, como numa mesa. */
export function margensGrade(cotas?: boolean | 'compacto') {
  return cotas
    ? { esq: MARGEM_ESQ + 10, dir: cotas === 'compacto' ? 116 : 160, topo: 40, baixo: MARGEM_BAIXO + 40 }
    : { esq: MARGEM_ESQ, dir: MARGEM_DIR, topo: 0, baixo: MARGEM_BAIXO };
}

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
  /** Desenhar as medidas (largura, altura e a cada diminuição/aumento) em volta da peça. */
  cotas?: boolean | 'compacto';
  /** Toque e arrasto na grade (coluna 0.. e carreira, sem limitar às bordas). */
  /** Área contornada por cima da grade (ex.: o desenho selecionado). */
  contorno?: { de: number; ate: number; cde: number; cate: number };
  onPonteiro?: (fase: 'inicio' | 'meio' | 'fim', cel: { col: number; n: number }) => void;
  /** Zoom com dois dedos (ou Ctrl + roda / pinça do trackpad): o novo tamanho do quadradinho. */
  onTamanho?: (T: number) => void;
}) {
  const { modelo: m, c, tamanho: T, selecao, destaque } = props;
  const base = useRef<HTMLCanvasElement>(null);
  const camada = useRef<HTMLCanvasElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const N = c.linhas.length;
  const sobe = c.peca.direcao === 'baixo_para_cima';
  const M = margensGrade(props.cotas);
  const MARGEM_ESQ = M.esq, TOPO = M.topo;
  const larg = M.esq + c.colunas * T + M.dir;
  const alt = TOPO + N * T + M.baixo;
  const maior = Math.max(larg, alt);
  const dpr = Math.min(window.devicePixelRatio || 1, 2, 16000 / Math.max(1, maior));
  const yDe = (n: number) => TOPO + (sobe ? (N - n) * T : (n - 1) * T);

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
    c.linhas.forEach((l, li) => {
      const y = yDe(l.n);
      colunasDaLinha(l).forEach((col, ic) => {
        const p = celula(c, l, col)!;
        const x = MARGEM_ESQ + col * T;
        const info = infoPonto(m, p);
        ctx.fillStyle = info.cor ?? (p === 'trico' ? k.fundo : k.cartao);
        ctx.fillRect(x, y, T, T);
        const marca = l.marcas?.[ic];
        if (marca === 'dim' && l.juntos) {
          // A diminuição é desenhada nos dois pontos da carreira de baixo (abaixo).
        } else if (marca === 'dim') {
          // Diminuição: traço na direção em que inclina (⟋ 2 juntos, ⟍ 2 juntos torcido), como nos livros.
          const e = l.inclina?.[ic] === 'e';
          if (T < 5) { ctx.fillStyle = k.erro; ctx.fillRect(x, y, T, T); }
          else {
            const m = Math.max(1.5, T * 0.18);
            ctx.strokeStyle = k.erro; ctx.lineWidth = Math.max(1.5, T * 0.14); ctx.lineCap = 'round';
            ctx.beginPath();
            if (e) { ctx.moveTo(x + m, y + m); ctx.lineTo(x + T - m, y + T - m); }
            else { ctx.moveTo(x + m, y + T - m); ctx.lineTo(x + T - m, y + m); }
            ctx.stroke(); ctx.lineCap = 'butt';
          }
        } else if (marca) {
          // Aumento ▲ no ponto onde acontece.
          ctx.fillStyle = k.info;
          ctx.font = `bold ${fonteCel}`;
          ctx.fillText('▲', x + T / 2, y + T / 2 + 0.5);
        } else if (T >= 6 && info.simbolo) {
          ctx.fillStyle = info.cor ? '#fff' : k.texto;
          ctx.font = fonteCel;
          ctx.fillText(info.simbolo, x + T / 2, y + T / 2 + 0.5);
        }
      });
      // Diminuições da próxima carreira: um traço inclinado em cima dos dois pontos que vão ser unidos.
      const prox = c.linhas[li + 1];
      if (prox?.juntos) {
        const cols = colunasDaLinha(l);
        ctx.strokeStyle = k.erro; ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.5, T * 0.16);
        for (const j of prox.juntos) {
          const ca = cols[j.a]; const cb = cols[j.b];
          if (ca === undefined || cb === undefined) continue;
          const x0 = MARGEM_ESQ + Math.min(ca, cb) * T; const x1 = MARGEM_ESQ + (Math.max(ca, cb) + 1) * T;
          if (T < 5) { ctx.fillStyle = k.erro; ctx.fillRect(x0, y, x1 - x0, T); continue; }
          const mg = Math.max(1.5, T * 0.18);
          ctx.beginPath();
          if (j.inclina === 'e') { ctx.moveTo(x0 + mg, y + mg); ctx.lineTo(x1 - mg, y + T - mg); }
          else { ctx.moveTo(x0 + mg, y + T - mg); ctx.lineTo(x1 - mg, y + mg); }
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
      }
      if (T >= 5) {
        ctx.strokeStyle = k.borda;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const t of trechosDaLinha(l)) {
          if (!t.n) continue;
          for (let col = t.esq; col <= t.esq + t.n; col++) {
            const x = MARGEM_ESQ + col * T + 0.5;
            ctx.moveTo(x, y); ctx.lineTo(x, y + T);
          }
          ctx.moveTo(MARGEM_ESQ + t.esq * T, y + 0.5); ctx.lineTo(MARGEM_ESQ + (t.esq + t.n) * T, y + 0.5);
          ctx.moveTo(MARGEM_ESQ + t.esq * T, y + T - 0.5); ctx.lineTo(MARGEM_ESQ + (t.esq + t.n) * T, y + T - 0.5);
        }
        ctx.stroke();
      }
      // Linha forte onde muda o bloco.
      if (blocoAnterior && l.blocoId !== blocoAnterior && T >= 10) {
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
        ctx.fillText(dim ? '▼' : '▲', MARGEM_ESQ + c.colunas * T + 9, y + T / 2);
      }
    });
    // Em redondo, a volta é tricotada da direita para a esquerda: o ponto 1 fica na ponta direita
    // da frente, e as costas continuam (93, 94…) da ponta direita delas. Os números seguem a montagem.
    const pm = c.partesMontagem;
    const numeroDaCol = (col: number): number | undefined => {
      if (!pm) return col + 1;
      const [f, b] = pm;
      if (col < (c.colunasFrente ?? 0)) { const n = f.esq + f.n - col; return n >= 1 ? n : undefined; }
      const n = f.n + (b.esq + b.n - col);
      return n > f.n ? n : undefined;
    };
    // Guias a cada 10 pontos e 10 carreiras, para contar onde está cada coisa.
    ctx.strokeStyle = k.suave;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = T >= 6 ? 1.5 : 1;
    ctx.beginPath();
    for (let col = pm ? 0 : 1; col < c.colunas; col++) {
      // Linha entre o ponto 10 e o 11 (em redondo, o 11 fica à esquerda do 10).
      const nAqui = numeroDaCol(col);
      const guia = pm ? nAqui !== undefined && nAqui % 10 === 0 && numeroDaCol(col - 1) === nAqui + 1 : col % 10 === 0;
      if (!guia) continue;
      const x = Math.round(MARGEM_ESQ + col * T) + 0.5;
      ctx.moveTo(x, TOPO); ctx.lineTo(x, TOPO + N * T);
    }
    for (let n = 10; n < N; n += 10) {
      const y = Math.round(sobe ? yDe(n) : yDe(n) + T) + 0.5;
      ctx.moveTo(MARGEM_ESQ, y); ctx.lineTo(MARGEM_ESQ + c.colunas * T, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Frente aberta: onde a peça se divide em duas metades.
    if (c.peca.abertaNoMeio && !c.peca.emRedondo) {
      const xm = MARGEM_ESQ + colunaMeio(c) * T;
      ctx.strokeStyle = k.primaria;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(xm, TOPO); ctx.lineTo(xm, TOPO + N * T); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Numeração das colunas embaixo.
    ctx.fillStyle = k.suave;
    const passoCol = T >= 14 ? 5 : T >= 2.5 ? 10 : 20;
    for (let col = 0; col < c.colunas; col++) {
      const nc = numeroDaCol(col);
      if (nc !== undefined && (nc % passoCol === 0 || nc === 1 || (pm && nc === pm[0].n + 1))) ctx.fillText(String(nc), MARGEM_ESQ + col * T + T / 2, TOPO + N * T + MARGEM_BAIXO / 2);
    }
    if (props.cotas) desenharCotas(ctx, c, T, MARGEM_ESQ, TOPO, yDe, k, props.cotas === 'compacto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, m.fantasias, T, dpr, props.cotas]);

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
    const ct = props.contorno;
    if (ct) {
      const yA = yDe(ct.cde), yB = yDe(ct.cate);
      const y = Math.min(yA, yB), h = Math.abs(yA - yB) + T;
      ctx.strokeStyle = k.primaria;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(MARGEM_ESQ + ct.de * T - 1, y - 1, (ct.ate - ct.de + 1) * T + 2, h + 2);
      ctx.setLineDash([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecao, destaque, c, T, dpr, props.contorno?.de, props.contorno?.ate, props.contorno?.cde, props.contorno?.cate]);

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
    const y = e.clientY - r.top - TOPO;
    const col = Math.min(c.colunas - 1, Math.max(0, Math.floor(x / T)));
    const i = Math.min(N - 1, Math.max(0, Math.floor(y / T)));
    return { col, n: sobe ? N - i : i + 1 };
  };
  const sel = (a: { col: number; n: number }, b: { col: number; n: number }): Selecao =>
    ({ c0: Math.min(a.col, b.col), c1: Math.max(a.col, b.col), r0: Math.min(a.n, b.n), r1: Math.max(a.n, b.n) });
  const interativo = !!props.onSelecao && props.selecionar !== false;
  const arrasto = useRef<string | undefined>(undefined);
  const celulaDo = (e: PointerEvent) => {
    const r = (e.target as HTMLElement).getBoundingClientRect();
    const i = Math.floor((e.clientY - r.top - TOPO) / T);
    return { col: Math.floor((e.clientX - r.left - MARGEM_ESQ) / T), n: sobe ? N - i : i + 1 };
  };
  const onTam = props.onTamanho;
  // Toque com o dedo: o 'inicio' espera um instante, para um segundo dedo (zoom) não colar nada.
  const dedos = useRef(new Set<number>());
  const espera = useRef<{ t: ReturnType<typeof setTimeout>; cel: { col: number; n: number } } | undefined>(undefined);
  const pinca = useRef(false);
  const ponteiro = props.onPonteiro;
  const arrastar = ponteiro && ((fase: 'inicio' | 'meio' | 'fim', cel: { col: number; n: number }) => {
    if (pinca.current) return;
    if (fase !== 'inicio' && espera.current) { clearTimeout(espera.current.t); const a = espera.current.cel; espera.current = undefined; ponteiro('inicio', a); }
    ponteiro(fase, cel);
  });
  const comecar = (e: PointerEvent, a: { col: number; n: number }) => {
    if (e.pointerType !== 'touch' || !onTam) { arrastar!('inicio', a); return; }
    espera.current = { cel: a, t: setTimeout(() => { const w = espera.current; espera.current = undefined; if (w && !pinca.current) ponteiro!('inicio', w.cel); }, 90) };
  };

  // Zoom: dois dedos na grade (ou Ctrl + roda). O ponto entre os dedos fica parado na tela.
  const zoom = useRef({ T, onTam, esq: MARGEM_ESQ, topo: TOPO });
  zoom.current = { T, onTam, esq: MARGEM_ESQ, topo: TOPO };
  const ancora = useRef<{ cx: number; cy: number; ox: number; oy: number; ate: number } | undefined>(undefined);
  useEffect(() => {
    const el = caixa.current;
    if (!el || !onTam) return;
    let ini: { d: number; T: number } | undefined;
    const alvo = (x: number, y: number) => {
      const r = el.getBoundingClientRect(); const z = zoom.current;
      const ox = x - r.left; const oy = y - r.top;
      return { ox, oy, cx: (el.scrollLeft + ox - z.esq) / z.T, cy: (el.scrollTop + oy - z.topo) / z.T, ate: Date.now() + 500 };
    };
    const aplicar = (novo: number) => {
      const t = Math.round(Math.max(1, Math.min(40, novo)) * 10) / 10;
      if (t !== zoom.current.T) zoom.current.onTam?.(t);
    };
    const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const meio = (e: TouchEvent) => [(e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2];
    const inicio = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      ini = { d: dist(e), T: zoom.current.T };
      const [x, y] = meio(e); ancora.current = alvo(x, y);
    };
    const mover = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !ini) return;
      e.preventDefault();
      const [x, y] = meio(e);
      const a = ancora.current;
      if (a) { const r = el.getBoundingClientRect(); a.ox = x - r.left; a.oy = y - r.top; a.ate = Date.now() + 500; }
      aplicar(ini.T * (dist(e) / Math.max(1, ini.d)));
    };
    const fim = (e: TouchEvent) => { if (e.touches.length < 2) { ini = undefined; } };
    const roda = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      ancora.current = alvo(e.clientX, e.clientY);
      aplicar(zoom.current.T * Math.exp(-e.deltaY / 120));
    };
    const gesto = (e: Event) => e.preventDefault(); // Safari: não dar zoom na página inteira
    el.addEventListener('touchstart', inicio, { passive: true });
    el.addEventListener('touchmove', mover, { passive: false });
    el.addEventListener('touchend', fim); el.addEventListener('touchcancel', fim);
    el.addEventListener('wheel', roda, { passive: false });
    el.addEventListener('gesturestart', gesto); el.addEventListener('gesturechange', gesto);
    return () => {
      el.removeEventListener('touchstart', inicio); el.removeEventListener('touchmove', mover);
      el.removeEventListener('touchend', fim); el.removeEventListener('touchcancel', fim);
      el.removeEventListener('wheel', roda);
      el.removeEventListener('gesturestart', gesto); el.removeEventListener('gesturechange', gesto);
    };
  }, [!!onTam, N]);
  useLayoutEffect(() => {
    const a = ancora.current; const el = caixa.current;
    if (!a || !el || Date.now() > a.ate) return;
    el.scrollLeft = a.cx * T + MARGEM_ESQ - a.ox;
    el.scrollTop = a.cy * T + TOPO - a.oy;
  }, [T]);

  if (!N) return <p className="descricao">A grade aparece quando a peça tiver carreiras.</p>;
  return (
    <div className="grade" ref={caixa}>
      <div className="grade__tela" style={{ width: larg, height: alt }}>
        <canvas ref={base} aria-hidden="true" />
        <canvas
          ref={camada}
          className="grade__camada"
          style={{ touchAction: interativo || arrastar ? 'none' : onTam ? 'pan-x pan-y' : 'auto', cursor: arrastar ? 'grab' : interativo ? 'crosshair' : 'default' }}
          role="img"
          aria-label={`Grade da peça ${c.peca.nome}: ${N} carreiras e até ${c.colunas} pontos`}
          onPointerDown={arrastar ? (e) => {
            dedos.current.add(e.pointerId);
            if (dedos.current.size > 1) {
              // Segundo dedo: é zoom. Larga o traço (o primeiro toque ainda não colou nada).
              if (espera.current) { clearTimeout(espera.current.t); espera.current = undefined; }
              else if (arrasto.current && !pinca.current) ponteiro!('fim', celulaDo(e));
              pinca.current = true; arrasto.current = undefined;
              return;
            }
            pinca.current = false;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            const a = celulaDo(e);
            arrasto.current = `${a.col}:${a.n}`;
            comecar(e, a);
          } : interativo ? (e) => {
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            inicio.current = ponto(e);
            props.onSelecao!(sel(inicio.current, inicio.current));
          } : undefined}
          onPointerCancel={arrastar ? (e) => {
            dedos.current.delete(e.pointerId);
            if (espera.current) { clearTimeout(espera.current.t); espera.current = undefined; }
            if (arrasto.current && !pinca.current) ponteiro!('fim', celulaDo(e));
            arrasto.current = undefined;
            if (!dedos.current.size) pinca.current = false;
          } : undefined}
          onPointerMove={arrastar ? (e) => {
            if (!arrasto.current) return;
            const a = celulaDo(e);
            const k = `${a.col}:${a.n}`;
            if (k !== arrasto.current) { arrasto.current = k; arrastar('meio', a); }
          } : interativo ? (e) => { if (inicio.current) props.onSelecao!(sel(inicio.current, ponto(e))); } : undefined}
          onPointerUp={arrastar ? (e) => {
            dedos.current.delete(e.pointerId);
            if (arrasto.current) { arrasto.current = undefined; arrastar('fim', celulaDo(e)); }
            if (!dedos.current.size) pinca.current = false;
          } : interativo ? () => { inicio.current = undefined; } : undefined}
        />
      </div>
    </div>
  );
}

/** Medidas desenhadas em volta da peça. */
function desenharCotas(ctx: CanvasRenderingContext2D, c: PecaCompilada, T: number, E: number, TOPO: number,
  yDe: (n: number) => number, k: ReturnType<typeof cores>, compacto: boolean) {
  const fs = compacto ? 10 : 11;
  const N = c.linhas.length;
  const g = c.gauge;
  const sobe = c.peca.direcao === 'baixo_para_cima';
  const cm = (pts: number) => (g ? ` · ${fmt(pts / g.ptsPorCm)} cm` : '');
  const direita = E + c.colunas * T;
  ctx.save();
  ctx.font = `600 ${fs}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = k.suave;
  ctx.fillStyle = k.texto;
  ctx.lineWidth = 1;
  const seta = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // marcas nas pontas
    const vert = x1 === x2;
    for (const [x, y] of [[x1, y1], [x2, y2]] as const) {
      ctx.beginPath();
      if (vert) { ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); } else { ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); }
      ctx.stroke();
    }
  };
  const etiqueta = (t: string, x: number, y: number, alinhar: CanvasTextAlign) => {
    ctx.textAlign = alinhar;
    const w = ctx.measureText(t).width;
    const x0 = alinhar === 'center' ? x - w / 2 : alinhar === 'right' ? x - w : x;
    ctx.fillStyle = k.fundo; ctx.fillRect(x0 - 3, y - 7, w + 6, 14);
    ctx.fillStyle = k.texto; ctx.fillText(t, x, y);
  };
  // Largura embaixo e em cima.
  const linhaDe = (n: number) => c.linhas[n - 1];
  const nBaixo = sobe ? 1 : N, nCima = sobe ? N : 1;
  const lb = linhaDe(nBaixo), lc = linhaDe(nCima);
  const yb = TOPO + N * T + MARGEM_BAIXO + 16;
  // Em redondo: uma medida para a frente e outra para as costas.
  const larguras = (l: LinhaCompilada, y: number) => {
    const ts = trechosDaLinha(l);
    ts.forEach((t, i) => {
      if (!t.n) return;
      const nome = ts.length === 2 ? (i === 0 ? 'frente ' : 'costas ') : '';
      seta(E + t.esq * T, y, E + (t.esq + t.n) * T, y);
      etiqueta(`${nome}${t.n} pts${cm(t.n)}`, E + (t.esq + t.n / 2) * T, y, 'center');
    });
  };
  larguras(lb, yb);
  if (lc.depois !== lb.depois) larguras(lc, TOPO - 16);
  // Altura total, na ponta direita.
  const xa = direita + (compacto ? 104 : 146);
  seta(xa, TOPO, xa, TOPO + N * T);
  ctx.save();
  ctx.translate(xa - 8, TOPO + (N * T) / 2);
  ctx.rotate(-Math.PI / 2);
  etiqueta(`${N} carr${g ? ` · ${fmt(c.alturaCm)} cm` : ''}`, 0, 0, 'center');
  ctx.restore();
  // Largura e altura a cada diminuição/aumento (e no fim de cada trecho reto).
  let ultimoY = -Infinity;
  const grupos = c.grupos;
  const marcar = grupos.filter((gc, i) => {
    const gr = c.peca.carreiras.find((x) => x.id === gc.grupoId);
    const muda = !!(gr?.diminuir?.length || gr?.aumentar?.length);
    const proximoMuda = i < grupos.length - 1 && grupos[i + 1].pontosFim !== gc.pontosFim;
    return i === grupos.length - 1 || muda && !proximoMuda || !muda && proximoMuda;
  });
  const ordem = sobe ? [...marcar].reverse() : marcar; // de cima para baixo no desenho
  const ys = ordem.map((gc) => (sobe ? yDe(gc.ate) : yDe(gc.ate) + T));
  ordem.forEach((gc, i) => {
    const y = ys[i];
    if (y - ultimoY < 28 && i > 0) return;
    ultimoY = y;
    const l = linhaDe(gc.ate);
    const ult = trechosDaLinha(l).at(-1)!;
    const xBorda = E + (ult.esq + ult.n) * T;
    ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(xBorda + 2, y); ctx.lineTo(direita + (compacto ? 14 : 20), y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.fillStyle = k.texto;
    ctx.font = `600 ${fs}px system-ui, sans-serif`;
    ctx.fillText(`${gc.pontosFim} pts${cm(gc.pontosFim)}`, direita + (compacto ? 16 : 24), y - 6);
    ctx.fillStyle = k.suave;
    ctx.font = `${fs}px system-ui, sans-serif`;
    ctx.fillText(g ? `carr ${gc.ate} · ${fmt(gc.alturaAcumCm ?? 0)} cm` : `carr ${gc.ate}`, direita + (compacto ? 16 : 24), y + 7);
  });
  ctx.restore();
}

/** Legenda dos símbolos usados na peça. */
export function LegendaGrade({ modelo: m, c }: { modelo: ModeloReceita; c: PecaCompilada }) {
  const usados = new Set<string>();
  const amostra = (l: LinhaCompilada) => { for (const col of colunasDaLinha(l)) usados.add(celula(c, l, col)!); };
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
      {c.linhas.some((l) => Object.values(l.inclina ?? {}).includes('d')) && <li><span className="legenda__marca legenda__marca--dim">⟋</span>2 juntos (inclina para a direita)</li>}
      {c.linhas.some((l) => Object.values(l.inclina ?? {}).includes('e')) && <li><span className="legenda__marca legenda__marca--dim">⟍</span>2 juntos torcido (inclina para a esquerda)</li>}
      {c.linhas.some((l) => l.eventos.some((e) => e.tipo === 'aumento')) && <li><span className="legenda__marca legenda__marca--aum">▲</span>aumento</li>}
    </ul>
  );
}
