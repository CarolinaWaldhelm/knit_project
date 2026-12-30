import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { nuvemConfigurada } from '../../config.ts';
import { derivar } from '../derivados.ts';
import { useEstadoSync } from '../sessao.ts';
import { irPara, type Passo } from '../rotas.ts';
import { useModelo } from '../useModelo.ts';
import { Molde } from './Molde.tsx';
import { Resumo } from './Resumo.tsx';
import { Setup } from './Setup.tsx';
import { Pecas } from './Pecas.tsx';
import { PecaEditor } from './PecaEditor.tsx';
import { Esquema } from './Esquema.tsx';
import { Tricotar } from './Tricotar.tsx';
import { PadroesDoProjeto } from './Padroes.tsx';

const PASSOS_MOLDE: { id: Passo; texto: string }[] = [
  { id: 'setup', texto: 'Setup' },
  { id: 'molde', texto: 'Molde' },
  { id: 'resumo', texto: 'Resumo' },
];
const PASSOS_LIVRE: { id: Passo; texto: string }[] = [
  { id: 'setup', texto: 'Setup' },
  { id: 'pecas', texto: 'Peças' },
  { id: 'padroes', texto: 'Padronagens' },
  { id: 'esquema', texto: 'Esquema' },
  { id: 'tricotar', texto: 'Tricotar' },
  { id: 'resumo', texto: 'Resumo' },
];
const ESTADO = { carregando: 'Carregando…', salvo: 'Salvo', salvando: 'Salvando…', erro: 'Erro ao salvar', nao_encontrado: '' };

export function ModeloLayout({ id, passo, pecaId, avisar }: { id: string; passo: Passo; pecaId?: string; avisar: (t: string) => void }) {
  const ed = useModelo(id);
  const { modelo, estado, atualizar } = ed;
  const d = useMemo(() => (modelo ? derivar(modelo) : undefined), [modelo]);
  const sync = useEstadoSync();
  // No celular as abas deslizam: mostra a aba atual mexendo só na rolagem da barra, nunca na da página.
  const navPassos = useRef<HTMLElement>(null);
  const carregado = !!modelo;
  useEffect(() => {
    const nav = navPassos.current;
    const ativo = nav?.querySelector<HTMLElement>('.passo.is-ativo');
    if (!nav || !ativo) return;
    const esq = ativo.offsetLeft - nav.offsetLeft, dir = esq + ativo.offsetWidth;
    if (esq < nav.scrollLeft) nav.scrollLeft = esq - 8;
    else if (dir > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = dir - nav.clientWidth + 8;
  }, [passo, carregado]);
  // Com a nuvem ligada, "Salvo" diz onde: na conta ou só no aparelho (sem conexão).
  const textoEstado = estado !== 'salvo' || !nuvemConfigurada ? ESTADO[estado]
    : sync.fase === 'ok' && sync.pendentes === 0 ? 'Salvo na nuvem'
    : sync.fase === 'erro' ? 'Erro na nuvem'
    : sync.fase === 'sincronizando' ? 'Enviando…'
    : 'Salvo no aparelho';

  if (estado === 'nao_encontrado') {
    return (
      <main className="pagina">
        <p className="aviso aviso--erro">Modelo não encontrado neste navegador.</p>
        <a className="botao" href="#/">Voltar para a lista</a>
      </main>
    );
  }
  if (!modelo || !d) return <main className="pagina"><p>Carregando…</p></main>;

  const livre = modelo.molde.tipo === 'livre';
  const PASSOS = livre ? PASSOS_LIVRE : PASSOS_MOLDE;
  const i = Math.max(0, PASSOS.findIndex((p) => p.id === passo));
  const atual = PASSOS[i].id;
  const editandoPeca = atual === 'pecas' && pecaId;
  // Padronagens só depois de existir uma peça.
  const semPeca = livre && !(modelo.pecas?.length);
  const bloqueado = (p: Passo) => semPeca && p === 'padroes';
  return (
    <>
      <header className="barra-topo">
        <div className="barra-topo__linha">
          <a className="voltar" href="#/" aria-label="Voltar para meus modelos">‹</a>
          <input className="nome-modelo" aria-label="Nome do modelo" value={modelo.nome}
            onChange={(e) => { const nome = e.target.value; atualizar((m) => ({ ...m, nome })); }}
            onBlur={(e) => { if (!e.target.value.trim()) atualizar((m) => ({ ...m, nome: 'Modelo sem nome' })); }} />
          <span className={`estado-salvo estado-salvo--${estado}`} aria-live="polite">{textoEstado}</span>
        </div>
        <nav className="passos" ref={navPassos} aria-label="Etapas" style={{ '--n': PASSOS.length } as CSSProperties}>
          {PASSOS.map((p, n) => bloqueado(p.id) ? (
            <span key={p.id} className="passo is-bloqueado" aria-disabled="true" title="Crie uma peça primeiro">
              <span className="passo__n">{n + 1}</span>{p.texto}
            </span>
          ) : (
            <a key={p.id} href={`#/modelo/${id}/${p.id}`} className={`passo${p.id === atual ? ' is-ativo' : ''}`}
              aria-current={p.id === atual ? 'step' : undefined}>
              <span className="passo__n">{n + 1}</span>{p.texto}
            </a>
          ))}
        </nav>
      </header>
      <main className={`pagina pagina--com-barra${editandoPeca || atual === 'esquema' ? ' pagina--larga' : ''}`}>
        {atual === 'setup' && <Setup modelo={modelo} d={d} atualizar={atualizar} />}
        {atual === 'molde' && <Molde modelo={modelo} d={d} atualizar={atualizar} />}
        {atual === 'resumo' && <Resumo modelo={modelo} d={d} avisar={avisar} />}
        {atual === 'pecas' && !pecaId && <Pecas modelo={modelo} atualizar={atualizar} avisar={avisar} />}
        {editandoPeca && <PecaEditor modelo={modelo} pecaId={pecaId} ed={ed} avisar={avisar} />}
        {atual === 'padroes' && semPeca && (
          <section className="cartao">
            <p>Crie uma peça antes de montar as padronagens.</p>
            <a className="botao botao--primario" href={`#/modelo/${id}/pecas`}>Ir para as peças</a>
          </section>
        )}
        {atual === 'padroes' && !semPeca && <PadroesDoProjeto modelo={modelo} ed={ed} avisar={avisar} pecaId={pecaId} />}
        {atual === 'esquema' && <Esquema modelo={modelo} />}
        {atual === 'tricotar' && <Tricotar modelo={modelo} />}
        {!editandoPeca && <nav className="rodape-passos">
          {i > 0 ? <button type="button" className="botao" onClick={() => irPara({ tela: 'modelo', id, passo: PASSOS[i - 1].id })}>‹ {PASSOS[i - 1].texto}</button> : <span />}
          {i < PASSOS.length - 1 && bloqueado(PASSOS[i + 1].id) && (
            <button type="button" className="botao" disabled title="Crie uma peça primeiro">{PASSOS[i + 1].texto} ›</button>
          )}
          {i < PASSOS.length - 1 && !bloqueado(PASSOS[i + 1].id) && (
            <button type="button" className="botao botao--primario" onClick={() => irPara({ tela: 'modelo', id, passo: PASSOS[i + 1].id })}>
              {PASSOS[i + 1].texto} ›
            </button>
          )}
        </nav>}
      </main>
    </>
  );
}
