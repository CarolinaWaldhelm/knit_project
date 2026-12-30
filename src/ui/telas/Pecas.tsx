import { useEffect, useMemo, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { estimarFio } from '../../core/fio.ts';
import { RolosDeLa } from '../componentes/RolosDeLa.tsx';
import { compilarPeca, compilarTodas, gaugeDaPeca, reescalarPeca } from '../../core/livre.ts';
import type { Fantasia, ModeloReceita, VistaPeca } from '../../core/modelo.ts';
import { novoId, repositorio } from '../../storage/indexeddb.ts';
import { Escolha } from '../componentes/Escolha.tsx';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { MiniContorno } from '../componentes/Contorno.tsx';
import { duplicarPeca, novaPeca } from '../novoModelo.ts';
import { hrefRota, irPara } from '../rotas.ts';

type Atualizar = (f: (m: ModeloReceita) => ModeloReceita) => void;

/** Frente, costas e manga mudam o desenho do esquema; pelo nome dá para saber. */
export function vistaDaPeca(nome: string, emRedondo: boolean): VistaPeca {
  const v = vistaPeloNome(nome);
  return emRedondo && (v === 'frente' || v === 'costas') ? 'corpo' : v;
}

function vistaPeloNome(nome: string): VistaPeca {
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/\bmanga/.test(n)) return 'manga';
  if (/\bcostas\b/.test(n)) return 'costas';
  if (/\bfrente\b/.test(n)) return 'frente';
  return 'outra';
}

export const NOME_VISTA: Record<VistaPeca, string> = { frente: 'Frente', costas: 'Costas', corpo: 'Corpo (frente e costas juntas)', manga: 'Manga', outra: 'Outra' };
const CORES = ['#c77d8f', '#5b8fb9', '#6aa36f', '#d49a3a', '#8e6bb8', '#4aa3a3'];

