import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { compilarPeca, gaugeDaPeca, infoPonto } from '../../core/livre.ts';
import type { Fantasia, ModeloReceita, Padrao, ZonaPonto } from '../../core/modelo.ts';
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

/** Criar e desenhar padrões (a galeria usa esta tela; o projeto também, para editar um desenho). */
export function Padroes({ modelo: m, ed, avisar, galeria }: { modelo: ModeloReceita; ed: Editor; avisar: (t: string) => void; galeria?: boolean }) {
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
        <h2>{galeria ? 'Seus padrões' : 'Padrões'}</h2>
        <p className="descricao">
          {galeria
            ? 'Sempre que tiver uma ideia, crie aqui: desenhe o motivo ponto a ponto (bolinhas, corações, peixes) com as cores ou pontos fantasia abaixo. Depois, em qualquer projeto, na aba Padrões, é só trazer da galeria e aplicar numa peça.'
            : 'Desenhe um motivo ponto a ponto com as cores ou pontos fantasia abaixo.'}
        </p>
        {galeria && <AmostraReferencia modelo={m} atualizar={atualizar} />}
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
              <p className="descricao">{galeria ? 'Sem amostra de referência, informe direto em pontos e carreiras.' : 'Sem amostra no Setup, informe direto em pontos e carreiras.'}</p>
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

      {!galeria && <DeOutrosProjetos modelo={m} atualizar={atualizar} avisar={avisar} onUsar={setEditando} />}

      <Fantasias modelo={m} atualizar={atualizar} />
    </div>
  );
}


