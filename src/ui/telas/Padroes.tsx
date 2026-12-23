import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { gaugeDaPeca, infoPonto } from '../../core/livre.ts';
import type { Fantasia, ModeloReceita, Padrao } from '../../core/modelo.ts';
import {
  aparar, apagar, colar, copiar, espelharH, espelharSel, espelharV, excluirColunas, excluirLinhas, inserirColunas, inserirLinhas,
  MAX_PADRAO, normalizar, redimensionar, type Bloco, type Sel,
} from '../../core/padrao.ts';
import { novoId, repositorio } from '../../storage/indexeddb.ts';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import type { useModelo } from '../useModelo.ts';
import { Fantasias } from './Pecas.tsx';

type Editor = ReturnType<typeof useModelo>;
type Atualizar = Editor['atualizar'];
const MAX = MAX_PADRAO;

function useGauge(m: ModeloReceita) {
  return useMemo(() => gaugeDaPeca(m, { id: '', nome: '', vista: 'outra', direcao: 'baixo_para_cima', emRedondo: false, carreiras: [], arrematar: false, zonas: [] }), [m]);
}

/** Miniatura do padrão (células na proporção do ponto). */
export function MiniPadrao({ modelo: m, pd, largura = 72 }: { modelo: ModeloReceita; pd: Padrao; largura?: number }) {
  const g = useGauge(m);
  const prop = g ? g.ptsPorCm / g.carrPorCm : 0.7;
  const t = largura / Math.max(1, pd.colunas);
  return (
    <svg width={largura} height={Math.max(8, pd.linhas * t * prop)} className="mini-padrao" aria-hidden="true">
      {pd.celulas.map((v, i) => {
        if (!v) return null;
        const cor = infoPonto(m, v).cor ?? 'var(--texto)';
        return <rect key={i} x={(i % pd.colunas) * t} y={Math.floor(i / pd.colunas) * t * prop} width={t} height={t * prop} fill={cor} />;
      })}
    </svg>
  );
}