export function Pecas({ modelo: m, atualizar, avisar }: { modelo: ModeloReceita; atualizar: Atualizar; avisar: (t: string) => void }) {
  const comp = useMemo(() => compilarTodas(m), [m]);
  const original = useOriginal(m);
  const fio = useMemo(() => estimarFio(m), [m]);

  const [nomeNova, setNomeNova] = useState('');
  function adicionar() {
    const nome = nomeNova.trim();
    if (!nome) return;
    const p = { ...novaPeca(m, 'branco'), nome, vista: vistaPeloNome(nome), carreiras: [] };
    atualizar((x) => ({ ...x, pecas: [...(x.pecas ?? []), p] }));
    setNomeNova('');
    irPara({ tela: 'modelo', id: m.id, passo: 'pecas', pecaId: p.id });
  }

  return (
    <div className="setup">
      {comp.some((c) => c.linhas.length > 0) && <RolosDeLa modelo={m} est={fio} atualizar={atualizar} />}
      {m.derivadoDe && (
        <section className="cartao cartao--destaque">
          <h2>Adaptação de “{m.derivadoDe.nome}”</h2>
          <p className="descricao">Troque fio, agulha e amostra no Setup: as peças são recalculadas pelas medidas em cm. O original não muda.</p>
          {original && <Reescalar modelo={m} original={original} atualizar={atualizar} avisar={avisar} />}
          {original && (
            <table className="tabela-comparacao">
              <thead><tr><th>Peça</th><th>Original</th><th>Agora</th></tr></thead>
              <tbody>
                {comp.map((c) => {
                  const p0 = original.pecas?.find((p) => p.id === c.peca.id);
                  const c0 = p0 && compilarPeca(original, p0);
                  return (
                    <tr key={c.peca.id}>
                      <td>{c.peca.nome}</td>
                      <td>{c0 ? `${c0.montagem} pts × ${c0.linhas.length} carr` : '—'}</td>
                      <td>{c.montagem} pts × {c.linhas.length} carr</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}

      <section className="cartao">
        <h2>Peças</h2>
        <ul className="lista-pecas">
          {comp.map((c) => (
            <li key={c.peca.id} className="cartao-peca">
              <a className="cartao-peca__principal" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas', pecaId: c.peca.id })}>
                <MiniContorno modelo={m} c={c} />
                <span className="cartao-peca__texto">
                  <strong>{c.peca.nome}</strong>
                  <span className="cartao-modelo__meta">
                    {NOME_VISTA[c.peca.vista]} · {c.linhas.length
                      ? `${c.peca.emRedondo ? 'em redondo, volta de ' : ''}${fmt(c.larguraMaxCm)} × ${fmt(c.alturaCm)} cm · ${c.montagem} pts · ${c.linhas.length} carr`
                      : 'sem carreiras ainda'}
                  </span>
                  {c.avisos.some((a) => a.nivel !== 'info') && <span className="cartao-peca__aviso">{c.avisos.filter((a) => a.nivel !== 'info').length} aviso(s)</span>}
                </span>
              </a>
              <div className="cartao-modelo__acoes">
                <a className="botao botao--pequeno" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas', pecaId: c.peca.id })}>Editar</a>
                <button type="button" className="botao botao--pequeno" onClick={() => {
                  atualizar((x) => ({ ...x, pecas: [...(x.pecas ?? []), duplicarPeca(c.peca)] }));
                  avisar('Peça duplicada');
                }}>Duplicar</button>
                <button type="button" className="botao botao--pequeno botao--perigo" onClick={() => {
                  if (confirm(`Excluir a peça “${c.peca.nome}”?`)) atualizar((x) => ({ ...x, pecas: x.pecas?.filter((p) => p.id !== c.peca.id) }));
                }}>Excluir</button>
              </div>
            </li>
          ))}
        </ul>
        <form className="nova-peca" onSubmit={(e) => { e.preventDefault(); adicionar(); }}>
          <label className="campo">
            <span className="campo__rotulo">Nova peça</span>
            <input type="text" value={nomeNova} onChange={(e) => setNomeNova(e.target.value)} placeholder="Nome da peça" />
            <span className="campo__dica">Divida o projeto nas partes que você vai tricotar separadas. Num casaco, por exemplo: o que será a manga e o que será o corpo.</span>
          </label>
          <button type="submit" className="botao botao--primario" disabled={!nomeNova.trim()}>Criar peça</button>
        </form>
      </section>

    </div>
  );
}

/** Refaz as peças da adaptação a partir do original, na proporção da amostra nova. */
function Reescalar({ modelo: m, original, atualizar, avisar }: { modelo: ModeloReceita; original: ModeloReceita; atualizar: Atualizar; avisar: (t: string) => void }) {
  const pares = (original.pecas ?? []).map((p0) => ({ p0, g0: gaugeDaPeca(original, p0), g1: gaugeDaPeca(m, m.pecas?.find((p) => p.id === p0.id) ?? p0) }));
  const muda = pares.some(({ g0, g1 }) => g0 && g1 && (Math.abs(g0.ptsPorCm - g1.ptsPorCm) > 1e-9 || Math.abs(g0.carrPorCm - g1.carrPorCm) > 1e-9));
  if (!muda) return <p className="descricao">A amostra ainda é a mesma do original.</p>;
  return (
    <button type="button" className="botao botao--primario" onClick={() => {
      if (!confirm('Refazer as carreiras das peças a partir do original, na proporção da amostra nova? Mudanças feitas nas peças desta adaptação serão substituídas.')) return;
      atualizar((x) => ({
        ...x,
        pecas: [
          ...pares.map(({ p0, g0, g1 }) => (g0 && g1 ? reescalarPeca(p0, g0, g1) : p0)),
          ...(x.pecas ?? []).filter((p) => !pares.some(({ p0 }) => p0.id === p.id)),
        ],
      }));
      avisar('Peças recalculadas para a amostra nova');
    }}>Recalcular as peças para a amostra nova</button>
  );
}

/** O modelo de origem de uma adaptação, se estiver na conta. */
function useOriginal(m: ModeloReceita): ModeloReceita | undefined {
  const [o, setO] = useState<ModeloReceita>();
  const id = m.derivadoDe?.modeloId;
  useEffect(() => {
    if (!id) return;
    repositorio.obter(id).then(setO, () => setO(undefined));
  }, [id]);
  return o;
}

export function Fantasias({ modelo: m, atualizar }: { modelo: ModeloReceita; atualizar: Atualizar }) {
  const lista = m.fantasias ?? [];
  const set = (id: string, p: Partial<Fantasia>) =>
    atualizar((x) => ({ ...x, fantasias: x.fantasias?.map((f) => (f.id === id ? { ...f, ...p } : f)) }));
  const emUso = (id: string) => (m.pecas ?? []).some((p) => p.zonas.some((z) => z.ponto === id) || p.carreiras.some((g) => g.ponto === id))
    || (m.padroes ?? []).some((pd) => pd.celulas.includes(id));
  const novo = (tipo: 'ponto' | 'cor') => atualizar((x) => {
    const n = (x.fantasias ?? []).length;
    const k = (x.fantasias ?? []).filter((f) => (f.tipo ?? 'ponto') === tipo).length;
    const letra = String.fromCharCode(65 + (k % 26));
    const f: Fantasia = tipo === 'cor'
      ? { id: novoId(), tipo, nome: `Cor ${letra}`, simbolo: String(k + 1).slice(0, 2), cor: CORES[n % CORES.length] }
      : { id: novoId(), tipo, nome: `Fantasia ${letra}`, simbolo: ['X', 'O', '/', '\\', '*', '+'][k % 6], cor: CORES[n % CORES.length] };
    return { ...x, fantasias: [...(x.fantasias ?? []), f] };
  });
  return (
    <section className="cartao">
      <h2>Pontos fantasia e cores</h2>
      <p className="descricao">
        Dê o nome que quiser: um ponto diferente (ex.: trança, pipoca) ou uma cor de fio para fazer color pattern.
        Aparecem na grade com símbolo e cor. Use numa área da grade de uma peça ou desenhe com eles na aba Padronagens.
      </p>
      <ul className="lista-fantasias">
        {lista.map((f) => (
          <li key={f.id} className="fantasia">
            <div className="fantasia__linha">
              <label className="fantasia__simbolo" style={{ background: f.cor }}>
                <span className="sr-only">Cor de {f.nome}</span>
                <input type="color" value={f.cor} onChange={(e) => set(f.id, { cor: e.target.value })} />
                <span aria-hidden="true">{f.simbolo}</span>
              </label>
              <label className="campo fantasia__nome">
                <span className="sr-only">Nome do ponto fantasia</span>
                <input type="text" value={f.nome} onChange={(e) => set(f.id, { nome: e.target.value })}
                  onBlur={(e) => { if (!e.target.value.trim()) set(f.id, { nome: 'Ponto fantasia' }); }} />
              </label>
              <label className="campo fantasia__sigla">
                <span className="sr-only">Símbolo na grade</span>
                <input type="text" maxLength={2} value={f.simbolo} aria-label={`Símbolo de ${f.nome}`}
                  onChange={(e) => set(f.id, { simbolo: e.target.value })} />
              </label>
            </div>
            <Escolha rotulo="É" ocultarRotulo estilo="segmentado" valor={f.tipo ?? 'ponto'}
              opcoes={[{ valor: 'ponto', texto: 'Um ponto diferente' }, { valor: 'cor', texto: 'Uma cor de fio' }]}
              onChange={(tipo) => set(f.id, { tipo })} />
            <div className="grade-2">
              {(f.tipo ?? 'ponto') === 'ponto' && (
                <CampoNumero rotulo="Múltiplo (opcional)" unidade="pts" inteiro min={1} valor={f.multiploPontos}
                  onChange={(multiploPontos) => set(f.id, { multiploPontos })} dica="Avisa se a zona não fechar." />
              )}
              <label className="campo">
                <span className="campo__rotulo">{f.tipo === 'cor' ? 'Qual fio' : 'Como fazer'}</span>
                <input type="text" value={f.legenda ?? ''} placeholder={f.tipo === 'cor' ? 'Ex.: algodão rosa, lote 123' : 'Ex.: trança de 6 pts a cada 8 carr'}
                  onChange={(e) => set(f.id, { legenda: e.target.value || undefined })} />
              </label>
            </div>
            <button type="button" className="link botao--perigo" onClick={() => {
              if (emUso(f.id) && !confirm(`“${f.nome}” está na grade. Excluir também as áreas com esse ponto?`)) return;
              atualizar((x) => ({
                ...x,
                fantasias: x.fantasias?.filter((y) => y.id !== f.id),
                padroes: x.padroes?.map((pd) => ({ ...pd, celulas: pd.celulas.map((v) => (v === f.id ? '' : v)) })),
                pecas: x.pecas?.map((p) => ({ ...p, zonas: p.zonas.filter((z) => z.ponto !== f.id),
                  carreiras: p.carreiras.map((g) => (g.ponto === f.id ? { ...g, ponto: x.tecnica === 'trico' ? 'meia' : 'pb' } : g)) })),
              }));
            }}>Excluir ponto</button>
          </li>
        ))}
      </ul>
      <div className="linha-botoes">
        <button type="button" className="botao" onClick={() => novo('ponto')}>+ Ponto fantasia</button>
        <button type="button" className="botao" onClick={() => novo('cor')}>+ Cor</button>
      </div>
    </section>
  );
}
