import { useEffect, useState } from 'react';
import type { Fantasia, ModeloReceita } from '../../core/modelo.ts';
import { novoId } from '../../storage/indexeddb.ts';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { idDaGaleria } from '../galeria.ts';
import { hrefRota, irPara } from '../rotas.ts';
import { useModelo } from '../useModelo.ts';

const CORES = ['#c77d8f', '#5b8fb9', '#6aa36f', '#d49a3a', '#8e6bb8', '#4aa3a3'];
const SIMBOLOS = ['X', 'O', '/', '\\', '*', '+', '#', '~'];

/** Aba Pontos da tela inicial: os pontos fantasia da conta, para usar em qualquer projeto. */
export function GaleriaPontos({ avisar, pontoId }: { avisar: (t: string) => void; pontoId?: string }) {
  const [id, setId] = useState<string>();
  useEffect(() => { void idDaGaleria().then(setId); }, []);
  return id ? <Conteudo id={id} avisar={avisar} pontoId={pontoId} /> : <p>Carregando…</p>;
}

/** Na galeria, os pontos fantasia são as fantasias do tipo "ponto" (as cores ficam com as padronagens). */
export const pontosDaGaleria = (m?: ModeloReceita) => (m?.fantasias ?? []).filter((f) => (f.tipo ?? 'ponto') === 'ponto');

function Conteudo({ id, avisar, pontoId }: { id: string; avisar: (t: string) => void; pontoId?: string }) {
  const ed = useModelo(id);
  const m = ed.modelo;
  if (!m) return <p>Carregando…</p>;
  const lista = pontosDaGaleria(m);

  if (pontoId) {
    const f = lista.find((x) => x.id === pontoId);
    return (
      <div className="galeria-editor">
        <a className="voltar-texto" href={hrefRota({ tela: 'home', aba: 'pontos' })}>‹ Todos os pontos</a>
        {f ? <EditarPonto f={f} ed={ed} avisar={avisar} /> : <p>Este ponto não existe mais.</p>}
      </div>
    );
  }

  function novo() {
    const n = (m!.fantasias ?? []).length;
    const f: Fantasia = { id: novoId(), tipo: 'ponto', nome: '', simbolo: SIMBOLOS[lista.length % SIMBOLOS.length], cor: CORES[n % CORES.length] };
    ed.atualizar((x) => ({ ...x, fantasias: [...(x.fantasias ?? []), f] }));
    irPara({ tela: 'home', aba: 'pontos', pontoId: f.id });
  }

  return (
    <ul className="galeria">
      <li>
        <button type="button" className="galeria__quadro galeria__quadro--novo galeria__quadro--ponto" onClick={novo}>
          <span className="galeria__mais" aria-hidden="true">+</span>
          <span>Novo ponto</span>
        </button>
      </li>
      {[...lista].reverse().map((f) => (
        <li key={f.id}>
          <a className="galeria__quadro galeria__quadro--ponto" href={hrefRota({ tela: 'home', aba: 'pontos', pontoId: f.id })}>
            <span className="ponto-amostra" style={{ background: f.cor }} aria-hidden="true">{f.simbolo}</span>
            <strong>{f.nome || 'Sem nome'}</strong>
            {f.legenda && <small className="ponto-amostra__legenda">{f.legenda}</small>}
          </a>
        </li>
      ))}
    </ul>
  );
}

function EditarPonto({ f, ed, avisar }: { f: Fantasia; ed: ReturnType<typeof useModelo>; avisar: (t: string) => void }) {
  const set = (p: Partial<Fantasia>) =>
    ed.atualizar((x) => ({ ...x, fantasias: x.fantasias?.map((y) => (y.id === f.id ? { ...y, ...p } : y)) }), `ponto-${f.id}`);
  return (
    <section className="cartao editar-ponto">
      <div className="fantasia__linha">
        <label className="fantasia__simbolo fantasia__simbolo--grande" style={{ background: f.cor }} title="Trocar a cor">
          <span className="sr-only">Cor</span>
          <input type="color" value={f.cor} onChange={(e) => set({ cor: e.target.value })} />
          <span aria-hidden="true">{f.simbolo}</span>
        </label>
        <label className="campo fantasia__nome">
          <span className="campo__rotulo">Nome do ponto</span>
          <input type="text" value={f.nome} autoFocus={!f.nome} placeholder="Coloque aqui o nome do seu ponto fantasia" onChange={(e) => set({ nome: e.target.value })} />
        </label>
        <label className="campo fantasia__sigla">
          <span className="campo__rotulo">Símbolo</span>
          <input type="text" maxLength={2} value={f.simbolo} onChange={(e) => set({ simbolo: e.target.value })} />
        </label>
      </div>
      <label className="campo">
        <span className="campo__rotulo">Como fazer</span>
        <textarea rows={4} value={f.legenda ?? ''} onChange={(e) => set({ legenda: e.target.value || undefined })} />
      </label>
      <CampoNumero rotulo="Múltiplo (opcional)" unidade="pts" inteiro min={1} valor={f.multiploPontos} onChange={(multiploPontos) => set({ multiploPontos })} />
      <div className="linha-botoes">
        <button type="button" className="botao botao--perigo" onClick={() => {
          if (!confirm(`Apagar “${f.nome || 'este ponto'}” da galeria? Nos projetos onde já está, ele continua.`)) return;
          ed.atualizar((x) => ({
            ...x,
            fantasias: x.fantasias?.filter((y) => y.id !== f.id),
            padroes: x.padroes?.map((pd) => ({ ...pd, celulas: pd.celulas.map((v) => (v === f.id ? '' : v)) })),
          }));
          avisar('Ponto apagado');
          irPara({ tela: 'home', aba: 'pontos' });
        }}>Apagar</button>
      </div>
    </section>
  );
}
