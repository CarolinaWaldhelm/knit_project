import { useEffect, useMemo, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import {
  compilarPeca, fatorDeitada, infoPonto, lerPosicoes, montagemDaMetade, nomeZona, PONTOS_LIVRE, pontoBase, repeticoesNaArea, zonaAtual,
  type GrupoCompilado, type LinhaCompilada, type PecaCompilada,
} from '../../core/livre.ts';
import type { Fantasia, GrupoCarreiras, ModeloReceita, Peca, PontoLivre, VistaPeca, ZonaPonto } from '../../core/modelo.ts';
import { novoId } from '../../storage/indexeddb.ts';
import { Avisos } from '../componentes/Avisos.tsx';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { Grade, LegendaGrade, type Selecao } from '../componentes/Grade.tsx';
import { hrefRota } from '../rotas.ts';
import type { useModelo } from '../useModelo.ts';
import { NOME_VISTA } from './Pecas.tsx';
import { lerGaleria } from '../galeria.ts';
import { pontosDaGaleria } from './GaleriaPontos.tsx';

type Editor = ReturnType<typeof useModelo>;

const VISTAS_PLANO: VistaPeca[] = ['frente', 'costas', 'manga', 'outra'];
const VISTAS_REDONDO: VistaPeca[] = ['corpo', 'manga', 'outra'];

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
      <span>Carreiras</span><span>Ponto</span><span>Pontos</span><span>Quantas</span>
      <span>Diminuir nos pontos</span><span>Aumentar depois dos pontos</span><span>Termina com</span><span>Altura</span><span />
    </div>
  );
}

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
  const faixa = !gc ? '—' : gc.de === gc.ate ? `${gc.de}` : `${gc.de}–${gc.ate}`;
  const difere = fimAnterior !== undefined && fimAnterior !== g.pontos;
  return (
    <li className={`tc__grupo${difere ? ' tc__grupo--difere' : ''}`}>
      <div className="tc__linha">
        <span className="tc__faixa">
          <button type="button" className="link" onClick={onVer} title="Ver na grade">{faixa}</button>
          {fimAnterior === undefined ? <small>montagem</small> : ladoUnico ? <small>{ladoUnico}</small> : null}
        </span>
        <span className="tc__cel tc__ponto" data-rot="Ponto">
          <select className="campo__select" aria-label={`Ponto, ${titulo}`} value={g.ponto} onChange={(e) => onChange({ ...g, ponto: e.target.value })}>
            {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            {!opcoes.some((o) => o.id === g.ponto) && <option value={g.ponto}>{g.ponto}</option>}
          </select>
        </span>
        <span className="tc__cel" data-rot="Pontos">
          <CampoNumero rotulo={`Pontos, ${titulo}`} ocultarRotulo inteiro min={1} valor={g.pontos} onChange={(v) => v && onChange({ ...g, pontos: v })} />
        </span>
        <span className="tc__cel" data-rot="Carreiras">
          <CampoNumero rotulo={`Quantas carreiras, ${titulo}`} ocultarRotulo inteiro min={1} valor={g.vezes} onChange={(v) => v && onChange({ ...g, vezes: v })} />
        </span>
        <span className="tc__cel" data-rot="Diminuir">
          <CampoPosicoes rotulo={`Diminuir nos pontos, ${titulo}`} valor={g.diminuir} onChange={(diminuir) => onChange({ ...g, diminuir })} />
        </span>
        <span className="tc__cel" data-rot="Aumentar">
          <CampoPosicoes rotulo={`Aumentar depois dos pontos, ${titulo}`} valor={g.aumentar} onChange={(aumentar) => onChange({ ...g, aumentar })} />
        </span>
        <span className="tc__cel tc__res" data-rot="Termina com">
          {gc ? <><strong>{gc.pontosFim} pts</strong>{gauge && <small>{cm(gc.pontosFim)}{f < 1 ? ' de volta' : ''}</small>}</> : '—'}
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

/** Posição (contada do começo da carreira) da célula `col` da grade. */
function posicaoDaColuna(l: LinhaCompilada, col: number): number {
  const i = Math.min(l.antes - 1, Math.max(0, col - l.esq));
  return l.lado === 'direito' ? l.antes - i : i + 1;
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

export function PecaEditor({ modelo: m, pecaId, ed, avisar }: { modelo: ModeloReceita; pecaId: string; ed: Editor; avisar: (t: string) => void }) {
  const peca = m.pecas?.find((p) => p.id === pecaId);
  const c = useMemo(() => (peca ? compilarPeca(m, peca) : undefined), [m, peca]);
  const toque = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const [tam, setTam] = useState<number>();
  const [sel, setSel] = useState<Selecao>();
  const [selecionar, setSelecionar] = useState(!toque);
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

  const larguraTela = typeof window === 'undefined' ? 700 : Math.min(window.innerWidth, 1240) - 40;
  const T = tam ?? Math.max(4, Math.min(20, Math.floor((larguraTela - 60) / Math.max(1, c.colunas))));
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
  const opcoesTrecho = [...PONTOS_LIVRE[m.tecnica], ...doProjeto, ...daGaleria];
  const opcoesZona = [...PONTOS_LIVRE[m.tecnica].filter((p) => p.zona), ...doProjeto, ...daGaleria];
  const fimTotal = c.grupos.length ? c.grupos[c.grupos.length - 1].pontosFim : undefined;

  const mover = (i: number, d: -1 | 1) => setPeca((p) => {
    const xs = [...p.carreiras];
    [xs[i], xs[i + d]] = [xs[i + d], xs[i]];
    return { ...p, carreiras: xs };
  });
  const adicionar = (tipo: 'reta' | 'bordas') => setPeca((p) => {
    const ultimo = p.carreiras[p.carreiras.length - 1];
    const pontos = fimTotal ?? (g ? Math.round(20 * g.ptsPorCm) : 40);
    const novo: GrupoCarreiras = {
      id: novoId(), pontos, ponto: ultimo?.ponto ?? pontoBase(m.tecnica), vezes: tipo === 'reta' ? (ultimo ? 2 : 1) : 1,
      diminuir: tipo === 'bordas' && pontos > 4 ? [2, pontos - 2] : undefined,
    };
    return { ...p, carreiras: [...p.carreiras, novo] };
  });
  const verGrupo = (gc: GrupoCompilado) => {
    setSel({ c0: 0, c1: c.colunas - 1, r0: gc.de, r1: gc.ate });
    document.querySelector('.editor-peca__grade')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const linhaSel = sel ? c.linhas[sel.r0 - 1] : undefined;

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
  /** Diminuir/aumentar no ponto selecionado, só nesta carreira (separa do grupo se preciso). */
  function mudarAqui(tipo: 'diminuir' | 'aumentar') {
    if (!sel || !linhaSel) return;
    const pos = posicaoDaColuna(linhaSel, sel.c0);
    const s = separar(peca!, c!, sel.r0);
    if (!s) return;
    const carreiras = s.carreiras.map((x) => {
      if (x.id !== s.id) return x;
      const atual = x[tipo] ?? [];
      const nova = atual.includes(pos) ? atual.filter((q) => q !== pos) : [...atual, pos].sort((a, b) => a - b);
      return { ...x, [tipo]: nova.length ? nova : undefined };
    });
    setPeca((p) => ({ ...p, carreiras: encadear(s.carreiras, carreiras) }));
    avisar(`Carreira ${sel.r0}: ${tipo === 'diminuir' ? 'diminuição' : 'aumento'} no ponto ${pos} (marque de novo para tirar)`);
  }
  const setSelCampo = (k: keyof Selecao, v?: number) => {
    if (!sel || v === undefined) return;
    const s = { ...sel, [k]: k.startsWith('c') ? v - 1 : v };
    setSel({
      c0: Math.max(0, Math.min(s.c0, s.c1)), c1: Math.min(c.colunas - 1, Math.max(s.c0, s.c1)),
      r0: Math.max(1, Math.min(s.r0, s.r1)), r1: Math.min(c.linhas.length, Math.max(s.r0, s.r1)),
    });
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
            <input type="text" value={peca.nome} onChange={(e) => setPeca((p) => ({ ...p, nome: e.target.value }))}
              onBlur={(e) => { if (!e.target.value.trim()) setPeca((p) => ({ ...p, nome: 'Peça' })); }} />
          </label>
          <Escolha rotulo="Como é feita" estilo="segmentado" valor={peca.emRedondo ? 'redondo' : 'plano'}
            opcoes={[{ valor: 'plano', texto: 'No plano (vai e volta)' }, { valor: 'redondo', texto: 'Em redondo (circular)' }]}
            onChange={(v) => trocarModo(v === 'redondo')} />
          <Escolha rotulo="Que parte é" valor={peca.vista}
            opcoes={(peca.emRedondo ? VISTAS_REDONDO : VISTAS_PLANO).map((v) => ({ valor: v, texto: NOME_VISTA[v] }))}
            onChange={(vista) => setPeca((p) => ({ ...p, vista }))} />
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
          <p className="descricao peca-config__nota">
            {peca.emRedondo
              ? 'Em redondo a peça é um tubo: no corpo, frente e costas saem juntas, e os pontos são a volta inteira.'
              : 'No plano você vai e volta, mesmo usando agulha circular: frente e costas são peças separadas.'}
            {g && ` Amostra: ${fmt(g.pts10)} pts e ${fmt(g.carr10)} carr em 10 cm.`}
          </p>
        </section>

        <section className="cartao">
          <h2>Carreiras</h2>
          <p className="descricao">
            Uma linha para cada tipo de carreira. A primeira é a montagem. Diminuir/aumentar: posições dos pontos contando do começo da
            carreira (ex.: 2, 9; diminuir no 2 = 2º e 3º juntos){peca.emRedondo ? '' : '; no lado direito o começo fica à direita da grade'}.
            Repetidas, as posições da segunda metade acompanham o fim da carreira. Toque no número da carreira para vê-la na grade.
          </p>
          <CabecalhoCarreiras />
          <ol className="tc">
            {peca.carreiras.map((gr, i) => {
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
            })}
          </ol>
          <div className="linha-botoes">
            <button type="button" className="botao" onClick={() => adicionar('reta')}>+ Carreira</button>
            {peca.carreiras.length > 0 && <button type="button" className="botao" onClick={() => adicionar('bordas')}>+ Com diminuição nas bordas</button>}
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
            {selecionar ? 'Toque num ponto para diminuir ou aumentar ali, ou arraste para escolher uma área de ponto.' : 'Toque em "Rolando" para passar a selecionar na grade.'}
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
            <p className="descricao">{sel.c1 - sel.c0 + 1} pts × {sel.r1 - sel.r0 + 1} carr. A carreira {sel.r0} começa com {linhaSel.antes} pts.</p>

            {sel.c0 === sel.c1 && sel.r0 === sel.r1 && (
              <fieldset className="ajuste">
                <legend className="campo__rotulo">
                  Carreira {sel.r0}, ponto {posicaoDaColuna(linhaSel, sel.c0)} (contando do começo da carreira)
                </legend>
                <div className="linha-botoes">
                  <button type="button" className="botao botao--primario" onClick={() => mudarAqui('diminuir')}>Diminuir aqui</button>
                  <button type="button" className="botao" onClick={() => mudarAqui('aumentar')}>Aumentar aqui</button>
                </div>
                <p className="campo__dica">Só nesta carreira: se ela fizer parte de um grupo, o grupo é dividido.</p>
              </fieldset>
            )}

            <AplicarPadrao modelo={m} sel={sel} onAplicar={(padrao) => {
              setPeca((p) => ({
                ...p,
                zonas: [...p.zonas, { id: novoId(), ponto: '', padrao, carreiras: { de: sel.r0, ate: sel.r1 }, colunas: { de: sel.c0, ate: sel.c1 },
                  ref: { colunas: c.colunas, carreiras: c.linhas.length } }],
              }));
              avisar('Padronagem aplicada na área');
            }} />

            <div>
              <p className="campo__rotulo">Aplicar ponto na área</p>
              <div className="linha-botoes">
                {opcoesZona.map((o) => {
                  const i = infoPonto(m, o.id);
                  return (
                    <button key={o.id} type="button" className="botao botao--pequeno botao--ponto" onClick={() => aplicarPonto(o.id)}>
                      <span className="legenda__cel" style={i.cor ? { background: i.cor, color: '#fff' } : undefined}>{i.simbolo}</span>{o.nome}
                    </button>
                  );
                })}
                <button type="button" className="botao botao--pequeno" onClick={limparZonas}>Voltar ao ponto da carreira</button>
              </div>
            </div>
          </section>
        )}

        {peca.zonas.length > 0 && (
          <section className="cartao">
            <h2>Áreas de ponto e padronagens</h2>
            <ul className="marcacoes">
              {peca.zonas.map((z) => {
                const a = zonaAtual(z, c.colunas, c.linhas.length);
                const pd = z.padrao && m.padroes?.find((x) => x.id === z.padrao!.id);
                const i = pd ? { ...infoPonto(m, pd.celulas.find(Boolean) ?? ''), simbolo: '▦', nome: nomeZona(m, z) } : infoPonto(m, z.ponto);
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