/** Na galeria: amostra só para converter cm em pontos ao criar um padrão. */
function AmostraReferencia({ modelo: m, atualizar }: { modelo: ModeloReceita; atualizar: Atualizar }) {
  const a = m.amostras[0];
  const set = (k: 'pontos' | 'carreiras', v?: number) =>
    atualizar((x) => ({ ...x, amostras: x.amostras.map((y, i) => (i === 0 ? { ...y, larguraCm: 10, alturaCm: 10, [k]: v ?? 0 } : y)) }));
  return (
    <fieldset className="ajuste">
      <legend className="campo__rotulo">Amostra de referência (opcional)</legend>
      <p className="campo__dica">Para criar o padrão em cm. Os padrões ficam guardados em pontos e carreiras, e servem para qualquer projeto.</p>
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

/** Aba Padrões do projeto: trazer da galeria e aplicar numa peça. */
export function PadroesDoProjeto({ modelo: m, ed, avisar }: { modelo: ModeloReceita; ed: Editor; avisar: (t: string) => void }) {
  const { atualizar } = ed;
  const lista = m.padroes ?? [];
  const [galeria, setGaleria] = useState<ModeloReceita>();
  const [editando, setEditando] = useState<string>();
  const [prancheta, setPrancheta] = useState<Bloco>();
  useEffect(() => { void lerGaleria().then(setGaleria); }, []);
  const daGaleria = (galeria?.padroes ?? []).filter((pd) => !lista.some((x) => x.origemId === pd.id));

  function trazer(pd: Padrao) {
    if (!galeria) return;
    let novoId_ = '';
    atualizar((x) => { const r = copiarPadraoPara(x, galeria, pd); novoId_ = r.id; return r.modelo; });
    avisar(`${pd.nome} trazido da galeria`);
    return novoId_;
  }

  const usos = (m.pecas ?? []).flatMap((p) => p.zonas.filter((z) => z.padrao).map((z) => ({ p, z })));
  const atual = lista.find((x) => x.id === editando);

  return (
    <div className="setup">
      <section className="cartao">
        <h2>Padrões deste projeto</h2>
        {lista.length === 0 ? (
          <p className="descricao">Nenhum padrão ainda. Traga um da sua galeria abaixo, ou <a href="#/galeria">crie um na galeria</a>.</p>
        ) : (
          <ul className="lista-padroes">
            {lista.map((pd) => (
              <li key={pd.id} className={pd.id === editando ? 'is-ativo' : ''}>
                <div className="lista-padroes__abrir">
                  <MiniPadrao modelo={m} pd={pd} />
                  <span>
                    <strong>{pd.nome}</strong>
                    <small>{pd.colunas} pts × {pd.linhas} carr</small>
                    <button type="button" className="link" onClick={() => setEditando(editando === pd.id ? undefined : pd.id)}>
                      {editando === pd.id ? 'Fechar desenho' : 'Ajustar desenho'}
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {atual && <EditorPadrao key={atual.id} modelo={m} pd={atual} ed={ed} avisar={avisar} prancheta={prancheta} setPrancheta={setPrancheta}
        onApagar={() => setEditando(undefined)} />}

      <AplicarNaPeca modelo={m} atualizar={atualizar} avisar={avisar} />

      {usos.length > 0 && (
        <section className="cartao">
          <h2>Onde os padrões estão aplicados</h2>
          <ul className="marcacoes">
            {usos.map(({ p, z }) => {
              const pd = lista.find((x) => x.id === z.padrao!.id);
              return (
                <li key={z.id}>
                  <span><strong>{pd?.nome ?? 'Padrão'}</strong> em {p.nome}: carreiras {z.carreiras.de}–{z.carreiras.ate}, colunas {z.colunas.de + 1}–{z.colunas.ate + 1}</span>
                  <a className="link" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas', pecaId: p.id })}>Ver na peça</a>
                  <button type="button" className="botao botao--pequeno botao--perigo" aria-label="Tirar o padrão desta área"
                    onClick={() => atualizar((x) => ({ ...x, pecas: x.pecas?.map((q) => (q.id === p.id ? { ...q, zonas: q.zonas.filter((y) => y.id !== z.id) } : q)) }))}>✕</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="cartao">
        <h2>Trazer da galeria</h2>
        <p className="descricao">Seus padrões ficam na <a href="#/galeria">galeria</a>, na tela inicial. Traga uma cópia para este projeto (com as cores que ele usa).</p>
        {!galeria || (galeria.padroes ?? []).length === 0 ? (
          <p className="descricao">A galeria ainda está vazia. <a href="#/galeria">Criar um padrão na galeria</a></p>
        ) : daGaleria.length === 0 ? (
          <p className="descricao">Todos os padrões da galeria já estão neste projeto.</p>
        ) : (
          <ul className="lista-padroes">
            {daGaleria.map((pd) => (
              <li key={pd.id}>
                <div className="lista-padroes__abrir">
                  <MiniPadrao modelo={galeria} pd={pd} />
                  <span>
                    <strong>{pd.nome}</strong>
                    <small>{pd.colunas} pts × {pd.linhas} carr</small>
                    <button type="button" className="botao botao--pequeno" onClick={() => trazer(pd)}>Usar neste projeto</button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DeOutrosProjetos modelo={m} atualizar={atualizar} avisar={avisar} onUsar={() => undefined} />
      <Fantasias modelo={m} atualizar={atualizar} />
    </div>
  );
}

/** Escolher padrão, peça e área, ver a prévia e aplicar. */
function AplicarNaPeca({ modelo: m, atualizar, avisar }: { modelo: ModeloReceita; atualizar: Atualizar; avisar: (t: string) => void }) {
  const lista = m.padroes ?? [];
  const pecas = m.pecas ?? [];
  const [pdId, setPdId] = useState<string>();
  const [pecaId, setPecaId] = useState<string>();
  const [area, setArea] = useState<'inteira' | 'semBarra' | 'carreiras'>('semBarra');
  const [de, setDe] = useState<number>();
  const [ate, setAte] = useState<number>();
  const [espPts, setEspPts] = useState<number | undefined>(4);
  const [espCarr, setEspCarr] = useState<number | undefined>(4);
  const [alternar, setAlternar] = useState(true);
  const pd = lista.find((x) => x.id === (pdId ?? lista[0]?.id));
  const peca = pecas.find((x) => x.id === (pecaId ?? pecas[0]?.id));
  const comp = useMemo(() => (peca ? compilarPeca(m, peca) : undefined), [m, peca]);
  if (!lista.length || !pecas.length || !pd || !peca || !comp) {
    return (
      <section className="cartao">
        <h2>Aplicar numa peça</h2>
        <p className="descricao">{!pecas.length ? 'Crie uma peça na aba Peças para aplicar um padrão.' : 'Traga um padrão da galeria (abaixo) para aplicar numa peça.'}</p>
      </section>
    );
  }
  const total = comp.linhas.length;
  // "Sem a barra": começa depois do primeiro grupo de carreiras (normalmente a barra).
  const fimBarra = peca.carreiras.length > 1 ? peca.carreiras[0].vezes : 0;
  const faixa = area === 'inteira' ? { de: 1, ate: total }
    : area === 'semBarra' ? { de: Math.min(total, fimBarra + 1), ate: total }
    : { de: Math.max(1, Math.min(total, de ?? 1)), ate: Math.max(1, Math.min(total, ate ?? total)) };
  const zona: ZonaPonto = {
    id: 'previa', ponto: '', carreiras: { de: Math.min(faixa.de, faixa.ate), ate: Math.max(faixa.de, faixa.ate) },
    colunas: { de: 0, ate: comp.colunas - 1 }, ref: { colunas: comp.colunas, carreiras: total },
    padrao: { id: pd.id, espacoPts: espPts ?? 0, espacoCarr: espCarr ?? 0, alternar },
  };
  const previa = compilarPeca(m, { ...peca, zonas: [...peca.zonas, zona] });
  const g = comp.gauge;
  const larg = Math.min(260, typeof window === 'undefined' ? 260 : window.innerWidth - 90);
  const escala = previa.larguraMaxCm && previa.alturaCm ? Math.min(larg / Math.max(previa.larguraMaxCm, 1), 300 / Math.max(previa.alturaCm, 1)) : 4;

  return (
    <section className="cartao aplicar-peca">
      <h2>Aplicar numa peça</h2>
      <div className="aplicar-peca__corpo">
        <div className="aplicar-peca__campos">
          <label className="campo">
            <span className="campo__rotulo">Padrão</span>
            <select className="campo__select" value={pd.id} onChange={(e) => setPdId(e.target.value)}>
              {lista.map((x) => <option key={x.id} value={x.id}>{x.nome} ({x.colunas} × {x.linhas})</option>)}
            </select>
          </label>
          <label className="campo">
            <span className="campo__rotulo">Peça</span>
            <select className="campo__select" value={peca.id} onChange={(e) => setPecaId(e.target.value)}>
              {pecas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
          </label>
          <Escolha rotulo="Onde" estilo="chips" valor={area} onChange={setArea} opcoes={[
            { valor: 'semBarra', texto: 'Tudo menos a barra' },
            { valor: 'inteira', texto: 'Peça inteira' },
            { valor: 'carreiras', texto: 'Escolher carreiras' },
          ]} />
          {area === 'carreiras' && (
            <div className="grade-2">
              <CampoNumero rotulo="Da carreira" inteiro min={1} valor={de ?? 1} onChange={setDe}
                dica={g ? `${fmt(((de ?? 1) - 1) / g.carrPorCm)} cm do início` : undefined} />
              <CampoNumero rotulo="Até a carreira" inteiro min={1} valor={ate ?? total} onChange={setAte}
                dica={g ? `${fmt((ate ?? total) / g.carrPorCm)} cm · a peça tem ${total}` : `a peça tem ${total}`} />
            </div>
          )}
          <div className="grade-2">
            <CampoNumero rotulo="Espaço entre eles" unidade="pts" inteiro min={0} valor={espPts} onChange={setEspPts} />
            <CampoNumero rotulo="Espaço entre fileiras" unidade="carr" inteiro min={0} valor={espCarr} onChange={setEspCarr} />
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={alternar} onChange={(e) => setAlternar(e.target.checked)} />
            <span>Alternado (cada fileira desencontrada da anterior)</span>
          </label>
          <p className="campo__dica">Para uma área de colunas específicas, selecione na grade da peça e use “Aplicar padrão na área”.</p>
          <button type="button" className="botao botao--primario" onClick={() => {
            atualizar((x) => ({ ...x, pecas: x.pecas?.map((q) => (q.id === peca.id ? { ...q, zonas: [...q.zonas, { ...zona, id: novoId() }] } : q)) }));
            avisar(`${pd.nome} aplicado em ${peca.nome}`);
          }}>Aplicar {pd.nome} em {peca.nome}</button>
        </div>
        <figure className="aplicar-peca__previa">
          {!g ? <p className="campo__dica">Preencha a amostra na aba Setup para ver a prévia.</p> : <svg width={(previa.larguraMaxCm || 10) * escala + 4} height={(previa.alturaCm || 10) * escala + 4} role="img" aria-label={`Prévia: ${peca.nome} com ${pd.nome}`}>
            <Contorno modelo={m} c={previa} escala={escala} cotas={false} x={2} y={2} />
          </svg>}
          <figcaption className="campo__dica">Prévia</figcaption>
        </figure>
      </div>
    </section>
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
          <span className="sr-only">Nome do padrão</span>
          <input type="text" value={pd.nome} onChange={(e) => set({ nome: e.target.value })}
            onBlur={(e) => { if (!e.target.value.trim()) set({ nome: 'Padrão' }); }} />
        </label>
        <span className="linha-botoes">
          <button type="button" className="botao botao--pequeno" onClick={() => { setSel(undefined); ed.desfazer(); }} disabled={!ed.podeDesfazer}>↶ Desfazer</button>
          <button type="button" className="botao botao--pequeno" onClick={() => { setSel(undefined); ed.refazer(); }} disabled={!ed.podeRefazer}>↷ Refazer</button>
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
        if (x.id === m.id || x.galeria) continue;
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
