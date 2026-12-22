import { useMemo, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { compilarPeca, infoPonto, PONTOS_LIVRE, pontoBase, textoEvento, zonaAtual, type BlocoCompilado, type PecaCompilada } from '../../core/livre.ts';
import type { BlocoPeca, LadoForma, ModeloReceita, Peca, PontoLivre } from '../../core/modelo.ts';
import { novoId } from '../../storage/indexeddb.ts';
import { Avisos } from '../componentes/Avisos.tsx';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { Grade, LegendaGrade, type Selecao } from '../componentes/Grade.tsx';
import { hrefRota } from '../rotas.ts';
import type { useModelo } from '../useModelo.ts';
import { NOME_VISTA } from './Pecas.tsx';

type Editor = ReturnType<typeof useModelo>;
type Onde = LadoForma | 'distribuido';

const ONDE: { valor: Onde; texto: string }[] = [
  { valor: 'bordas', texto: 'Nas duas bordas' },
  { valor: 'esquerda', texto: 'Borda esquerda' },
  { valor: 'direita', texto: 'Borda direita' },
  { valor: 'distribuido', texto: 'Distribuído' },
];

function CampoPonto({ rotulo, valor, opcoes, onChange }: { rotulo: string; valor: PontoLivre; opcoes: { id: string; nome: string }[]; onChange: (p: PontoLivre) => void }) {
  return (
    <label className="campo">
      <span className="campo__rotulo">{rotulo}</span>
      <select className="campo__select" value={valor} onChange={(e) => onChange(e.target.value)}>
        {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        {!opcoes.some((o) => o.id === valor) && <option value={valor}>{valor}</option>}
      </select>
    </label>
  );
}

const TITULO: Record<BlocoPeca['tipo'], string> = {
  montar: 'Montagem', trecho: 'Trecho reto', forma: 'Aumentar ou diminuir até', arrematar: 'Arrematar',
};

function BlocoEditor({ b, bc, g, opcoes, onChange, onMover, onRemover, podeSubir, podeDescer }: {
  b: BlocoPeca; bc?: BlocoCompilado; g?: PecaCompilada['gauge']; opcoes: { id: string; nome: string }[];
  onChange: (b: BlocoPeca) => void; onMover: (d: -1 | 1) => void; onRemover: () => void; podeSubir: boolean; podeDescer: boolean;
}) {
  const faixa = bc && (b.tipo === 'montar' ? 'carreira 0' : b.tipo === 'arrematar' ? `depois da carreira ${bc.de}` : `carreiras ${bc.de}–${bc.ate}`);
  return (
    <li className={`bloco bloco--${b.tipo}`}>
      <div className="bloco__topo">
        <strong>{TITULO[b.tipo]}</strong>
        {faixa && <span className="bloco__faixa">{faixa}</span>}
        <span className="bloco__acoes">
          <button type="button" className="icone" aria-label="Subir bloco" disabled={!podeSubir} onClick={() => onMover(-1)}>↑</button>
          <button type="button" className="icone" aria-label="Descer bloco" disabled={!podeDescer} onClick={() => onMover(1)}>↓</button>
          <button type="button" className="icone icone--perigo" aria-label={`Remover bloco ${TITULO[b.tipo]}`} onClick={onRemover}>✕</button>
        </span>
      </div>
      {b.tipo === 'montar' && (
        <CampoNumero rotulo="Largura" unidade="cm" min={0.5} valor={b.larguraCm} onChange={(v) => v && onChange({ ...b, larguraCm: v })} />
      )}
      {b.tipo === 'trecho' && (
        <div className="grade-2">
          <CampoNumero rotulo="Altura" unidade="cm" min={0.1} valor={b.alturaCm} onChange={(v) => v && onChange({ ...b, alturaCm: v })} />
          <CampoPonto rotulo="Ponto" valor={b.ponto} opcoes={opcoes} onChange={(ponto) => onChange({ ...b, ponto })} />
        </div>
      )}
      {b.tipo === 'forma' && (
        <>
          <div className="grade-2">
            <CampoNumero rotulo="Largura final" unidade="cm" min={0.5} valor={b.larguraFinalCm} onChange={(v) => v && onChange({ ...b, larguraFinalCm: v })} />
            <CampoNumero rotulo="Ao longo de" unidade="cm" min={0.1} valor={b.alturaCm} onChange={(v) => v && onChange({ ...b, alturaCm: v })} />
          </div>
          <div className="grade-2">
            <label className="campo">
              <span className="campo__rotulo">Onde</span>
              <select className="campo__select" value={b.onde} onChange={(e) => onChange({ ...b, onde: e.target.value as LadoForma })}>
                {ONDE.filter((o) => o.valor !== 'distribuido').map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
              </select>
            </label>
            <CampoPonto rotulo="Ponto" valor={b.ponto} opcoes={opcoes} onChange={(ponto) => onChange({ ...b, ponto })} />
          </div>
        </>
      )}
      {bc && g && <p className="bloco__resultado">{b.tipo === 'arrematar' ? `Arrematar os ${bc.pontosInicio} pts.` : bc.texto}</p>}
    </li>
  );
}

export function PecaEditor({ modelo: m, pecaId, ed, avisar }: { modelo: ModeloReceita; pecaId: string; ed: Editor; avisar: (t: string) => void }) {
  const peca = m.pecas?.find((p) => p.id === pecaId);
  const c = useMemo(() => (peca ? compilarPeca(m, peca) : undefined), [m, peca]);
  const toque = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const [tam, setTam] = useState<number>();
  const [sel, setSel] = useState<Selecao>();
  const [selecionar, setSelecionar] = useState(!toque);
  const [delta, setDelta] = useState<{ tipo: 'diminuir' | 'aumentar'; pts: number; onde?: Onde }>({ tipo: 'diminuir', pts: 2 });

  if (!peca || !c) {
    return (
      <div className="setup">
        <p className="aviso aviso--erro">Peça não encontrada.</p>
        <a className="botao" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas' })}>Voltar para as peças</a>
      </div>
    );
  }

  const larguraTela = typeof window === 'undefined' ? 700 : window.innerWidth >= 1000 ? window.innerWidth - 480 : window.innerWidth - 40;
  const tamAuto = Math.max(4, Math.min(20, Math.floor((larguraTela - 60) / Math.max(1, c.colunas))));
  const T = tam ?? tamAuto;

  const setPeca = (f: (p: Peca) => Peca) =>
    ed.atualizar((x) => ({ ...x, pecas: x.pecas?.map((p) => (p.id === pecaId ? f(p) : p)) }));
  const opcoesTrecho = [...PONTOS_LIVRE[m.tecnica], ...(m.fantasias ?? []).map((f) => ({ id: f.id, nome: f.nome }))];
  const opcoesZona = [...PONTOS_LIVRE[m.tecnica].filter((p) => p.zona), ...(m.fantasias ?? []).map((f) => ({ id: f.id, nome: f.nome }))];

  const mover = (i: number, d: -1 | 1) => setPeca((p) => {
    const b = [...p.blocos];
    [b[i], b[i + d]] = [b[i + d], b[i]];
    return { ...p, blocos: b };
  });
  const adicionar = (tipo: 'trecho' | 'forma' | 'arrematar') => setPeca((p) => {
    const ultimoPonto = [...p.blocos].reverse().find((b): b is Extract<BlocoPeca, { ponto: string }> => 'ponto' in b)?.ponto ?? pontoBase(m.tecnica);
    const largura = c.linhas.length ? c.linhas[c.linhas.length - 1].depois / (c.gauge?.ptsPorCm ?? 1) : 40;
    const novo: BlocoPeca = tipo === 'trecho' ? { id: novoId(), tipo, alturaCm: 10, ponto: ultimoPonto }
      : tipo === 'forma' ? { id: novoId(), tipo, alturaCm: 10, larguraFinalCm: Math.round(largura * 0.9), onde: 'bordas', ponto: ultimoPonto }
      : { id: novoId(), tipo };
    const arremate = p.blocos.findIndex((b) => b.tipo === 'arrematar');
    const blocos = [...p.blocos];
    if (tipo !== 'arrematar' && arremate >= 0) blocos.splice(arremate, 0, novo);
    else blocos.push(novo);
    return { ...p, blocos };
  });

  // Seleção → ponto, aumento/diminuição.
  const linhaSel = sel ? c.linhas[sel.r0 - 1] : undefined;
  const ondeSugerido: Onde = (() => {
    if (!sel || !linhaSel) return 'bordas';
    const esq = sel.c0 <= linhaSel.esq;
    const dir = sel.c1 >= linhaSel.esq + linhaSel.depois - 1;
    return esq && dir ? 'distribuido' : esq ? 'esquerda' : dir ? 'direita' : 'distribuido';
  })();
  const onde = delta.onde ?? ondeSugerido;

  function aplicarPonto(ponto: PontoLivre) {
    if (!sel) return;
    setPeca((p) => ({
      ...p,
      zonas: [...p.zonas, { id: novoId(), ponto, carreiras: { de: sel.r0, ate: sel.r1 }, colunas: { de: sel.c0, ate: sel.c1 },
        ref: { colunas: c!.colunas, carreiras: c!.linhas.length } }],
    }));
    avisar(`${infoPonto(m, ponto).nome} aplicado`);
  }
  function limparZonas() {
    if (!sel) return;
    const toca = (z: Peca['zonas'][number]) => {
      const a = zonaAtual(z, c!.colunas, c!.linhas.length);
      return !(a.ate < sel.c0 || a.de > sel.c1 || a.cate < sel.r0 || a.cde > sel.r1);
    };
    const n = peca!.zonas.filter(toca).length;
    if (!n) { avisar('Nenhuma área aplicada nessa seleção'); return; }
    setPeca((p) => ({ ...p, zonas: p.zonas.filter((z) => !toca(z)) }));
    avisar(`${n} área(s) removida(s)`);
  }
  function marcarAjuste() {
    if (!sel || !delta.pts) return;
    const d = (delta.tipo === 'diminuir' ? -1 : 1) * delta.pts;
    setPeca((p) => ({ ...p, ajustes: [...p.ajustes, { id: novoId(), carreira: sel.r0, delta: d, onde }] }));
    avisar(`${delta.tipo === 'diminuir' ? 'Diminuição marcada' : 'Aumento marcado'} na carreira ${sel.r0}`);
  }
  const setSelCampo = (k: keyof Selecao, v?: number) => {
    if (!sel || v === undefined) return;
    const s = { ...sel, [k]: k.startsWith('c') ? v - 1 : v };
    const n = c.linhas.length;
    setSel({
      c0: Math.max(0, Math.min(s.c0, s.c1)), c1: Math.min(c.colunas - 1, Math.max(s.c0, s.c1)),
      r0: Math.max(1, Math.min(s.r0, s.r1)), r1: Math.min(n, Math.max(s.r0, s.r1)),
    });
  };

  return (
    <div className="editor-peca">
      <div className="editor-peca__lado">
        <div className="editor-peca__nav">
          <a href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas' })}>‹ Todas as peças</a>
          <span className="linha-botoes">
            <button type="button" className="botao botao--pequeno" onClick={ed.desfazer} disabled={!ed.podeDesfazer}>↶ Desfazer</button>
            <button type="button" className="botao botao--pequeno" onClick={ed.refazer} disabled={!ed.podeRefazer}>↷ Refazer</button>
          </span>
        </div>

        <section className="cartao">
          <label className="campo">
            <span className="campo__rotulo">Nome da peça</span>
            <input type="text" value={peca.nome} onChange={(e) => setPeca((p) => ({ ...p, nome: e.target.value }))}
              onBlur={(e) => { if (!e.target.value.trim()) setPeca((p) => ({ ...p, nome: 'Peça' })); }} />
          </label>
          <Escolha rotulo="Vista no esquema" valor={peca.vista}
            opcoes={(Object.keys(NOME_VISTA) as Peca['vista'][]).map((v) => ({ valor: v, texto: NOME_VISTA[v] }))}
            onChange={(vista) => setPeca((p) => ({ ...p, vista }))} />
          <Escolha rotulo="Direção" estilo="segmentado" valor={peca.direcao}
            opcoes={[{ valor: 'baixo_para_cima', texto: 'De baixo para cima' }, { valor: 'cima_para_baixo', texto: 'De cima para baixo' }]}
            onChange={(direcao) => setPeca((p) => ({ ...p, direcao }))} />
          <Escolha rotulo="Como é feita" estilo="segmentado" valor={peca.emRedondo ? 'redondo' : 'plano'}
            opcoes={[{ valor: 'plano', texto: 'No plano (vai e volta)' }, { valor: 'redondo', texto: 'Em redondo' }]}
            onChange={(v) => setPeca((p) => ({ ...p, emRedondo: v === 'redondo' }))} />
          {c.gauge && (
            <p className="descricao">
              Amostra: {fmt(c.gauge.pts10)} pts e {fmt(c.gauge.carr10)} carr em 10 cm.
              {!peca.emRedondo && ' No plano, cada trecho fica com número par de carreiras.'}
            </p>
          )}
        </section>

        <section className="cartao">
          <h2>Blocos, na ordem em que se tricota</h2>
          <ol className="blocos">
            {peca.blocos.map((b, i) => (
              <BlocoEditor key={b.id} b={b} bc={c.blocos.find((x) => x.blocoId === b.id)} g={c.gauge} opcoes={opcoesTrecho}
                podeSubir={i > 1 && b.tipo !== 'montar'} podeDescer={i > 0 && i < peca.blocos.length - 1}
                onChange={(nb) => setPeca((p) => ({ ...p, blocos: p.blocos.map((x) => (x.id === b.id ? nb : x)) }))}
                onMover={(d) => mover(i, d)}
                onRemover={() => setPeca((p) => ({ ...p, blocos: p.blocos.filter((x) => x.id !== b.id) }))} />
            ))}
          </ol>
          <div className="linha-botoes">
            {!peca.blocos.length && (
              <button type="button" className="botao" onClick={() => setPeca((p) => ({ ...p, blocos: [{ id: novoId(), tipo: 'montar', larguraCm: 40 }] }))}>+ Montagem</button>
            )}
            <button type="button" className="botao" onClick={() => adicionar('trecho')}>+ Trecho reto</button>
            <button type="button" className="botao" onClick={() => adicionar('forma')}>+ Aumentar/diminuir</button>
            {!peca.blocos.some((b) => b.tipo === 'arrematar') && <button type="button" className="botao" onClick={() => adicionar('arrematar')}>+ Arrematar</button>}
          </div>
        </section>
        <Avisos avisos={c.avisos} />
      </div>

      <div className="editor-peca__grade">
        <section className="cartao">
          <div className="grade-ferramentas">
            <h2>Grade <span className="descricao">pelo lado direito · {c.linhas.length} carr</span></h2>
            <div className="linha-botoes">
              <button type="button" className="botao botao--pequeno" aria-label="Diminuir zoom" onClick={() => setTam(Math.max(3, T - 2))}>−</button>
              <button type="button" className="botao botao--pequeno" aria-label="Aumentar zoom" onClick={() => setTam(Math.min(36, T + 2))}>+</button>
              <button type="button" className="botao botao--pequeno" onClick={() => setTam(undefined)}>Caber</button>
              <button type="button" className={`botao botao--pequeno${selecionar ? ' is-ativo' : ''}`} aria-pressed={selecionar}
                onClick={() => setSelecionar(!selecionar)}>{selecionar ? '▭ Selecionando' : '✋ Rolando'}</button>
            </div>
          </div>
          <p className="descricao">
            {selecionar ? 'Arraste na grade para selecionar pontos e carreiras.' : 'Toque em "Rolando" para passar a selecionar na grade.'}
          </p>
          <Grade modelo={m} c={c} tamanho={T} selecao={sel} onSelecao={setSel} selecionar={selecionar} />
          <LegendaGrade modelo={m} c={c} />
        </section>

        {sel && linhaSel && (
          <section className="cartao painel-selecao" aria-label="Seleção">
            <div className="painel-selecao__topo">
              <h2>Seleção</h2>
              <button type="button" className="link" onClick={() => setSel(undefined)}>Limpar seleção</button>
            </div>
            <div className="selecao-campos">
              <CampoNumero rotulo="Carreira de" inteiro min={1} valor={sel.r0} onChange={(v) => setSelCampo('r0', v)} />
              <CampoNumero rotulo="até" inteiro min={1} valor={sel.r1} onChange={(v) => setSelCampo('r1', v)} />
              <CampoNumero rotulo="Coluna de" inteiro min={1} valor={sel.c0 + 1} onChange={(v) => setSelCampo('c0', v)} />
              <CampoNumero rotulo="até" inteiro min={1} valor={sel.c1 + 1} onChange={(v) => setSelCampo('c1', v)} />
            </div>
            <p className="descricao">{sel.c1 - sel.c0 + 1} pts × {sel.r1 - sel.r0 + 1} carr. A carreira {sel.r0} tem {linhaSel.depois} pts.</p>

            <div>
              <p className="campo__rotulo">Aplicar ponto</p>
              <div className="linha-botoes">
                {opcoesZona.map((o) => {
                  const i = infoPonto(m, o.id);
                  return (
                    <button key={o.id} type="button" className="botao botao--pequeno botao--ponto" onClick={() => aplicarPonto(o.id)}>
                      <span className="legenda__cel" style={i.cor ? { background: i.cor, color: '#fff' } : undefined}>{i.simbolo}</span>{o.nome}
                    </button>
                  );
                })}
                <button type="button" className="botao botao--pequeno" onClick={limparZonas}>Voltar ao ponto do trecho</button>
              </div>
            </div>

            <fieldset className="ajuste">
              <legend className="campo__rotulo">Aumentar ou diminuir na carreira {sel.r0}</legend>
              <Escolha rotulo="Tipo" ocultarRotulo estilo="segmentado" valor={delta.tipo}
                opcoes={[{ valor: 'diminuir', texto: 'Diminuir' }, { valor: 'aumentar', texto: 'Aumentar' }]}
                onChange={(tipo) => setDelta({ ...delta, tipo })} />
              <div className="grade-2">
                <CampoNumero rotulo="Pontos (total)" inteiro min={1} valor={delta.pts} onChange={(pts) => pts && setDelta({ ...delta, pts })}
                  dica={onde === 'bordas' ? 'Metade em cada borda.' : undefined} />
                <label className="campo">
                  <span className="campo__rotulo">Onde</span>
                  <select className="campo__select" value={onde} onChange={(e) => setDelta({ ...delta, onde: e.target.value as Onde })}>
                    {ONDE.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                  </select>
                </label>
              </div>
              <button type="button" className="botao botao--primario" onClick={marcarAjuste}>
                Marcar: {textoEvento({ tipo: delta.tipo === 'diminuir' ? 'diminuicao' : 'aumento', pontos: delta.pts, onde })}
              </button>
            </fieldset>
          </section>
        )}

        {(peca.zonas.length > 0 || peca.ajustes.length > 0) && (
          <section className="cartao">
            <h2>Marcado na grade</h2>
            <ul className="marcacoes">
              {[...peca.ajustes].sort((a, b) => a.carreira - b.carreira).map((a) => (
                <li key={a.id}>
                  <span>Carreira {a.carreira}: {textoEvento({ tipo: a.delta > 0 ? 'aumento' : 'diminuicao', pontos: Math.abs(a.delta), onde: a.onde })}</span>
                  <button type="button" className="icone icone--perigo" aria-label={`Remover marcação da carreira ${a.carreira}`}
                    onClick={() => setPeca((p) => ({ ...p, ajustes: p.ajustes.filter((x) => x.id !== a.id) }))}>✕</button>
                </li>
              ))}
              {peca.zonas.map((z) => {
                const a = zonaAtual(z, c.colunas, c.linhas.length);
                const i = infoPonto(m, z.ponto);
                return (
                  <li key={z.id}>
                    <span>
                      <span className="legenda__cel" style={i.cor ? { background: i.cor, color: '#fff' } : undefined}>{i.simbolo}</span>
                      {i.nome}: carreiras {a.cde}–{a.cate}, colunas {a.de + 1}–{a.ate + 1}
                    </span>
                    <span className="bloco__acoes">
                      <button type="button" className="link" onClick={() => { setSel({ c0: a.de, c1: a.ate, r0: a.cde, r1: Math.min(a.cate, c.linhas.length) }); setSelecionar(true); }}>Selecionar</button>
                      <button type="button" className="icone icone--perigo" aria-label={`Remover área de ${i.nome}`}
                        onClick={() => setPeca((p) => ({ ...p, zonas: p.zonas.filter((x) => x.id !== z.id) }))}>✕</button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