export function Padroes({ modelo: m, ed, avisar }: { modelo: ModeloReceita; ed: Editor; avisar: (t: string) => void }) {
  const { atualizar } = ed;
  // Área de transferência: vale entre os padrões deste projeto.
  const [prancheta, setPrancheta] = useState<Bloco>();
  const g = useGauge(m);
  const lista = m.padroes ?? [];
  const [editando, setEditando] = useState<string | undefined>(lista[0]?.id);
  const [nome, setNome] = useState('');
  const [lcm, setLcm] = useState<number | undefined>(5);
  const [acm, setAcm] = useState<number | undefined>(5);
  const [cols, setCols] = useState<number>();
  const [lins, setLins] = useState<number>();
  const ptsNovo = g && lcm ? Math.max(1, Math.round(lcm * g.ptsPorCm)) : cols;
  const carrNovo = g && acm ? Math.max(1, Math.round(acm * g.carrPorCm)) : lins;

  function criar() {
    if (!ptsNovo || !carrNovo) return;
    const pd: Padrao = {
      id: novoId(), nome: nome.trim() || `Padrão ${lista.length + 1}`,
      colunas: Math.min(MAX, ptsNovo), linhas: Math.min(MAX, carrNovo), celulas: Array(Math.min(MAX, ptsNovo) * Math.min(MAX, carrNovo)).fill(''),
      larguraCm: g ? lcm : undefined, alturaCm: g ? acm : undefined,
    };
    atualizar((x) => ({ ...x, padroes: [...(x.padroes ?? []), pd] }));
    setEditando(pd.id);
    setNome('');
    avisar(`${pd.nome}: ${pd.colunas} pts × ${pd.linhas} carr`);
  }

  const atual = lista.find((p) => p.id === editando);
  return (
    <div className="setup">
      <section className="cartao">
        <h2>Padrões</h2>
        <p className="descricao">
          Desenhe um motivo ponto a ponto (bolinhas, corações, listras) com as cores ou pontos fantasia abaixo. Depois, na grade de uma peça,
          selecione uma área e use “Aplicar padrão”: ele se repete pela área, com o espaço que você escolher.
        </p>
        {lista.length > 0 && (
          <ul className="lista-padroes">
            {lista.map((pd) => (
              <li key={pd.id} className={pd.id === editando ? 'is-ativo' : ''}>
                <button type="button" className="lista-padroes__abrir" onClick={() => setEditando(pd.id)}>
                  <MiniPadrao modelo={m} pd={pd} />
                  <span>
                    <strong>{pd.nome}</strong>
                    <small>{pd.colunas} pts × {pd.linhas} carr{g && ` · ${fmt(pd.colunas / g.ptsPorCm)} × ${fmt(pd.linhas / g.carrPorCm)} cm`}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <fieldset className="ajuste">
          <legend className="campo__rotulo">Novo padrão</legend>
          <label className="campo">
            <span className="campo__rotulo">Nome</span>
            <input type="text" value={nome} placeholder="Ex.: Bolinhas" onChange={(e) => setNome(e.target.value)} />
          </label>
          {g ? (
            <div className="grade-2">
              <CampoNumero rotulo="Largura" unidade="cm" min={0.1} valor={lcm} onChange={setLcm} dica={ptsNovo ? `= ${ptsNovo} pts` : undefined} />
              <CampoNumero rotulo="Altura" unidade="cm" min={0.1} valor={acm} onChange={setAcm} dica={carrNovo ? `= ${carrNovo} carr` : undefined} />
            </div>
          ) : (
            <>
              <p className="descricao">Sem amostra no Setup, informe direto em pontos e carreiras.</p>
              <div className="grade-2">
                <CampoNumero rotulo="Pontos" inteiro min={1} valor={cols} onChange={setCols} />
                <CampoNumero rotulo="Carreiras" inteiro min={1} valor={lins} onChange={setLins} />
              </div>
            </>
          )}
          {(ptsNovo ?? 0) > MAX || (carrNovo ?? 0) > MAX ? <p className="aviso aviso--atencao">O desenho vai até {MAX} × {MAX} pontos; o resto é cortado.</p> : null}
          <button type="button" className="botao botao--primario" disabled={!ptsNovo || !carrNovo} onClick={criar}>Criar padrão</button>
        </fieldset>
      </section>

      {atual && <EditorPadrao key={atual.id} modelo={m} pd={atual} ed={ed} avisar={avisar} prancheta={prancheta} setPrancheta={setPrancheta}
        onApagar={() => setEditando(undefined)} />}

      <DeOutrosProjetos modelo={m} atualizar={atualizar} avisar={avisar} onUsar={setEditando} />

      <Fantasias modelo={m} atualizar={atualizar} />
    </div>
  );
}

type Modo = 'pintar' | 'selecionar' | 'colar';
type Ancora = Parameters<typeof redimensionar>[3];

function EditorPadrao({ modelo: m, pd, ed, avisar, onApagar, prancheta, setPrancheta }: {
  modelo: ModeloReceita; pd: Padrao; ed: Editor; avisar: (t: string) => void; onApagar: () => void;
  prancheta?: Bloco; setPrancheta: (b?: Bloco) => void;
}) {
  const { atualizar } = ed;
  const g = useGauge(m);
  const tintas = m.fantasias ?? [];
  const [tinta, setTinta] = useState<string>(tintas[0]?.id ?? '');
  const [modo, setModo] = useState<Modo>('pintar');
  const [sel, setSel] = useState<Sel>();
  const [transparente, setTransparente] = useState(true);
  const [ancora, setAncora] = useState<Ancora>({ x: 'centro', y: 'centro' });
  const arraste = useRef<{ tipo: 'pintar'; valor: string; chave: string; x: number; y: number } | { tipo: 'sel'; x: number; y: number } | null>(null);
  // Imagem de referência: só na tela, nunca salva nem enviada.
  const [img, setImg] = useState<string>();
  const [opacidade, setOpacidade] = useState(0.6);
  const [ajuste, setAjuste] = useState<'contain' | 'cover' | 'fill'>('cover');
  const arquivo = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img); }, [img]);
  const [zoom, setZoom] = useState(1);
  const [larg, setLarg] = useState(600);
  const rolagem = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rolagem.current;
    if (!el) return;
    const o = new ResizeObserver(() => setLarg(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  /** Troca o desenho (colunas, linhas, células) num passo de desfazer. */
  const mudar = (f: (b: Padrao) => Padrao, juntar?: string) =>
    atualizar((x) => ({ ...x, padroes: x.padroes?.map((y) => (y.id === pd.id ? f(y) : y)) }), juntar);
  const set = (p: Partial<Padrao>) => mudar((y) => ({ ...y, ...p }));
  const pintar = (is: number[], v: string, chave: string) => {
    if (is.every((i) => pd.celulas[i] === v)) return;
    const alvo = new Set(is);
    mudar((y) => ({ ...y, celulas: y.celulas.map((c, j) => (alvo.has(j) ? v : c)) }), chave);
  };
  const q = sel ? normalizar(sel, pd) : undefined;
  const dentro = (x: number, y: number) => !!q && x >= q.c0 && x <= q.c1 && y >= q.r0 && y <= q.r1;

  function aoTocar(x: number, y: number) {
    const i = y * pd.colunas + x;
    if (modo === 'pintar') {
      const v = pd.celulas[i] === tinta && tinta ? '' : tinta;
      const chave = `traco-${Date.now()}`;
      arraste.current = { tipo: 'pintar', valor: v, chave, x, y };
      pintar([i], v, chave);
    } else if (modo === 'selecionar') {
      arraste.current = { tipo: 'sel', x, y };
      setSel({ c0: x, c1: x, r0: y, r1: y });
    } else if (modo === 'colar' && prancheta) {
      mudar((b) => colar(b, prancheta, x, y, transparente));
      setSel({ c0: x, c1: x + prancheta.colunas - 1, r0: y, r1: y + prancheta.linhas - 1 });
      setModo('selecionar');
      avisar('Colado. Use Espelhar para virar a cópia.');
    }
  }
  function aoPassar(x: number, y: number) {
    const a = arraste.current;
    if (!a) return;
    if (a.tipo === 'pintar') {
      // Um arrasto rápido pula células: pinta a linha inteira desde a última.
      const n = Math.max(Math.abs(x - a.x), Math.abs(y - a.y), 1);
      const is: number[] = [];
      for (let k = 1; k <= n; k++) is.push(Math.round(a.y + ((y - a.y) * k) / n) * pd.colunas + Math.round(a.x + ((x - a.x) * k) / n));
      a.x = x; a.y = y;
      pintar(is, a.valor, a.chave);
    }
    else setSel({ c0: a.x, c1: x, r0: a.y, r1: y });
  }
  const selColunas = (c0: number, c1: number) => { setModo('selecionar'); setSel({ c0, c1, r0: 0, r1: pd.linhas - 1 }); };
  const selLinhas = (r0: number, r1: number) => { setModo('selecionar'); setSel({ c0: 0, c1: pd.colunas - 1, r0, r1 }); };
  const cabecalho = useRef<{ tipo: 'col' | 'lin'; de: number } | null>(null);

  const copiarSel = (recortar = false) => {
    if (!q) return;
    setPrancheta(copiar(pd, q));
    if (recortar) mudar((b) => apagar(b, q));
    avisar(`${recortar ? 'Recortado' : 'Copiado'}: ${q.c1 - q.c0 + 1} × ${q.r1 - q.r0 + 1}. Toque em Colar e depois onde quer pôr.`);
  };

  // Atalhos no computador: Ctrl+C / X / V, Delete, Esc.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === 'c' && q) { e.preventDefault(); copiarSel(); }
      else if (ctrl && e.key.toLowerCase() === 'x' && q) { e.preventDefault(); copiarSel(true); }
      else if (ctrl && e.key.toLowerCase() === 'v' && prancheta) { e.preventDefault(); setModo('colar'); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && q) { e.preventDefault(); mudar((b) => apagar(b, q)); }
      else if (e.key === 'Escape') { setSel(undefined); if (modo === 'colar') setModo('selecionar'); }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });

  const contagem = new Map<string, number>();
  for (const v of pd.celulas) if (v) contagem.set(v, (contagem.get(v) ?? 0) + 1);
  // Células na proporção do ponto: o desenho fica como vai ficar tricotado.
  const prop = g ? g.ptsPorCm / g.carrPorCm : 0.7;
  // Cabe na largura do cartão; o zoom aumenta (e aí rola para os lados).
  const T = Math.max(8, Math.min(40 * zoom, Math.floor(((larg - 30) / pd.colunas) * zoom)));
  const H = Math.max(6, T * prop);
  const cm = (pts: number, carr: number) => (g ? `${fmt(pts / g.ptsPorCm)} × ${fmt(carr / g.carrPorCm)} cm` : '');
  const fimArraste = () => { arraste.current = null; cabecalho.current = null; };

  return (
    <section className="cartao editor-padrao">
      <div className="painel-selecao__topo">
        <label className="campo editor-padrao__nome">
          <span className="sr-only">Nome do padrão</span>
          <input type="text" value={pd.nome} onChange={(e) => set({ nome: e.target.value })}
            onBlur={(e) => { if (!e.target.value.trim()) set({ nome: 'Padrão' }); }} />
        </label>
        <span className="linha-botoes">
          <button type="button" className="botao botao--pequeno" onClick={ed.desfazer} disabled={!ed.podeDesfazer}>↶ Desfazer</button>
          <button type="button" className="botao botao--pequeno" onClick={ed.refazer} disabled={!ed.podeRefazer}>↷ Refazer</button>
          <button type="button" className="botao botao--pequeno" onClick={() => {
            const novo = { ...pd, id: novoId(), nome: `${pd.nome} (cópia)` };
            atualizar((x) => ({ ...x, padroes: [...(x.padroes ?? []), novo] }));
            avisar('Padrão duplicado');
          }}>Duplicar</button>
          <button type="button" className="botao botao--pequeno botao--perigo" onClick={() => {
            const usado = (m.pecas ?? []).some((p) => p.zonas.some((z) => z.padrao?.id === pd.id));
            if (!confirm(usado ? `“${pd.nome}” está aplicado em peças. Apagar o padrão e essas áreas?` : `Apagar “${pd.nome}”?`)) return;
            atualizar((x) => ({
              ...x,
              padroes: x.padroes?.filter((y) => y.id !== pd.id),
              pecas: x.pecas?.map((p) => ({ ...p, zonas: p.zonas.filter((z) => z.padrao?.id !== pd.id) })),
            }));
            onApagar();
          }}>Apagar</button>
        </span>
      </div>

      <p className="editor-padrao__medidas">
        <strong>{pd.colunas} pts × {pd.linhas} carr</strong>
        {g && <> = {cm(pd.colunas, pd.linhas)}</>}
        {' · '}{[...contagem.values()].reduce((a, b) => a + b, 0)} pontos pintados
      </p>

      <div className="escolha escolha--segmentado editor-padrao__modos" role="radiogroup" aria-label="Ferramenta">
        <div className="escolha__opcoes">
        {([['pintar', '✎ Pintar'], ['selecionar', '▭ Selecionar'], ['colar', '⎘ Colar']] as const).map(([k, t]) => (
          <button key={k} type="button" role="radio" aria-checked={modo === k} disabled={k === 'colar' && !prancheta}
            className={`escolha__opcao${modo === k ? ' is-ativa' : ''}`} onClick={() => setModo(k)}>{t}</button>
        ))}
        </div>
      </div>

      {modo === 'pintar' && (
        tintas.length === 0 ? (
          <p className="descricao">Crie uma cor ou um ponto fantasia mais abaixo para desenhar.</p>
        ) : (
          <div className="linha-botoes" role="radiogroup" aria-label="Pintar com">
            {tintas.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={tinta === f.id}
                className={`botao botao--pequeno botao--ponto${tinta === f.id ? ' is-ativo' : ''}`} onClick={() => setTinta(f.id)}>
                <span className="legenda__cel" style={{ background: f.cor, color: '#fff' }}>{f.simbolo}</span>{f.nome}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={tinta === ''} className={`botao botao--pequeno${tinta === '' ? ' is-ativo' : ''}`}
              onClick={() => setTinta('')}>Apagar (fundo)</button>
          </div>
        )
      )}
      {modo === 'selecionar' && (
        <p className="descricao">Arraste no desenho para selecionar um pedaço, ou toque no número de uma coluna ou linha (arraste nos números para pegar várias).</p>
      )}
      {modo === 'colar' && prancheta && (
        <div className="editor-padrao__prancheta">
          <p className="descricao">Toque onde vai ficar o canto de cima, à esquerda, da cópia ({prancheta.colunas} × {prancheta.linhas}). Se passar da borda, o desenho cresce.</p>
          <div className="linha-botoes">
            <button type="button" className="botao botao--pequeno" onClick={() => setPrancheta(espelharH(prancheta))}>Virar a cópia ↔</button>
            <button type="button" className="botao botao--pequeno" onClick={() => setPrancheta(espelharV(prancheta))}>Virar a cópia ↕</button>
            <label className="checkbox">
              <input type="checkbox" checked={transparente} onChange={(e) => setTransparente(e.target.checked)} />
              <span>O fundo da cópia não apaga o que já está desenhado</span>
            </label>
          </div>
        </div>
      )}

      <div className="editor-padrao__imagem">
        <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setImg(URL.createObjectURL(f));
          e.target.value = '';
        }} />
        {!img ? (
          <button type="button" className="botao botao--pequeno" onClick={() => arquivo.current?.click()}>Usar uma imagem de fundo</button>
        ) : (
          <>
            <label className="campo editor-padrao__opacidade">
              <span className="campo__rotulo">Imagem: {Math.round(opacidade * 100)}%</span>
              <input type="range" min={0.1} max={1} step={0.05} value={opacidade} onChange={(e) => setOpacidade(Number(e.target.value))} />
            </label>
            <label className="campo">
              <span className="campo__rotulo">Encaixe</span>
              <select className="campo__select" value={ajuste} onChange={(e) => setAjuste(e.target.value as typeof ajuste)}>
                <option value="cover">Preencher (corta as sobras)</option>
                <option value="contain">Caber inteira</option>
                <option value="fill">Esticar</option>
              </select>
            </label>
            <button type="button" className="botao botao--pequeno" onClick={() => arquivo.current?.click()}>Trocar imagem</button>
            <button type="button" className="botao botao--pequeno" onClick={() => setImg(undefined)}>Tirar imagem</button>
          </>
        )}
      </div>
      {img && <p className="campo__dica">A imagem fica só nesta tela, para você desenhar por cima: não é salva nem enviada.</p>}

      <div className="linha-botoes editor-padrao__zoom" aria-label="Zoom">
        <button type="button" className="botao botao--pequeno" aria-label="Diminuir o zoom" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z / 1.5))}>−</button>
        <span>{zoom === 1 ? 'Cabe na tela' : `Zoom ${Math.round(zoom * 100)}%`}</span>
        <button type="button" className="botao botao--pequeno" aria-label="Aumentar o zoom" disabled={zoom >= 5} onClick={() => setZoom((z) => Math.min(5, z * 1.5))}>+</button>
      </div>
      <div ref={rolagem} className="editor-padrao__rolagem" onPointerUp={fimArraste} onPointerLeave={fimArraste}>
        <div className={`editor-padrao__grade editor-padrao__grade--${modo}`} role="grid" aria-label={`Desenho de ${pd.nome}`}
          style={{ gridTemplateColumns: `26px repeat(${pd.colunas}, ${T}px)`, gridTemplateRows: `20px repeat(${pd.linhas}, ${H}px)` }}>
          <span className="editor-padrao__canto" />
          {Array.from({ length: pd.colunas }, (_, x) => (
            <button key={`c${x}`} type="button" className={`editor-padrao__num${q && x >= q.c0 && x <= q.c1 && q.r0 === 0 && q.r1 === pd.linhas - 1 ? ' is-sel' : ''}`}
              aria-label={`Selecionar coluna ${x + 1}`} style={{ gridColumn: x + 2, gridRow: 1 }}
              onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); cabecalho.current = { tipo: 'col', de: x }; selColunas(x, x); }}
              onPointerEnter={() => { const c = cabecalho.current; if (c?.tipo === 'col') selColunas(Math.min(c.de, x), Math.max(c.de, x)); }}>
              {(x + 1) % 5 === 0 || x === 0 || T >= 22 ? x + 1 : ''}
            </button>
          ))}
          {Array.from({ length: pd.linhas }, (_, y) => (
            <button key={`l${y}`} type="button" className={`editor-padrao__num${q && y >= q.r0 && y <= q.r1 && q.c0 === 0 && q.c1 === pd.colunas - 1 ? ' is-sel' : ''}`}
              aria-label={`Selecionar linha ${y + 1}`} style={{ gridColumn: 1, gridRow: y + 2 }}
              onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); cabecalho.current = { tipo: 'lin', de: y }; selLinhas(y, y); }}
              onPointerEnter={() => { const c = cabecalho.current; if (c?.tipo === 'lin') selLinhas(Math.min(c.de, y), Math.max(c.de, y)); }}>
              {(y + 1) % 5 === 0 || y === 0 || H >= 18 ? y + 1 : ''}
            </button>
          ))}
          {img && <img className="editor-padrao__fundo" src={img} alt="" style={{ opacity: opacidade, objectFit: ajuste, gridColumn: `2 / span ${pd.colunas}`, gridRow: `2 / span ${pd.linhas}` }} />}
          {pd.celulas.map((v, i) => {
            const x = i % pd.colunas;
            const y = Math.floor(i / pd.colunas);
            const info = v ? infoPonto(m, v) : undefined;
            return (
              <button key={i} type="button" tabIndex={-1}
                className={`editor-padrao__cel${img ? ' editor-padrao__cel--imagem' : ''}${dentro(x, y) ? ' is-sel' : ''}`}
                aria-label={`Ponto ${x + 1}, carreira ${y + 1}${info ? `: ${info.nome}` : ''}`}
                style={{ gridColumn: x + 2, gridRow: y + 2, ...(info ? { background: info.cor } : {}) }}
                onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); aoTocar(x, y); }}
                onPointerEnter={() => aoPassar(x, y)} />
            );
          })}
        </div>
      </div>
      {q && (
        <div className="editor-padrao__sel" aria-label="Seleção">
          <p className="descricao">
            Seleção: {q.c1 - q.c0 + 1} × {q.r1 - q.r0 + 1} (colunas {q.c0 + 1}–{q.c1 + 1}, linhas {q.r0 + 1}–{q.r1 + 1})
            <button type="button" className="link" onClick={() => setSel(undefined)}>Limpar seleção</button>
          </p>
          <div className="linha-botoes">
            <button type="button" className="botao botao--pequeno" onClick={() => copiarSel()}>Copiar</button>
            <button type="button" className="botao botao--pequeno" onClick={() => copiarSel(true)}>Recortar</button>
            <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => espelharSel(b, q, 'h'))}>Espelhar ↔</button>
            <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => espelharSel(b, q, 'v'))}>Espelhar ↕</button>
            <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => apagar(b, q))}>Apagar o desenho</button>
          </div>
          <div className="linha-botoes">
            <button type="button" className="botao botao--pequeno botao--perigo" disabled={q.c1 - q.c0 + 1 >= pd.colunas}
              onClick={() => { mudar((b) => excluirColunas(b, q.c0, q.c1)); setSel(undefined); }}>
              Excluir {q.c0 === q.c1 ? `coluna ${q.c0 + 1}` : `colunas ${q.c0 + 1}–${q.c1 + 1}`}
            </button>
            <button type="button" className="botao botao--pequeno botao--perigo" disabled={q.r1 - q.r0 + 1 >= pd.linhas}
              onClick={() => { mudar((b) => excluirLinhas(b, q.r0, q.r1)); setSel(undefined); }}>
              Excluir {q.r0 === q.r1 ? `linha ${q.r0 + 1}` : `linhas ${q.r0 + 1}–${q.r1 + 1}`}
            </button>
            <button type="button" className="botao botao--pequeno" onClick={() => { mudar((b) => inserirColunas(b, q.c0)); setSel({ ...q, c0: q.c0 + 1, c1: q.c1 + 1 }); }}>+ Coluna antes</button>
            <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => inserirColunas(b, q.c1 + 1))}>+ Coluna depois</button>
            <button type="button" className="botao botao--pequeno" onClick={() => { mudar((b) => inserirLinhas(b, q.r0)); setSel({ ...q, r0: q.r0 + 1, r1: q.r1 + 1 }); }}>+ Linha acima</button>
            <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => inserirLinhas(b, q.r1 + 1))}>+ Linha abaixo</button>
          </div>
        </div>
      )}
      {contagem.size > 0 && (
        <ul className="legenda">
          {[...contagem].map(([id, n]) => {
            const i = infoPonto(m, id);
            return <li key={id}><span className="legenda__cel" style={{ background: i.cor, color: '#fff' }}>{i.simbolo}</span>{i.nome}: {n} pts</li>;
          })}
        </ul>
      )}
      <p className="campo__dica">
        {modo === 'pintar' ? 'Toque ou arraste para pintar; tocar de novo com a mesma cor apaga. ' : ''}
        No computador: Ctrl+C copia, Ctrl+X recorta, Ctrl+V cola, Delete apaga a seleção. As células têm a proporção do ponto da sua amostra.
      </p>

      <fieldset className="ajuste">
        <legend className="campo__rotulo">Tamanho do desenho</legend>
        <div className="selecao-campos">
          <CampoNumero rotulo="Pontos" inteiro min={1} valor={pd.colunas} onChange={(v) => v && mudar((b) => redimensionar(b, v, b.linhas, ancora))} />
          <CampoNumero rotulo="Carreiras" inteiro min={1} valor={pd.linhas} onChange={(v) => v && mudar((b) => redimensionar(b, b.colunas, v, ancora))} />
          <label className="campo">
            <span className="campo__rotulo">Ao mudar, manter o desenho</span>
            <select className="campo__select" value={`${ancora.x}-${ancora.y}`} onChange={(e) => {
              const [x, y] = e.target.value.split('-') as [Ancora['x'], Ancora['y']];
              setAncora({ x, y });
            }}>
              <option value="centro-centro">no centro (corta ou acrescenta dos dois lados)</option>
              <option value="esq-cima">em cima, à esquerda</option>
              <option value="dir-cima">em cima, à direita</option>
              <option value="esq-baixo">embaixo, à esquerda</option>
              <option value="dir-baixo">embaixo, à direita</option>
            </select>
          </label>
        </div>
        <p className="campo__dica">Para tirar uma coluna ou linha do meio, toque no número dela no desenho e use Excluir.</p>
        <div className="linha-botoes">
          <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => aparar(b))}>Cortar o fundo que sobra em volta</button>
          <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => espelharSel(b, { c0: 0, c1: b.colunas - 1, r0: 0, r1: b.linhas - 1 }, 'h'))}>Espelhar tudo ↔</button>
          <button type="button" className="botao botao--pequeno" onClick={() => mudar((b) => espelharSel(b, { c0: 0, c1: b.colunas - 1, r0: 0, r1: b.linhas - 1 }, 'v'))}>Espelhar tudo ↕</button>
          <button type="button" className="botao botao--pequeno" onClick={() => { if (confirm('Limpar o desenho?')) set({ celulas: pd.celulas.map(() => '') }); }}>Limpar desenho</button>
        </div>
      </fieldset>
    </section>
  );
}

