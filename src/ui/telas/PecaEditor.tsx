import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import {
  barraSanfona, compilarPeca, distribuirPosicoes, fatorDeitada, pontosDaFrente, infoPonto, lerPosicoes, montagemDaMetade, nomeZona, PONTOS_LIVRE, pontoBase, repeticoesNaArea, zonaAtual,
  type GrupoCompilado, type LinhaCompilada, type PecaCompilada,
} from '../../core/livre.ts';
import type { Fantasia, GrupoCarreiras, ModeloReceita, Peca, PontoLivre, VistaPeca, ZonaPonto } from '../../core/modelo.ts';
import { novoId } from '../../storage/indexeddb.ts';
import { Avisos } from '../componentes/Avisos.tsx';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { Grade, LegendaGrade, margensGrade, type Selecao } from '../componentes/Grade.tsx';
import { hrefRota } from '../rotas.ts';
import type { useModelo } from '../useModelo.ts';
import { vistaDaPeca } from './Pecas.tsx';
import { lerGaleria } from '../galeria.ts';
import { pontosDaGaleria } from './GaleriaPontos.tsx';

type Editor = ReturnType<typeof useModelo>;

/** Quantas linhas de carreiras aparecem de uma vez. */
const VISIVEIS = 5;


/** Campo de posições ("2, 9"): guarda o texto enquanto a pessoa digita. */
function CampoPosicoes({ rotulo, valor, onChange }: { rotulo: string; valor?: number[]; onChange: (v?: number[]) => void }) {
  const [texto, setTexto] = useState((valor ?? []).join(', '));
  useEffect(() => {
    if (lerPosicoes(texto).join(',') !== (valor ?? []).join(',')) setTexto((valor ?? []).join(', '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <input type="text" inputMode="numeric" aria-label={rotulo} value={texto} placeholder="—"
      onChange={(e) => { setTexto(e.target.value); const v = lerPosicoes(e.target.value); onChange(v.length ? v : undefined); }} />
  );
}

/** Cabeçalho da tabela de carreiras (no celular cada célula leva o próprio rótulo). */
function CabecalhoCarreiras() {
  return (
    <div className="tc__linha tc__cabecalho" aria-hidden="true">
      <span>Carreiras</span><span>Ponto</span><span>Largura (pts)</span>
      <span>Diminuição</span><span>Aumento</span><span>Termina com</span><span>Altura</span><span />
    </div>
  );
}

const OUTRA_BARRA = '__outra_barra';

function GrupoEditor({ g, gc, fimAnterior, c, opcoes, ladoUnico, onChange, onMover, onDuplicar, onRemover, onVer, podeSubir, podeDescer }: {
  g: GrupoCarreiras; gc?: GrupoCompilado; fimAnterior?: number; c: PecaCompilada; opcoes: { id: string; nome: string }[];
  ladoUnico?: string;
  onChange: (g: GrupoCarreiras) => void; onMover: (d: -1 | 1) => void; onDuplicar: () => void; onRemover: () => void; onVer: () => void;
  podeSubir: boolean; podeDescer: boolean;
}) {
  const gauge = c.gauge;
  const f = fatorDeitada(c);
  const cm = (pts: number) => (gauge ? `${fmt(pts / gauge.ptsPorCm)} cm` : '');
  const titulo = !gc ? 'Carreira' : gc.de === gc.ate ? `Carreira ${gc.de}` : `Carreiras ${gc.de}–${gc.ate}`;
  const difere = fimAnterior !== undefined && fimAnterior !== g.pontos;
  const redondo = c.peca.emRedondo;
  const ultima = gc ? c.linhas[gc.ate - 1] : undefined;
  return (
    <li className={`tc__grupo${difere ? ' tc__grupo--difere' : ''}`}>
      <div className="tc__linha">
        <span className="tc__faixa" data-rot="Carreiras">
          <span className="tc__de-ate">
            <button type="button" className="link" onClick={onVer} title="Ver na grade">{gc?.de ?? 1}</button>
            <span>a</span>
            <CampoNumero rotulo={`Até a carreira, ${titulo}`} ocultarRotulo inteiro min={gc?.de ?? 1} valor={gc ? gc.de + g.vezes - 1 : g.vezes}
              onChange={(v) => v && gc && v >= gc.de && onChange({ ...g, vezes: v - gc.de + 1 })} />
          </span>
          {fimAnterior === undefined ? <small>montagem</small> : ladoUnico ? <small>{ladoUnico}</small> : null}
        </span>
        <span className="tc__cel tc__ponto" data-rot="Ponto">
          <select className="campo__select" aria-label={`Ponto, ${titulo}`} value={g.ponto} onChange={(e) => {
            const v = e.target.value;
            if (v !== OUTRA_BARRA) { onChange({ ...g, ponto: v }); return; }
            // Barra com outra medida: ex. 6x6 ou 3x2 (meia x tricô).
            const r = window.prompt('Barra sanfona: quantos pontos em meia e quantos em tricô?\nEx.: 6x6 ou 3x2', '6x6');
            const x = r && /^\s*(\d{1,2})\s*[x×*]\s*(\d{1,2})\s*$/i.exec(r);
            if (x && barraSanfona(`sanfona_${Number(x[1])}x${Number(x[2])}`)) onChange({ ...g, ponto: `sanfona_${Number(x[1])}x${Number(x[2])}` });
            else if (r) window.alert('Não entendi. Escreva assim: 6x6 (meia x tricô).');
          }}>
            {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            {!opcoes.some((o) => o.id === g.ponto) && <option value={g.ponto}>{infoPonto({ tecnica: 'trico', fantasias: [] }, g.ponto).nome}</option>}
            {opcoes.some((o) => o.id === 'sanfona_1x1') && <option value={OUTRA_BARRA}>Outra barra…</option>}
          </select>
        </span>
        <span className="tc__cel" data-rot="Largura (pts)">
          <CampoNumero rotulo={`Largura em pontos, ${titulo}`} ocultarRotulo inteiro min={1} valor={g.pontos} onChange={(v) => v && onChange({ ...g, pontos: v })} />
        </span>
        <span className="tc__cel" data-rot="Diminuir">
          <CampoPosicoes rotulo={`Diminuir nos pontos, ${titulo}`} valor={g.diminuir} onChange={(diminuir) => onChange({ ...g, diminuir })} />
          {!!g.diminuir?.length && (
            <span className="tc__inclina" role="group" aria-label={`Inclinação das diminuições, ${titulo}`}>
              {([['auto', '⟋⟍', 'Automática: acompanha a borda'], ['esquerda', '⟍', 'Todas para a esquerda (2 juntos torcido)'], ['direita', '⟋', 'Todas para a direita (2 juntos)']] as const).map(([v, t, d]) => (
                <button key={v} type="button" title={d} aria-label={d} aria-pressed={(g.inclinacao ?? 'auto') === v}
                  onClick={() => onChange({ ...g, inclinacao: v === 'auto' ? undefined : v })}>{t}</button>
              ))}
            </span>
          )}
        </span>
        <span className="tc__cel" data-rot="Aumentar">
          <CampoPosicoes rotulo={`Aumentar depois dos pontos, ${titulo}`} valor={g.aumentar} onChange={(aumentar) => onChange({ ...g, aumentar })} />
        </span>
        <span className="tc__cel tc__res" data-rot="Termina com">
          {gc ? <><strong>{gc.pontosFim} pts</strong>{gauge && <small>{cm(gc.pontosFim)}{f < 1 ? ' de volta' : ''}</small>}
            {redondo && ultima?.frente !== undefined && <small title="frente + costas">{ultima.frente} + {ultima.depois - ultima.frente}</small>}</> : '—'}
        </span>
        <span className="tc__cel tc__res" data-rot="Altura">
          {gauge ? <><strong>{fmt(gc?.alturaAcumCm ?? 0)} cm</strong><small>+{fmt(g.vezes / gauge.carrPorCm)} cm</small></> : '—'}
        </span>
        <span className="tc__acoes">
          <button type="button" className="icone" aria-label={`Subir ${titulo}`} disabled={!podeSubir} onClick={() => onMover(-1)}>↑</button>
          <button type="button" className="icone" aria-label={`Descer ${titulo}`} disabled={!podeDescer} onClick={() => onMover(1)}>↓</button>
          <button type="button" className="icone" aria-label={`Duplicar ${titulo}`} title="Duplicar" onClick={onDuplicar}>⧉</button>
          <button type="button" className="icone icone--perigo" aria-label={`Remover ${titulo}`} onClick={onRemover}>✕</button>
        </span>
      </div>
      {difere && (
        <p className="tc__aviso">
          A carreira anterior termina com {fimAnterior} pts.
          <button type="button" className="link" onClick={() => onChange({ ...g, pontos: fimAnterior! })}>Usar {fimAnterior}</button>
        </p>
      )}
    </li>
  );
}

/** Repetir um padrão desenhado na área selecionada. */
function AplicarPadrao({ modelo: m, sel, onAplicar }: { modelo: ModeloReceita; sel: Selecao; onAplicar: (p: NonNullable<ZonaPonto['padrao']>) => void }) {
  const lista = m.padroes ?? [];
  const [id, setId] = useState(lista[0]?.id ?? '');
  const [espacoPts, setEspacoPts] = useState<number | undefined>(4);
  const [espacoCarr, setEspacoCarr] = useState<number | undefined>(4);
  const [alternar, setAlternar] = useState(true);
  const pd = lista.find((x) => x.id === id) ?? lista[0];
  if (!pd) {
    return (
      <p className="descricao">
        Para repetir um desenho (bolinhas, motivos de cor) nesta área, use a aba <a href={hrefRota({ tela: 'modelo', id: m.id, passo: 'padroes' })}>Padronagens</a>.
      </p>
    );
  }
  const zp = { id: pd.id, espacoPts: espacoPts ?? 0, espacoCarr: espacoCarr ?? 0, alternar };
  const reps = repeticoesNaArea(pd, zp, sel.c1 - sel.c0 + 1, sel.r1 - sel.r0 + 1);
  return (
    <fieldset className="ajuste">
      <legend className="campo__rotulo">Aplicar padronagem na área</legend>
      <div className="selecao-campos">
        <label className="campo">
          <span className="campo__rotulo">Padronagem</span>
          <select className="campo__select" value={pd.id} onChange={(e) => setId(e.target.value)}>
            {lista.map((x) => <option key={x.id} value={x.id}>{x.nome} ({x.colunas} × {x.linhas})</option>)}
          </select>
        </label>
        <CampoNumero rotulo="Espaço entre (pts)" inteiro min={0} valor={espacoPts} onChange={setEspacoPts} />
        <CampoNumero rotulo="Espaço entre (carr)" inteiro min={0} valor={espacoCarr} onChange={setEspacoCarr} />
        <label className="checkbox">
          <input type="checkbox" checked={alternar} onChange={(e) => setAlternar(e.target.checked)} />
          <span>Alternado (desencontrado)</span>
        </label>
      </div>
      <p className="campo__dica">
        Cada repetição ocupa {pd.colunas} pts × {pd.linhas} carr. Cabem {reps} {reps === 1 ? 'repetição inteira' : 'repetições inteiras'} na área selecionada.
      </p>
      <button type="button" className="botao botao--primario" onClick={() => onAplicar(zp)}>Aplicar {pd.nome}</button>
    </fieldset>
  );
}

/** Separa a carreira n do seu grupo (para mudar só ela). Devolve as carreiras novas e o id do grupo da carreira n. */
function separar(peca: Peca, c: PecaCompilada, n: number): { carreiras: GrupoCarreiras[]; id: string } | undefined {
  const i = c.grupos.findIndex((g) => n >= g.de && n <= g.ate);
  if (i < 0) return undefined;
  const gc = c.grupos[i];
  const g = peca.carreiras[i];
  if (gc.de === gc.ate) return { carreiras: peca.carreiras, id: g.id };
  const partes: GrupoCarreiras[] = [];
  if (n > gc.de) partes.push({ ...g, vezes: n - gc.de });
  const meio: GrupoCarreiras = { ...g, id: novoId(), vezes: 1, pontos: c.linhas[n - 1].antes };
  partes.push(meio);
  if (n < gc.ate) partes.push({ ...g, id: novoId(), vezes: gc.ate - n, pontos: c.linhas[n].antes });
  const carreiras = [...peca.carreiras];
  carreiras.splice(i, 1, ...partes);
  return { carreiras, id: meio.id };
}

/** Pontos no fim de um grupo (conta simples, sem as posições inválidas). */
function fimDoGrupo(g: GrupoCarreiras): number {
  return g.pontos + ((g.aumentar?.length ?? 0) - (g.diminuir?.length ?? 0)) * g.vezes;
}

/**
 * Depois de mudar carreiras, quem continuava da anterior (começava com os
 * pontos em que ela terminava) passa a começar com o fim novo.
 */
export function encadear(antes: GrupoCarreiras[], depois: GrupoCarreiras[]): GrupoCarreiras[] {
  const fimAntes = new Map<string, number>();
  for (const g of antes) fimAntes.set(g.id, fimDoGrupo(g));
  const out: GrupoCarreiras[] = [];
  for (let i = 0; i < depois.length; i++) {
    let g = depois[i];
    const ant = out[i - 1];
    const original = antes.find((x) => x.id === g.id);
    const ia = original ? antes.indexOf(original) : -1;
    const antOriginal = ia > 0 ? antes[ia - 1] : undefined;
    if (ant && original && antOriginal && original.pontos === fimAntes.get(antOriginal.id) && antOriginal.id === ant.id) {
      g = { ...g, pontos: fimDoGrupo(ant) };
    }
    out.push(g);
  }
  return out;
}

const GAL = 'galeria:';

/** Troca os pontos escolhidos da galeria por uma cópia no projeto (reaproveita um de mesmo nome). */
function trazerDaGaleria(x: ModeloReceita, galeria: Fantasia[]): ModeloReceita {
  const usados = new Set<string>();
  for (const p of x.pecas ?? []) {
    for (const g of p.carreiras) if (g.ponto.startsWith(GAL)) usados.add(g.ponto);
    for (const z of p.zonas) if (z.ponto.startsWith(GAL)) usados.add(z.ponto);
  }
  if (!usados.size) return x;
  const fantasias = [...(x.fantasias ?? [])];
  const mapa = new Map<string, string>();
  for (const u of usados) {
    const f = galeria.find((y) => GAL + y.id === u);
    if (!f) { mapa.set(u, pontoBase(x.tecnica)); continue; }
    const igual = fantasias.find((y) => y.nome.trim().toLowerCase() === f.nome.trim().toLowerCase());
    if (igual) mapa.set(u, igual.id);
    else { const n = { ...f, id: novoId() }; fantasias.push(n); mapa.set(u, n.id); }
  }
  const troca = (v: string) => mapa.get(v) ?? v;
  return {
    ...x, fantasias,
    pecas: x.pecas?.map((p) => ({
      ...p,
      carreiras: p.carreiras.map((g) => ({ ...g, ponto: troca(g.ponto) })),
      zonas: p.zonas.map((z) => ({ ...z, ponto: troca(z.ponto) })),
    })),
  };
}

/** Largura de um elemento, acompanhando a tela. */
export function useLargura(ref: React.RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 700 : Math.min(window.innerWidth, 1240) - 40));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/**
 * Posições da nova carreira de diminuição/aumento, repetindo a última do mesmo
 * tipo: as do começo ficam iguais e as do fim acompanham o fim da carreira.
 * Na primeira vez: um ponto depois do primeiro e um antes do último.
 */
export function repetirPosicoes(grupos: GrupoCarreiras[], tipo: 'diminuir' | 'aumentar', pontos: number, emRedondo = false): number[] | undefined {
  const ref = [...grupos].reverse().find((x) => x[tipo]?.length);
  const pos = ref
    ? ref[tipo]!.map((q) => {
      if (!emRedondo) return q <= ref.pontos / 2 ? q : pontos - (ref.pontos - q);
      // Em redondo: a posição nas costas acompanha o começo das costas.
      const f0 = pontosDaFrente(ref.pontos); const f1 = pontosDaFrente(pontos);
      return q <= f0 ? q : f1 + (q - f0);
    })
    : emRedondo ? distribuirPosicoes(pontos, 2, tipo, true)
    : tipo === 'diminuir' ? [2, pontos - 2] : [1, pontos - 1];
  const ok = [...new Set(pos)].filter((q) => q >= 1 && q < pontos).sort((a, b) => a - b);
  return ok.length ? ok : undefined;
}

export function PecaEditor({ modelo: m, pecaId, ed, avisar }: { modelo: ModeloReceita; pecaId: string; ed: Editor; avisar: (t: string) => void }) {
  const peca = m.pecas?.find((p) => p.id === pecaId);
  const c = useMemo(() => (peca ? compilarPeca(m, peca) : undefined), [m, peca]);
  const [tam, setTam] = useState<number>();
  const [sel, setSel] = useState<Selecao>();
  const caixaGrade = useRef<HTMLDivElement>(null);
  const larguraGrade = useLargura(caixaGrade);
  // A lista mostra só as últimas linhas, para a grade continuar à vista.
  const [verTodas, setVerTodas] = useState(false);
  // Altura fixa (da tela inteira): o teclado abrindo não muda o tamanho da grade.
  const [alturaTela] = useState(() => (typeof window === 'undefined' ? 700 : Math.max(screen.height, window.innerHeight) * 0.6));
  // Pontos fantasia da galeria da conta: aparecem na lista e entram no projeto quando usados.
  const [galeria, setGaleria] = useState<Fantasia[]>([]);
  useEffect(() => { void lerGaleria().then((g) => setGaleria(pontosDaGaleria(g))); }, []);

  if (!peca || !c) {
    return (
      <div className="setup">
        <p className="aviso aviso--erro">Peça não encontrada.</p>
        <a className="botao" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas' })}>Voltar para as peças</a>
      </div>
    );
  }

  const compacto = larguraGrade < 600;
  const MG = margensGrade(compacto ? 'compacto' : true);
  // Tamanho padrão: a peça inteira cabe na largura e na altura da tela.
  const caber = Math.max(1, Math.min(24, Math.floor(10 * Math.min((larguraGrade - 26 - MG.esq - MG.dir) / Math.max(1, c.colunas), (alturaTela - MG.topo - MG.baixo) / Math.max(1, c.linhas.length))) / 10));
  const T = tam ?? caber;
  const g = c.gauge;
  const f = fatorDeitada(c);

  const setPeca = (fn: (p: Peca) => Peca) =>
    ed.atualizar((x) => trazerDaGaleria({ ...x, pecas: x.pecas?.map((p) => (p.id === pecaId ? fn(p) : p)) }, galeria));
  /** Muda as carreiras mantendo encadeado quem continuava da anterior. */
  const setCarreiras = (fn: (xs: GrupoCarreiras[]) => GrupoCarreiras[]) =>
    setPeca((p) => ({ ...p, carreiras: encadear(p.carreiras, fn(p.carreiras)) }));
  const doProjeto = (m.fantasias ?? []).map((q) => ({ id: q.id, nome: q.nome }));
  const nomes = new Set((m.fantasias ?? []).map((q) => q.nome.trim().toLowerCase()));
  const daGaleria = galeria.filter((q) => q.nome.trim() && !nomes.has(q.nome.trim().toLowerCase()))
    .map((q) => ({ id: GAL + q.id, nome: q.nome }));
  const opcoesTrecho = [...PONTOS_LIVRE[m.tecnica].filter((p) => p.id !== 'liga'), ...doProjeto, ...daGaleria];
  const ocultas = verTodas ? 0 : Math.max(0, peca.carreiras.length - VISIVEIS);
  const fimTotal = c.grupos.length ? c.grupos[c.grupos.length - 1].pontosFim : undefined;

  const mover = (i: number, d: -1 | 1) => setPeca((p) => {
    const xs = [...p.carreiras];
    [xs[i], xs[i + d]] = [xs[i + d], xs[i]];
    return { ...p, carreiras: xs };
  });
  const adicionar = (tipo: 'reta' | 'diminuir' | 'aumentar') => setPeca((p) => {
    const ultimo = p.carreiras[p.carreiras.length - 1];
    const pontos = fimTotal ?? (g ? Math.round(20 * g.ptsPorCm) : 40);
    const novo: GrupoCarreiras = { id: novoId(), pontos, ponto: ultimo?.ponto ?? pontoBase(m.tecnica), vezes: 1 };
    if (tipo !== 'reta') novo[tipo] = repetirPosicoes(p.carreiras, tipo, pontos, p.emRedondo);
    return { ...p, carreiras: [...p.carreiras, novo] };
  });
  const verGrupo = (gc: GrupoCompilado) => {
    setSel({ c0: 0, c1: c.colunas - 1, r0: gc.de, r1: gc.ate });
    document.querySelector('.editor-peca__grade')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const trocarModo = (redondo: boolean) => setPeca((p) => ({
    ...p,
    emRedondo: redondo,
    vista: redondo && (p.vista === 'frente' || p.vista === 'costas') ? 'corpo' : !redondo && p.vista === 'corpo' ? 'costas' : p.vista,
  }));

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

        <section className="cartao peca-config">
          <label className="campo">
            <span className="campo__rotulo">Nome da peça</span>
            <input type="text" value={peca.nome} onChange={(e) => { const nome = e.target.value; setPeca((p) => ({ ...p, nome, vista: vistaDaPeca(nome, p.emRedondo) })); }}
              onBlur={(e) => { if (!e.target.value.trim()) setPeca((p) => ({ ...p, nome: 'Peça' })); }} />
          </label>
          <Escolha rotulo="Como é feita" estilo="segmentado" valor={peca.emRedondo ? 'redondo' : 'plano'}
            opcoes={[{ valor: 'plano', texto: 'No plano (vai e volta)' }, { valor: 'redondo', texto: 'Em redondo (circular)' }]}
            onChange={(v) => trocarModo(v === 'redondo')} />
          <Escolha rotulo="Direção" estilo="segmentado" valor={peca.direcao}
            opcoes={[{ valor: 'baixo_para_cima', texto: 'De baixo para cima' }, { valor: 'cima_para_baixo', texto: 'De cima para baixo' }]}
            onChange={(direcao) => setPeca((p) => ({ ...p, direcao }))} />
          {!peca.emRedondo && (
            <div className="peca-config__aberta">
              <label className="checkbox">
                <input type="checkbox" checked={!!peca.abertaNoMeio} onChange={(e) => setPeca((p) => ({ ...p, abertaNoMeio: e.target.checked || undefined }))} />
                <span>Frente aberta: desenhar inteira e tricotar em duas metades</span>
              </label>
              {peca.abertaNoMeio && c.montagem > 0 && (
                c.montagem % 2 === 1 ? (
                  <p className="aviso aviso--atencao">
                    {c.montagem} pts é ímpar: as metades ficariam com {montagemDaMetade(c, 'esq')} e {montagemDaMetade(c, 'dir')} pts.
                    <button type="button" className="link" onClick={() => setCarreiras((xs) => xs.map((x, i) => (i === 0 ? { ...x, pontos: x.pontos - 1 } : x)))}>Usar {c.montagem - 1}</button>
                    <button type="button" className="link" onClick={() => setCarreiras((xs) => xs.map((x, i) => (i === 0 ? { ...x, pontos: x.pontos + 1 } : x)))}>Usar {c.montagem + 1}</button>
                  </p>
                ) : (
                  <p className="descricao">Duas metades de {c.montagem / 2} pts. A linha tracejada na grade mostra onde a peça se divide.</p>
                )
              )}
            </div>
          )}
        </section>

        <section className="cartao">
          <h2>Carreiras</h2>
          <CabecalhoCarreiras />
          {ocultas > 0 && (
            <button type="button" className="link tc__ver-todas" onClick={() => setVerTodas(true)}>
              Ver todas as linhas ({ocultas} {ocultas === 1 ? 'escondida' : 'escondidas'})
            </button>
          )}
          <ol className="tc">
            {peca.carreiras.map((gr, i) => i < ocultas ? null : (() => {
              const gc = c.grupos.find((x) => x.grupoId === gr.id);
              const lado = gc && gc.de === gc.ate && !peca.emRedondo ? (c.linhas[gc.de - 1]?.lado === 'avesso' ? 'avesso' : 'lado direito') : undefined;
              return (
                <GrupoEditor key={gr.id} g={gr} gc={gc} c={c} opcoes={opcoesTrecho} ladoUnico={lado}
                  fimAnterior={i > 0 ? c.grupos[i - 1]?.pontosFim : undefined}
                  podeSubir={i > 0} podeDescer={i < peca.carreiras.length - 1}
                  onChange={(ng) => setCarreiras((xs) => xs.map((x) => (x.id === gr.id ? ng : x)))}
                  onMover={(d) => mover(i, d)}
                  onDuplicar={() => setPeca((p) => {
                    const xs = [...p.carreiras];
                    xs.splice(i + 1, 0, { ...gr, id: novoId(), pontos: gc?.pontosFim ?? gr.pontos });
                    return { ...p, carreiras: xs };
                  })}
                  onRemover={() => setPeca((p) => ({ ...p, carreiras: p.carreiras.filter((x) => x.id !== gr.id) }))}
                  onVer={() => gc && verGrupo(gc)} />
              );
            })())}
          </ol>
          {verTodas && peca.carreiras.length > VISIVEIS && (
            <button type="button" className="link tc__ver-todas" onClick={() => setVerTodas(false)}>Mostrar só as últimas {VISIVEIS}</button>
          )}
          <div className="linha-botoes">
            <button type="button" className="botao" onClick={() => adicionar('reta')}>+ Carreira</button>
            <button type="button" className="botao" onClick={() => adicionar('diminuir')}>+ Carreira com diminuição</button>
            <button type="button" className="botao" onClick={() => adicionar('aumentar')}>+ Carreira com aumento</button>
          </div>
          {c.linhas.length > 0 && (
            <div className="total-peca">
              <p>
                <strong>Total:</strong> {c.linhas.length} carreiras
                {g && <> · {fmt(c.alturaCm)} cm de altura · largura máxima {fmt(c.larguraMaxCm * f)} cm{f < 1 && ` deitada (volta de ${fmt(c.larguraMaxCm)} cm)`}</>}
              </p>
              <label className="checkbox">
                <input type="checkbox" checked={peca.arrematar} onChange={(e) => setPeca((p) => ({ ...p, arrematar: e.target.checked }))} />
                <span>Arrematar no fim{fimTotal ? ` (${fimTotal} pts)` : ''}</span>
              </label>
            </div>
          )}
        </section>
        <Avisos avisos={c.avisos} />
      </div>

      <div className="editor-peca__grade" ref={caixaGrade}>
        <section className="cartao">
          <div className="grade-ferramentas">
            <h2>Grade <span className="descricao">{c.linhas.length} carr</span></h2>
            <div className="linha-botoes">
              <button type="button" className="botao botao--pequeno" aria-label="Diminuir" onClick={() => setTam(Math.max(1, T <= 4 ? T - 1 : T - 2))}>−</button>
              <button type="button" className="botao botao--pequeno" aria-label="Aumentar" onClick={() => setTam(Math.min(36, T < 4 ? Math.floor(T) + 1 : T + 2))}>+</button>
              <button type="button" className="botao botao--pequeno" disabled={tam === undefined} onClick={() => setTam(undefined)}>Tamanho padrão</button>
            </div>
          </div>
          {c.linhas.length > 0
            ? <><Grade modelo={m} c={c} tamanho={T} selecao={sel} onSelecao={setSel} selecionar={false} cotas={compacto ? 'compacto' : true} /><LegendaGrade modelo={m} c={c} />
              {peca.emRedondo && <p className="campo__dica">A volta é tricotada da direita para a esquerda: o ponto 1 fica na ponta direita da frente, e as costas continuam da ponta direita delas. Os números embaixo da grade são os pontos da volta.</p>}</>
            : <p className="descricao">A grade aparece aqui quando você adicionar a primeira carreira.</p>}
        </section>
        {c.linhas.length > 0 && (
          <nav className="rodape-passos">
            <a className="botao" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas' })}>‹ Criar outra peça</a>
            <a className="botao botao--primario" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'padroes' })}>Padronagens ›</a>
          </nav>
        )}
      </div>
    </div>
  );
}
