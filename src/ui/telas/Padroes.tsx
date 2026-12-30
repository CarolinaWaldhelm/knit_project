import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { areaDoCarimbo, centralizarPadrao, compilarPeca, gaugeDaPeca, infoPonto, zonaAtual } from '../../core/livre.ts';
import type { Fantasia, ModeloReceita, Padrao, Peca, ZonaPonto } from '../../core/modelo.ts';
import { Grade, margensGrade } from '../componentes/Grade.tsx';
import { useLargura } from './PecaEditor.tsx';
import {
  aparar, apagar, colar, copiar, espelharH, espelharSel, espelharV, excluirColunas, excluirLinhas, inserirColunas, inserirLinhas,
  MAX_PADRAO, moverSel, normalizar, redimensionar, type Bloco, type Sel,
} from '../../core/padrao.ts';
import { novoId, repositorio } from '../../storage/indexeddb.ts';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import type { useModelo } from '../useModelo.ts';
import { Fantasias } from './Pecas.tsx';
import { Contorno } from '../componentes/Contorno.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { lerGaleria } from '../galeria.ts';
import { hrefRota } from '../rotas.ts';

type Editor = ReturnType<typeof useModelo>;
type Atualizar = Editor['atualizar'];
const MAX = MAX_PADRAO;

function useGauge(m: ModeloReceita) {
  return useMemo(() => gaugeDaPeca(m, { id: '', nome: '', vista: 'outra', direcao: 'baixo_para_cima', emRedondo: false, carreiras: [], arrematar: false, zonas: [] }), [m]);
}

