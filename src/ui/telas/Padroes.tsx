import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { gaugeDaPeca, infoPonto } from '../../core/livre.ts';
import type { ModeloReceita, Padrao } from '../../core/modelo.ts';
import { novoId } from '../../storage/indexeddb.ts';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import type { useModelo } from '../useModelo.ts';
import { Fantasias } from './Pecas.tsx';

type Atualizar = ReturnType<typeof useModelo>['atualizar'];
const MAX = 80;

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

export function Padroes({ modelo: m, atualizar, avisar }: { modelo: ModeloReceita; atualizar: Atualizar; avisar: (t: string) => void }) {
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

      {atual && <EditorPadrao key={atual.id} modelo={m} pd={atual} atualizar={atualizar} avisar={avisar} onApagar={() => setEditando(undefined)} />}

      <Fantasias modelo={m} atualizar={atualizar} />
    </div>
  );
}

function EditorPadrao({ modelo: m, pd, atualizar, avisar, onApagar }: {
  modelo: ModeloReceita; pd: Padrao; atualizar: Atualizar; avisar: (t: string) => void; onApagar: () => void;
}) {
  const g = useGauge(m);
  const tintas = m.fantasias ?? [];
  const [tinta, setTinta] = useState<string>(tintas[0]?.id ?? '');
  const pintando = useRef<string | null>(null);
  // Imagem de referência: só na tela, nunca salva nem enviada.
  const [img, setImg] = useState<string>();
  const [opacidade, setOpacidade] = useState(0.6);
  const [ajuste, setAjuste] = useState<'contain' | 'cover' | 'fill'>('cover');
  const arquivo = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img); }, [img]);
  const set = (p: Partial<Padrao>) => atualizar((x) => ({ ...x, padroes: x.padroes?.map((y) => (y.id === pd.id ? { ...y, ...p } : y)) }));
  const pintar = (i: number, v: string) => {
    if (pd.celulas[i] === v) return;
    atualizar((x) => ({
      ...x,
      padroes: x.padroes?.map((y) => (y.id === pd.id ? { ...y, celulas: y.celulas.map((c, j) => (j === i ? v : c)) } : y)),
    }));
  };
  const redimensionar = (colunas: number, linhas: number) => {
    colunas = Math.max(1, Math.min(MAX, colunas));
    linhas = Math.max(1, Math.min(MAX, linhas));
    const celulas: string[] = [];
    for (let y = 0; y < linhas; y++) for (let x = 0; x < colunas; x++) celulas.push(x < pd.colunas && y < pd.linhas ? pd.celulas[y * pd.colunas + x] : '');
    set({ colunas, linhas, celulas });
  };
  const contagem = new Map<string, number>();
  for (const v of pd.celulas) if (v) contagem.set(v, (contagem.get(v) ?? 0) + 1);
  // Células na proporção do ponto: o desenho fica como vai ficar tricotado.
  const prop = g ? g.ptsPorCm / g.carrPorCm : 0.7;
  const larg = typeof window === 'undefined' ? 600 : Math.min(window.innerWidth - 80, 720);
  const T = Math.max(10, Math.min(36, Math.floor(larg / pd.colunas)));

  return (
    <section className="cartao editor-padrao">
      <div className="painel-selecao__topo">
        <label className="campo editor-padrao__nome">
          <span className="sr-only">Nome do padrão</span>
          <input type="text" value={pd.nome} onChange={(e) => set({ nome: e.target.value })}
            onBlur={(e) => { if (!e.target.value.trim()) set({ nome: 'Padrão' }); }} />
        </label>
        <span className="linha-botoes">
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
        {g && <> = {fmt(pd.colunas / g.ptsPorCm)} × {fmt(pd.linhas / g.carrPorCm)} cm</>}
        {' · '}{pd.colunas * pd.linhas} pontos no total, {[...contagem.values()].reduce((a, b) => a + b, 0)} pintados
      </p>
      {contagem.size > 0 && (
        <ul className="legenda">
          {[...contagem].map(([id, n]) => {
            const i = infoPonto(m, id);
            return <li key={id}><span className="legenda__cel" style={{ background: i.cor, color: '#fff' }}>{i.simbolo}</span>{i.nome}: {n} pts</li>;
          })}
        </ul>
      )}

      <div>
        <p className="campo__rotulo">Pintar com</p>
        {tintas.length === 0 ? (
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
        )}
      </div>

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

      <div className="editor-padrao__rolagem">
        <div className={`editor-padrao__grade${img ? ' editor-padrao__grade--com-imagem' : ''}`} role="grid" aria-label={`Desenho de ${pd.nome}`}
          style={{ gridTemplateColumns: `repeat(${pd.colunas}, ${T}px)`, gridAutoRows: `${Math.max(6, T * prop)}px` }}
          onPointerUp={() => { pintando.current = null; }} onPointerLeave={() => { pintando.current = null; }}>
          {img && <img className="editor-padrao__fundo" src={img} alt="" style={{ opacity: opacidade, objectFit: ajuste }} />}
          {pd.celulas.map((v, i) => {
            const info = v ? infoPonto(m, v) : undefined;
            return (
              <button key={i} type="button" className="editor-padrao__cel" tabIndex={-1}
                aria-label={`Ponto ${(i % pd.colunas) + 1}, carreira ${Math.floor(i / pd.colunas) + 1}${info ? `: ${info.nome}` : ''}`}
                style={info ? { background: info.cor } : undefined}
                onPointerDown={(e) => {
                  e.preventDefault();
                  (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
                  // Tocar numa célula da mesma tinta apaga; arrastar continua do mesmo jeito.
                  const v2 = v === tinta && tinta ? '' : tinta;
                  pintando.current = v2;
                  pintar(i, v2);
                }}
                onPointerEnter={() => { if (pintando.current !== null) pintar(i, pintando.current); }} />
            );
          })}
        </div>
      </div>
      <p className="campo__dica">Toque ou arraste para pintar. Tocar de novo com a mesma cor apaga. As células têm a proporção do ponto da sua amostra.</p>

      <div className="linha-botoes">
        <CampoNumero rotulo="Pontos" inteiro min={1} valor={pd.colunas} onChange={(v) => v && redimensionar(v, pd.linhas)} />
        <CampoNumero rotulo="Carreiras" inteiro min={1} valor={pd.linhas} onChange={(v) => v && redimensionar(pd.colunas, v)} />
        <button type="button" className="botao botao--pequeno" onClick={() => { if (confirm('Limpar o desenho?')) set({ celulas: pd.celulas.map(() => '') }); }}>Limpar desenho</button>
      </div>
    </section>
  );
}