/** Padrões dos outros projetos da conta, para trazer uma cópia (com as cores/pontos que usam). */
function DeOutrosProjetos({ modelo: m, atualizar, avisar, onUsar }: {
  modelo: ModeloReceita; atualizar: Atualizar; avisar: (t: string) => void; onUsar: (id: string) => void;
}) {
  const [outros, setOutros] = useState<{ modelo: ModeloReceita; pd: Padrao }[]>();
  useEffect(() => {
    let vivo = true;
    (async () => {
      const lista = await repositorio.listar();
      const r: { modelo: ModeloReceita; pd: Padrao }[] = [];
      for (const x of lista) {
        if (x.id === m.id) continue;
        const o = await repositorio.obter(x.id).catch(() => undefined);
        for (const pd of o?.padroes ?? []) r.push({ modelo: o!, pd });
      }
      if (vivo) setOutros(r);
    })().catch(() => vivo && setOutros([]));
    return () => { vivo = false; };
  }, [m.id]);
  if (!outros?.length) return null;

  function usar(origem: ModeloReceita, pd: Padrao) {
    let novoPd: Padrao | undefined;
    atualizar((x) => {
      // Cores/pontos usados: aproveita os deste projeto com o mesmo nome, senão traz uma cópia.
      const fantasias = [...(x.fantasias ?? [])];
      const mapa = new Map<string, string>();
      for (const id of new Set(pd.celulas.filter(Boolean))) {
        const f = origem.fantasias?.find((y) => y.id === id);
        if (!f) continue;
        const igual = fantasias.find((y) => y.nome.trim().toLowerCase() === f.nome.trim().toLowerCase());
        if (igual) mapa.set(id, igual.id);
        else { const n: Fantasia = { ...f, id: novoId() }; fantasias.push(n); mapa.set(id, n.id); }
      }
      novoPd = { ...pd, id: novoId(), celulas: pd.celulas.map((v) => (v ? mapa.get(v) ?? '' : '')) };
      return { ...x, fantasias, padroes: [...(x.padroes ?? []), novoPd] };
    });
    if (novoPd) onUsar(novoPd.id);
    avisar(`${pd.nome} trazido de “${origem.nome}”`);
  }

  return (
    <section className="cartao">
      <h2>Padrões dos seus outros projetos</h2>
      <p className="descricao">Traga uma cópia para este projeto, junto com as cores e pontos que ele usa. O original não muda.</p>
      <ul className="lista-padroes">
        {outros.map(({ modelo: o, pd }) => (
          <li key={`${o.id}-${pd.id}`}>
            <div className="lista-padroes__abrir">
              <MiniPadrao modelo={o} pd={pd} />
              <span>
                <strong>{pd.nome}</strong>
                <small>{pd.colunas} pts × {pd.linhas} carr · de “{o.nome}”</small>
                <button type="button" className="botao botao--pequeno" onClick={() => usar(o, pd)}>Usar neste projeto</button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