/** Miniatura do padrão (células na proporção do ponto). */
export function MiniPadrao({ modelo: m, pd, largura = 72, alturaMax }: { modelo: ModeloReceita; pd: Padrao; largura?: number; alturaMax?: number }) {
  const g = useGauge(m);
  const prop = g ? g.ptsPorCm / g.carrPorCm : 0.7;
  let t = largura / Math.max(1, pd.colunas);
  if (alturaMax && pd.linhas * t * prop > alturaMax) t = alturaMax / (pd.linhas * prop);
  largura = t * pd.colunas;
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

/** Na galeria: amostra só para converter cm em pontos ao criar um padrão. */
export function AmostraReferencia({ modelo: m, atualizar }: { modelo: ModeloReceita; atualizar: Atualizar }) {
  const a = m.amostras[0];
  const set = (k: 'pontos' | 'carreiras', v?: number) =>
    atualizar((x) => ({ ...x, amostras: x.amostras.map((y, i) => (i === 0 ? { ...y, larguraCm: 10, alturaCm: 10, [k]: v ?? 0 } : y)) }));
  return (
    <fieldset className="ajuste">
      <legend className="campo__rotulo">Amostra de referência (opcional)</legend>
      <p className="campo__dica">Para criar a padronagem em cm. As padronagens ficam guardadas em pontos e carreiras, e servem para qualquer projeto.</p>
      <div className="grade-2">
        <CampoNumero rotulo="Pontos em 10 cm" min={1} valor={a?.pontos || undefined} onChange={(v) => set('pontos', v)} />
        <CampoNumero rotulo="Carreiras em 10 cm" min={1} valor={a?.carreiras || undefined} onChange={(v) => set('carreiras', v)} />
      </div>
    </fieldset>
  );
}

/** Traz uma cópia de um padrão (com as cores/pontos que ele usa) para o projeto. */
export function copiarPadraoPara(x: ModeloReceita, origem: ModeloReceita, pd: Padrao): { modelo: ModeloReceita; id: string } {
  const fantasias = [...(x.fantasias ?? [])];
  const mapa = new Map<string, string>();
  for (const id of new Set(pd.celulas.filter(Boolean))) {
    const f = origem.fantasias?.find((y) => y.id === id);
    if (!f) continue;
    const igual = fantasias.find((y) => y.nome.trim().toLowerCase() === f.nome.trim().toLowerCase());
    if (igual) mapa.set(id, igual.id);
    else { const n: Fantasia = { ...f, id: novoId() }; fantasias.push(n); mapa.set(id, n.id); }
  }
  const novo: Padrao = { ...pd, id: novoId(), origemId: pd.id, celulas: pd.celulas.map((v) => (v ? mapa.get(v) ?? '' : '')) };
  return { modelo: { ...x, fantasias, padroes: [...(x.padroes ?? []), novo] }, id: novo.id };
}

/** Aba Padronagens do projeto: escolher a peça e ajustar uma padronagem dentro dela. */
export function PadroesDoProjeto({ modelo: m, ed, avisar, pecaId }: { modelo: ModeloReceita; ed: Editor; avisar: (t: string) => void; pecaId?: string }) {
  const pecas = m.pecas ?? [];
  const peca = pecas.find((p) => p.id === pecaId);
  if (!peca) {
    return (
      <div className="setup">
        <section className="cartao">
          <h2>Em qual peça?</h2>
          <ul className="pecas-padrao">
            {pecas.map((p) => {
              const nomes = [...new Set(p.zonas.filter((z) => z.padrao).map((z) => m.padroes?.find((x) => x.id === z.padrao!.id)?.nome).filter(Boolean))];
              return (
                <li key={p.id}>
                  <a className="pecas-padrao__item" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'padroes', pecaId: p.id })}>
                    <strong>{p.nome}</strong>
                    <small>{nomes.length ? nomes.join(', ') : 'sem padronagem'}</small>
                    <span aria-hidden="true">›</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    );
  }
  return <PadronagemNaPeca key={peca.id} modelo={m} peca={peca} ed={ed} avisar={avisar} />;
}

type Ferramenta = 'colar' | 'apagar' | 'rolar';
type Cel = { col: number; n: number };

const DICA: Record<Ferramenta, string> = {
  colar: 'Toque na peça para colar o desenho. Arraste um desenho para mudar de lugar.',
  apagar: 'Passe o dedo nos pontos que não devem ter desenho.',
  rolar: 'Arraste para andar pela peça.',
};

function PadronagemNaPeca({ modelo: m, peca, ed, avisar }: { modelo: ModeloReceita; peca: Peca; ed: Editor; avisar: (t: string) => void }) {
  const [galeria, setGaleria] = useState<ModeloReceita>();
  useEffect(() => { void lerGaleria().then(setGaleria); }, []);
  const caixa = useRef<HTMLDivElement>(null);
  const largura = useLargura(caixa);
  const [alturaTela] = useState(() => (typeof window === 'undefined' ? 700 : Math.max(screen.height, window.innerHeight) * 0.6));
  const [tam, setTam] = useState<number>();
  const [ferramenta, setFerramenta] = useState<Ferramenta>('colar');
  const [chave, setChave] = useState<string>();
  const [espPts, setEspPts] = useState<number | undefined>(4);
  const [espCarr, setEspCarr] = useState<number | undefined>(4);
  const [selId, setSelId] = useState<string>();
  const gesto = useRef<{ id?: string; ancora?: Cel; inicio: Cel; juntar: string } | undefined>(undefined);
  const comp = useMemo(() => compilarPeca(m, peca), [m, peca]);
  const N = comp.linhas.length;
  const sobe = peca.direcao === 'baixo_para_cima';

  // Padronagens que a pessoa criou (galeria); a cópia no projeto é usada se já existir.
  const doProjeto = m.padroes ?? [];
  const opcoes = [
    ...(galeria?.padroes ?? []).map((g) => {
      const copia = doProjeto.find((x) => x.origemId === g.id);
      return { chave: g.id, pd: copia ?? g, modelo: copia ? m : galeria!, original: g, daGaleria: true };
    }),
    ...doProjeto.filter((x) => !(galeria?.padroes ?? []).some((g) => g.id === x.origemId))
      .map((x) => ({ chave: x.id, pd: x, modelo: m, original: x, daGaleria: false })),
  ];
  const op = opcoes.find((o) => o.chave === chave) ?? opcoes[0];

  /** A padronagem escolhida dentro do projeto (copia da galeria na primeira vez). */
  function noProjeto(x: ModeloReceita): { modelo: ModeloReceita; id: string } {
    if (!op.daGaleria) return { modelo: x, id: op.original.id };
    const ja = x.padroes?.find((y) => y.origemId === op.original.id);
    return ja ? { modelo: x, id: ja.id } : copiarPadraoPara(x, galeria!, op.original);
  }
  const comZonas = (x: ModeloReceita, f: (zs: ZonaPonto[]) => ZonaPonto[]): ModeloReceita =>
    ({ ...x, pecas: x.pecas?.map((q) => (q.id === peca.id ? { ...q, zonas: f(q.zonas) } : q)) });
  /** Zona de um desenho colado, com a área guardada também (para a receita em texto). */
  function carimbo(pd: Padrao, id: string, ancora: Cel): ZonaPonto {
    const a = areaDoCarimbo(pd, ancora, comp.colunas, N, peca.direcao);
    return {
      id, ponto: '', carreiras: { de: a?.cde ?? 1, ate: a?.cate ?? 1 }, colunas: { de: a?.de ?? 0, ate: a?.ate ?? 0 },
      ref: { colunas: comp.colunas, carreiras: N }, padrao: { id: pd.id, espacoPts: 0, espacoCarr: 0, alternar: false, ancora },
    };
  }
  const dentro = (z: ZonaPonto, c: Cel) => {
    if (z.apagar || !z.padrao) return false;
    const pd = m.padroes?.find((x) => x.id === z.padrao!.id);
    const a = z.padrao.ancora ? pd && areaDoCarimbo(pd, z.padrao.ancora, comp.colunas, N, peca.direcao) : zonaAtual(z, comp.colunas, N);
    return !!a && c.n >= a.cde && c.n <= a.cate && c.col >= a.de && c.col <= a.ate;
  };

  function toque(fase: 'inicio' | 'meio' | 'fim', c: Cel) {
    if (fase === 'fim') { gesto.current = undefined; return; }
    if (ferramenta === 'colar') {
      if (fase === 'inicio') {
        const alvo = [...peca.zonas].reverse().find((z) => z.padrao?.ancora && dentro(z, c));
        if (alvo) { setSelId(alvo.id); gesto.current = { id: alvo.id, ancora: alvo.padrao!.ancora, inicio: c, juntar: `mover-${novoId()}` }; return; }
        if (!op) return;
        const id = novoId();
        ed.atualizar((x) => {
          const r = noProjeto(x);
          const pd = r.modelo.padroes!.find((y) => y.id === r.id)!;
          const ancora = { col: c.col - Math.floor(pd.colunas / 2), n: sobe ? c.n + Math.floor(pd.linhas / 2) : c.n - Math.floor(pd.linhas / 2) };
          gesto.current = { id, ancora, inicio: c, juntar: `colar-${id}` };
          setSelId(id);
          return comZonas(r.modelo, (zs) => [...zs, carimbo(pd, id, ancora)]);
        });
        return;
      }
      const gs = gesto.current;
      if (!gs?.id || !gs.ancora) return;
      const ancora = { col: gs.ancora.col + c.col - gs.inicio.col, n: gs.ancora.n + c.n - gs.inicio.n };
      ed.atualizar((x) => comZonas(x, (zs) => zs.map((z) => {
        if (z.id !== gs.id || !z.padrao) return z;
        const pd = x.padroes?.find((y) => y.id === z.padrao!.id);
        return pd ? carimbo(pd, z.id, ancora) : z;
      })), gs.juntar);
      return;
    }
    if (ferramenta === 'apagar') {
      if (fase === 'inicio') gesto.current = { inicio: c, juntar: `apagar-${novoId()}` };
      if (c.col < 0 || c.col >= comp.colunas || c.n < 1 || c.n > N) return;
      const zs = peca.zonas;
      const ja = zs.some((z) => z.apagar && z.carreiras.de === c.n && z.colunas.de === c.col);
      if (ja || !zs.some((z) => dentro(z, c))) return;
      ed.atualizar((x) => comZonas(x, (zz) => [...zz, {
        id: novoId(), ponto: '', apagar: true, carreiras: { de: c.n, ate: c.n }, colunas: { de: c.col, ate: c.col },
        ref: { colunas: comp.colunas, carreiras: N },
      }]), gesto.current?.juntar);
    }
  }

  // Desenho selecionado: setas movem de 1 em 1.
  const sel = peca.zonas.find((z) => z.id === selId && z.padrao?.ancora);
  const selPd = sel && m.padroes?.find((x) => x.id === sel.padrao!.id);
  const selArea = sel && selPd ? areaDoCarimbo(selPd, sel.padrao!.ancora!, comp.colunas, N, peca.direcao) : undefined;
  function moverSel(dc: number, paraCima: number) {
    if (!sel || !selPd) return;
    const a = sel.padrao!.ancora!;
    const ancora = { col: a.col + dc, n: a.n + (sobe ? paraCima : -paraCima) };
    ed.atualizar((x) => comZonas(x, (zs) => zs.map((z) => (z.id === sel.id ? carimbo(selPd, z.id, ancora) : z))), `setas-${sel.id}`);
  }

  /** Cola uma cópia do desenho selecionado no próximo quadrado de 10 × 10 (na mesma posição dentro dele). */
  function proximoQuadrado() {
    if (!sel || !selPd) return;
    const a = sel.padrao!.ancora!;
    const passoX = Math.max(10, Math.ceil(selPd.colunas / 10) * 10);
    const passoY = Math.max(10, Math.ceil(selPd.linhas / 10) * 10);
    let ancora = { col: a.col + passoX, n: a.n };
    if (ancora.col + selPd.colunas > comp.colunas) {
      // Acabou a fileira: volta para o primeiro quadrado e desce uma fileira de quadrados.
      ancora = { col: ((a.col % passoX) + passoX) % passoX, n: sobe ? a.n - passoY : a.n + passoY };
    }
    const fim = sobe ? ancora.n - selPd.linhas + 1 < 1 : ancora.n + selPd.linhas - 1 > N;
    if (fim) { avisar('Chegou ao fim da peça'); return; }
    const id = novoId();
    ed.atualizar((x) => comZonas(x, (zs) => [...zs, carimbo(selPd, id, ancora)]));
    setSelId(id);
  }

  function preencher() {
    if (!op) return;
    // Pula a barra (primeiro trecho em sanfona), se houver.
    const barra = peca.carreiras.length > 1 && peca.carreiras[0].ponto.startsWith('sanfona') ? peca.carreiras[0].vezes : 0;
    const de = Math.min(N, barra + 1);
    ed.atualizar((x) => {
      const r = noProjeto(x);
      const pd = r.modelo.padroes!.find((y) => y.id === r.id)!;
      const pos = centralizarPadrao(pd, espPts ?? 0, espCarr ?? 0, comp.colunas, N - de + 1);
      return comZonas(r.modelo, (zs) => [...zs, {
        id: novoId(), ponto: '', carreiras: { de, ate: N }, colunas: { de: 0, ate: comp.colunas - 1 },
        ref: { colunas: comp.colunas, carreiras: N },
        padrao: { id: pd.id, espacoPts: espPts ?? 0, espacoCarr: espCarr ?? 0, alternar: false, ...pos },
      }]);
    });
    avisar(`${op.pd.nome} em toda a peça`);
  }

  const M = margensGrade(false);
  const caber = Math.max(1, Math.min(16, Math.floor(10 * Math.min((largura - 30 - M.esq - M.dir) / Math.max(1, comp.colunas),
    (alturaTela - M.topo - M.baixo) / Math.max(1, N))) / 10));
  const T = tam ?? caber;
  const temPadrao = peca.zonas.some((z) => z.padrao || z.apagar);

  return (
    <div className="setup" ref={caixa}>
      <a href={hrefRota({ tela: 'modelo', id: m.id, passo: 'padroes' })}>‹ Todas as peças</a>
      <section className="cartao">
        <h2>{peca.nome}</h2>
        {opcoes.length === 0 ? (
          <p className="descricao">Você ainda não criou nenhuma padronagem. <a href="#/padroes">Criar padronagem</a></p>
        ) : (
          <>
            <div className="escolher-padrao" role="radiogroup" aria-label="Padronagem">
              {opcoes.map((o) => (
                <button key={o.chave} type="button" role="radio" aria-checked={o === op}
                  className={`escolher-padrao__item${o === op ? ' is-ativo' : ''}`}
                  onClick={() => { setChave(o.chave); setFerramenta('colar'); }}>
                  <MiniPadrao modelo={o.modelo} pd={o.pd} largura={56} alturaMax={56} />
                  <span>{o.pd.nome}</span>
                </button>
              ))}
            </div>
            <div className="ferramentas-padrao">
              <div className="segmentos" role="group" aria-label="Ferramenta">
                {(['colar', 'apagar', 'rolar'] as const).map((f) => (
                  <button key={f} type="button" aria-pressed={ferramenta === f} className={ferramenta === f ? 'is-ativo' : ''}
                    onClick={() => setFerramenta(f)}>{f === 'colar' ? 'Colar' : f === 'apagar' ? 'Apagar' : '✋ Rolar'}</button>
                ))}
              </div>
              <span className="linha-botoes">
                <button type="button" className="botao botao--pequeno" aria-label="Diminuir" onClick={() => setTam(Math.max(1, T <= 4 ? T - 1 : T - 2))}>−</button>
                <button type="button" className="botao botao--pequeno" aria-label="Aumentar" onClick={() => setTam(Math.min(36, T < 4 ? Math.floor(T) + 1 : T + 2))}>+</button>
                <button type="button" className="botao botao--pequeno" onClick={ed.desfazer} disabled={!ed.podeDesfazer}>↶ Desfazer</button>
                <button type="button" className="botao botao--pequeno" onClick={ed.refazer} disabled={!ed.podeRefazer}>↷ Refazer</button>
              </span>
            </div>
            <p className="campo__dica">{DICA[ferramenta]}</p>
          </>
        )}
        {selArea && ferramenta === 'colar' && (
          <div className="setas-padrao" role="group" aria-label="Mover o desenho selecionado">
            <span className="campo__dica">Desenho selecionado: coluna {sel!.padrao!.ancora!.col + 1}, carreira {sel!.padrao!.ancora!.n}</span>
            <span className="linha-botoes">
              <button type="button" className="botao botao--pequeno" aria-label="Mover para a esquerda" onClick={() => moverSel(-1, 0)}>←</button>
              <button type="button" className="botao botao--pequeno" aria-label="Mover para cima" onClick={() => moverSel(0, 1)}>↑</button>
              <button type="button" className="botao botao--pequeno" aria-label="Mover para baixo" onClick={() => moverSel(0, -1)}>↓</button>
              <button type="button" className="botao botao--pequeno" aria-label="Mover para a direita" onClick={() => moverSel(1, 0)}>→</button>
              <button type="button" className="botao botao--pequeno" onClick={proximoQuadrado}>+ Próximo quadrado</button>
              <button type="button" className="botao botao--pequeno botao--perigo" aria-label="Tirar este desenho" onClick={() => {
                ed.atualizar((x) => comZonas(x, (zs) => zs.filter((z) => z.id !== sel!.id))); setSelId(undefined);
              }}>✕</button>
            </span>
          </div>
        )}
        <Grade modelo={m} c={comp} tamanho={T} contorno={ferramenta === 'colar' ? selArea : undefined} onPonteiro={opcoes.length && ferramenta !== 'rolar' ? toque : undefined} />
        {opcoes.length > 0 && (
          <div className="preencher-padrao">
            <CampoNumero rotulo="Espaço entre eles" unidade="pts" inteiro min={0} valor={espPts} onChange={setEspPts} />
            <CampoNumero rotulo="Entre fileiras" unidade="carr" inteiro min={0} valor={espCarr} onChange={setEspCarr} />
            <button type="button" className="botao" onClick={preencher}>Preencher a peça</button>
          </div>
        )}
        {temPadrao && (
          <button type="button" className="link link--perigo" onClick={() => {
            if (!confirm(`Tirar todas as padronagens de ${peca.nome}?`)) return;
            ed.atualizar((x) => comZonas(x, (zs) => zs.filter((z) => !z.padrao && !z.apagar)));
          }}>Tirar todas as padronagens desta peça</button>
        )}
      </section>
    </div>
  );
}

type Modo = 'pintar' | 'selecionar' | 'colar';
type Ancora = Parameters<typeof redimensionar>[3];

export function EditorPadrao({ modelo: m, pd, ed, avisar, onApagar, prancheta, setPrancheta }: {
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
  const arraste = useRef<{ tipo: 'pintar'; valor: string; chave: string; x: number; y: number } | { tipo: 'sel'; x: number; y: number }
    | { tipo: 'mover'; x: number; y: number; base: Padrao; sel: Sel; chave: string } | null>(null);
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
    } else if (modo === 'selecionar' && q && dentro(x, y)) {
      // Tocar dentro da seleção e arrastar: leva o desenho junto.
      arraste.current = { tipo: 'mover', x, y, base: pd, sel: q, chave: `mover-${Date.now()}` };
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
    else if (a.tipo === 'mover') {
      const m2 = moverSel(a.base, a.sel, x - a.x, y - a.y);
      mudar(() => ({ ...a.base, ...m2.bloco }), a.chave);
      setSel(m2.sel);
    }
    else setSel({ c0: a.x, c1: x, r0: a.y, r1: y });
  }
  /** Setas: move a seleção 1 ponto ou 1 carreira. */
  const moverUm = (dx: number, dy: number) => {
    if (!q) return;
    const m2 = moverSel(pd, q, dx, dy);
    mudar((b) => ({ ...b, ...m2.bloco }));
    setSel(m2.sel);
  };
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
      else if (q && e.key.startsWith('Arrow')) {
        e.preventDefault();
        moverUm(e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
      }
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
          <span className="sr-only">Nome da padronagem</span>
          <input type="text" value={pd.nome} onChange={(e) => set({ nome: e.target.value })}
            onBlur={(e) => { if (!e.target.value.trim()) set({ nome: 'Padronagem' }); }} />
        </label>
        <span className="linha-botoes">
          <button type="button" className="botao botao--pequeno" onClick={() => { setSel(undefined); ed.desfazer(); }} disabled={!ed.podeDesfazer}>↶ Desfazer</button>
          <button type="button" className="botao botao--pequeno" onClick={() => { setSel(undefined); ed.refazer(); }} disabled={!ed.podeRefazer}>↷ Refazer</button>
          <button type="button" className="botao botao--pequeno" onClick={() => {
            const novo = { ...pd, id: novoId(), nome: `${pd.nome} (cópia)` };
            atualizar((x) => ({ ...x, padroes: [...(x.padroes ?? []), novo] }));
            avisar('Padronagem duplicada');
          }}>Duplicar</button>
          <button type="button" className="botao botao--pequeno botao--perigo" onClick={() => {
            const usado = (m.pecas ?? []).some((p) => p.zonas.some((z) => z.padrao?.id === pd.id));
            if (!confirm(usado ? `“${pd.nome}” está aplicado em peças. Apagar a padronagem e essas áreas?` : `Apagar “${pd.nome}”?`)) return;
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
        <p className="descricao">Arraste no desenho para selecionar um pedaço, ou toque no número de uma coluna ou linha (arraste nos números para pegar várias). Depois, toque <strong>dentro da seleção e arraste</strong> para levar o desenho para outro lugar.</p>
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
          <div className="linha-botoes editor-padrao__setas" aria-label="Mover a seleção">
            <span className="campo__rotulo">Mover:</span>
            <button type="button" className="botao botao--pequeno" aria-label="Mover para a esquerda" onClick={() => moverUm(-1, 0)}>←</button>
            <button type="button" className="botao botao--pequeno" aria-label="Mover para cima" onClick={() => moverUm(0, -1)}>↑</button>
            <button type="button" className="botao botao--pequeno" aria-label="Mover para baixo" onClick={() => moverUm(0, 1)}>↓</button>
            <button type="button" className="botao botao--pequeno" aria-label="Mover para a direita" onClick={() => moverUm(1, 0)}>→</button>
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
        No computador: Ctrl+C copia, Ctrl+X recorta, Ctrl+V cola, Delete apaga a seleção e as setas do teclado movem a seleção. As células têm a proporção do ponto da sua amostra.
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
