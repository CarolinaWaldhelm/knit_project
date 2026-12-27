import { useEffect, useMemo, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { gaugeDaPeca } from '../../core/livre.ts';
import type { ModeloReceita, Padrao } from '../../core/modelo.ts';
import { MAX_PADRAO, type Bloco } from '../../core/padrao.ts';
import { novoId } from '../../storage/indexeddb.ts';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { idDaGaleria } from '../galeria.ts';
import { hrefRota, irPara } from '../rotas.ts';
import { useModelo } from '../useModelo.ts';
import { Fantasias } from './Pecas.tsx';
import { AmostraReferencia, EditorPadrao, MiniPadrao } from './Padroes.tsx';

type Editor = ReturnType<typeof useModelo>;

/** Aba Padrões da tela inicial: a galeria da conta, em quadros; tocar num abre o desenho. */
export function GaleriaPadroes({ avisar, padraoId }: { avisar: (t: string) => void; padraoId?: string }) {
  const [id, setId] = useState<string>();
  useEffect(() => { void idDaGaleria().then(setId); }, []);
  return id ? <Conteudo id={id} avisar={avisar} padraoId={padraoId} /> : <p>Carregando…</p>;
}

function useGauge(m?: ModeloReceita) {
  return useMemo(() => m && gaugeDaPeca(m, { id: '', nome: '', vista: 'outra', direcao: 'baixo_para_cima', emRedondo: false, carreiras: [], arrematar: false, zonas: [] }), [m]);
}

function Conteudo({ id, avisar, padraoId }: { id: string; avisar: (t: string) => void; padraoId?: string }) {
  const ed = useModelo(id);
  // A área de transferência vale entre os padrões da galeria.
  const [prancheta, setPrancheta] = useState<Bloco>();
  const [criando, setCriando] = useState(false);
  const m = ed.modelo;
  const g = useGauge(m);
  if (!m) return <p>Carregando…</p>;
  const lista = m.padroes ?? [];
  const atual = padraoId ? lista.find((p) => p.id === padraoId) : undefined;

  if (padraoId) {
    return (
      <div className="galeria-editor">
        <a className="voltar-texto" href={hrefRota({ tela: 'home', aba: 'padroes' })}>‹ Todas as padronagens</a>
        {atual ? (
          <>
            <EditorPadrao key={atual.id} modelo={m} pd={atual} ed={ed} avisar={avisar} prancheta={prancheta} setPrancheta={setPrancheta}
              onApagar={() => irPara({ tela: 'home', aba: 'padroes' })} />
            <Fantasias modelo={m} atualizar={ed.atualizar} />
          </>
        ) : <p>Esta padronagem não existe mais.</p>}
      </div>
    );
  }

  return (
    <>
      {criando && <NovoPadrao modelo={m} ed={ed} avisar={avisar} onFechar={() => setCriando(false)} />}
      <ul className="galeria">
        {!criando && (
          <li>
            <button type="button" className="galeria__quadro galeria__quadro--novo" onClick={() => setCriando(true)}>
              <span className="galeria__mais" aria-hidden="true">+</span>
              <span>Nova padronagem</span>
            </button>
          </li>
        )}
        {[...lista].reverse().map((pd) => (
          <li key={pd.id}>
            <a className="galeria__quadro" href={hrefRota({ tela: 'home', aba: 'padroes', padraoId: pd.id })}>
              <span className="galeria__desenho"><MiniPadrao modelo={m} pd={pd} largura={150} alturaMax={120} /></span>
              <strong>{pd.nome}</strong>
              <small>{pd.colunas} × {pd.linhas} pts{g ? ` · ${fmt(pd.colunas / g.ptsPorCm)} × ${fmt(pd.linhas / g.carrPorCm)} cm` : ''}</small>
            </a>
          </li>
        ))}
      </ul>
      {lista.length === 0 && !criando && (
        <p className="descricao galeria__vazio">Desenhe motivos ponto a ponto (bolinhas, corações, peixes) e use em qualquer projeto, na aba Padronagens dele.</p>
      )}
    </>
  );
}

function NovoPadrao({ modelo: m, ed, avisar, onFechar }: { modelo: ModeloReceita; ed: Editor; avisar: (t: string) => void; onFechar: () => void }) {
  const g = useGauge(m);
  const [nome, setNome] = useState('');
  const [emCm, setEmCm] = useState(false);
  const [lcm, setLcm] = useState<number | undefined>(5);
  const [acm, setAcm] = useState<number | undefined>(5);
  const [cols, setCols] = useState<number | undefined>(20);
  const [lins, setLins] = useState<number | undefined>(20);
  const usaCm = emCm && !!g;
  const pts = usaCm ? (lcm ? Math.max(1, Math.round(lcm * g.ptsPorCm)) : undefined) : cols;
  const carr = usaCm ? (acm ? Math.max(1, Math.round(acm * g.carrPorCm)) : undefined) : lins;

  function criar() {
    if (!pts || !carr) return;
    const c = Math.min(MAX_PADRAO, pts), l = Math.min(MAX_PADRAO, carr);
    const pd: Padrao = {
      id: novoId(), nome: nome.trim() || `Padronagem ${(m.padroes ?? []).length + 1}`,
      colunas: c, linhas: l, celulas: Array(c * l).fill(''),
      larguraCm: usaCm ? lcm : undefined, alturaCm: usaCm ? acm : undefined,
    };
    ed.atualizar((x) => ({ ...x, padroes: [...(x.padroes ?? []), pd] }));
    avisar(`${pd.nome}: ${c} pts × ${l} carr`);
    onFechar();
    irPara({ tela: 'home', aba: 'padroes', padraoId: pd.id });
  }

  return (
    <section className="cartao galeria__novo" aria-label="Nova padronagem">
      <h2>Nova padronagem</h2>
      <label className="campo">
        <span className="campo__rotulo">Nome</span>
        <input type="text" value={nome} placeholder="Ex.: Bolinhas" autoFocus onChange={(e) => setNome(e.target.value)} />
      </label>
      {usaCm ? (
        <div className="grade-2">
          <CampoNumero rotulo="Largura" unidade="cm" min={0.1} valor={lcm} onChange={setLcm} dica={pts ? `= ${pts} pts` : undefined} />
          <CampoNumero rotulo="Altura" unidade="cm" min={0.1} valor={acm} onChange={setAcm} dica={carr ? `= ${carr} carr` : undefined} />
        </div>
      ) : (
        <div className="grade-2">
          <CampoNumero rotulo="Pontos" inteiro min={1} valor={cols} onChange={setCols} />
          <CampoNumero rotulo="Carreiras" inteiro min={1} valor={lins} onChange={setLins} />
        </div>
      )}
      <label className="checkbox">
        <input type="checkbox" checked={emCm} onChange={(e) => setEmCm(e.target.checked)} /> Medir em cm (pela amostra)
      </label>
      {emCm && <AmostraReferencia modelo={m} atualizar={ed.atualizar} />}
      {(pts ?? 0) > MAX_PADRAO || (carr ?? 0) > MAX_PADRAO ? <p className="aviso aviso--atencao">O desenho vai até {MAX_PADRAO} × {MAX_PADRAO} pontos; o resto é cortado.</p> : null}
      <div className="linha-botoes">
        <button type="button" className="botao botao--primario" disabled={!pts || !carr} onClick={criar}>Criar e desenhar</button>
        <button type="button" className="botao" onClick={onFechar}>Cancelar</button>
      </div>
    </section>
  );
}
