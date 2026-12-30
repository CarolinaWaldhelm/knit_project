import { useEffect, useMemo, useState } from 'react';
import { compilarTodas, instrucaoCarreira, metadeDaLinha, montagemDaMetade, NOME_METADE, nomeTextura, nomeZona, textoEvento, zonaAtual, type LadoMetade, type PecaCompilada } from '../../core/livre.ts';
import type { ModeloReceita } from '../../core/modelo.ts';
import { lerProgresso, marcarProgresso, observarProgresso } from '../../storage/progresso.ts';
import { useEstadoSync } from '../sessao.ts';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { Grade } from '../componentes/Grade.tsx';
import { hrefRota } from '../rotas.ts';
import { nuvemConfigurada } from '../../config.ts';

/** O que muda nas próximas carreiras: aumentos/diminuições, troca de trecho e início/fim de áreas de ponto. */
function proximasMudancas(m: ModeloReceita, c: PecaCompilada, desde: number, max = 4): { n: number; texto: string }[] {
  const r: { n: number; texto: string }[] = [];
  const zonas = c.peca.zonas.filter((z) => !z.apagar).map((z) => ({ z, a: zonaAtual(z, c.colunas, c.linhas.length) }));
  for (let n = desde + 1; n <= c.linhas.length && r.length < max; n++) {
    const l = c.linhas[n - 1];
    const partes: string[] = [];
    const anterior = c.linhas[n - 2];
    if (anterior && l.ponto !== anterior.ponto) partes.push(`passa para ${nomeTextura(m, l.ponto)}`);
    for (const { z, a } of zonas) {
      if (a.cde === n) partes.push(`começa a área de ${nomeZona(m, z)}`);
      if (a.cate + 1 === n) partes.push(`acaba a área de ${nomeZona(m, z)} (volta ao ponto da carreira)`);
    }
    for (const e of l.eventos) partes.push(textoEvento(e) + (e.rep ? ` (${e.rep.i}ª de ${e.rep.total})` : ''));
    if (partes.length) r.push({ n, texto: partes.join('; ') });
  }
  return r;
}

export function Tricotar({ modelo: m }: { modelo: ModeloReceita }) {
  const comp = useMemo(() => compilarTodas(m).filter((c) => c.linhas.length), [m]);
  const [pecaId, setPecaId] = useState(comp[0]?.peca.id);
  const [progresso, setProgresso] = useState<Record<string, number>>({});
  const [metade, setMetade] = useState<LadoMetade>('esq');
  const sync = useEstadoSync();

  useEffect(() => {
    const ler = () => lerProgresso(m.id).then(setProgresso, () => undefined);
    void ler();
    return observarProgresso(() => void ler());
  }, [m.id]);

  const c = comp.find((x) => x.peca.id === pecaId) ?? comp[0];
  if (!c) {
    return (
      <section className="cartao">
        <h2>Tricotar</h2>
        <p className="descricao">Crie uma peça para acompanhar carreira por carreira.</p>
        <a className="botao" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas' })}>Ir para Peças</a>
      </section>
    );
  }
  const N = c.linhas.length;
  const aberta = !!c.peca.abertaNoMeio && !c.peca.emRedondo;
  const lado = aberta ? metade : undefined;
  // Frente aberta: cada metade tem o seu progresso.
  const chave = lado ? `${c.peca.id}#${lado}` : c.peca.id;
  const atual = Math.min(N + 1, Math.max(1, progresso[chave] ?? 1));
  const ir = (n: number) => {
    const v = Math.min(N + 1, Math.max(1, n));
    setProgresso((p) => ({ ...p, [chave]: v }));
    void marcarProgresso(m.id, chave, v);
  };
  const terminou = atual > N;
  const l = c.linhas[atual - 1];
  const proximas = proximasMudancas(m, c, terminou ? N : atual);
  const rep = l?.eventos.find((e) => e.rep)?.rep;

  return (
    <div className="setup">
      {comp.length > 1 && (
        <Escolha rotulo="Peça" valor={c.peca.id} opcoes={comp.map((x) => ({ valor: x.peca.id, texto: x.peca.nome }))} onChange={setPecaId} />
      )}
      {aberta && (
        <Escolha rotulo="Metade" estilo="segmentado" valor={metade}
          opcoes={[
            { valor: 'esq', texto: `Esquerda do desenho (${montagemDaMetade(c, 'esq')} pts)` },
            { valor: 'dir', texto: `Direita do desenho (${montagemDaMetade(c, 'dir')} pts)` },
          ]}
          onChange={setMetade} />
      )}
      <section className="cartao tricotar">
        <div className="tricotar__topo">
          <h2>{c.peca.nome}{lado && ` · ${NOME_METADE[lado]}`}</h2>
          <span className="descricao">{Math.min(atual - 1, N)} de {N} carreiras feitas</span>
        </div>
        <progress className="tricotar__barra" max={N} value={Math.min(atual - 1, N)} aria-label="Progresso da peça" />
        {terminou ? (
          <div className="tricotar__carreira">
            <p className="tricotar__numero">Peça terminada</p>
            <p className="tricotar__instrucao">{c.arremate
              ? `Arrematar os ${lado ? metadeDaLinha(c, c.linhas[N - 1], lado).depois : c.arremate} pts.`
              : 'Todas as carreiras foram feitas.'}</p>
          </div>
        ) : (
          <div className="tricotar__carreira" aria-live="polite">
            <p className="tricotar__numero">
              Carreira {atual} <span className={`selo selo--${l.lado}`}>{c.peca.emRedondo ? 'volta' : l.lado === 'direito' ? 'lado direito' : 'avesso'}</span>
              {rep && <span className="selo">{rep.i}ª de {rep.total}</span>}
            </p>
            {lado && atual === 1 && <p className="descricao">Monte {montagemDaMetade(c, lado)} pts para esta metade.</p>}
            <p className="tricotar__instrucao">{instrucaoCarreira(m, c, l, lado)}</p>
          </div>
        )}
        <div className="tricotar__botoes">
          <button type="button" className="botao" onClick={() => ir(atual - 1)} disabled={atual <= 1}>‹ Voltar</button>
          <button type="button" className="botao botao--primario botao--grande" onClick={() => ir(atual + 1)} disabled={terminou}>
            Carreira {terminou ? N : atual} feita ✓
          </button>
        </div>
        <div className="tricotar__ir">
          <CampoNumero rotulo="Ir para a carreira" inteiro min={1} valor={terminou ? undefined : atual} onChange={(v) => v && v <= N && ir(v)} />
        </div>
        {nuvemConfigurada && sync.progressoSoLocal && (
          <p className="aviso aviso--info">O progresso está salvo só neste aparelho: falta rodar o schema.sql atualizado no Supabase.</p>
        )}
      </section>

      {proximas.length > 0 && (
        <section className="cartao">
          <h2>Próximas mudanças</h2>
          <ul className="marcacoes">
            {proximas.map((p) => <li key={p.n}><span><strong>Carreira {p.n}:</strong> {p.texto}</span></li>)}
          </ul>
        </section>
      )}

      <section className="cartao">
        <h2>Grade</h2>
        <Grade modelo={m} c={c} tamanho={Math.max(4, Math.min(14, Math.floor((Math.min(window.innerWidth, 680) - 100) / Math.max(1, c.colunas))))}
          destaque={terminou ? undefined : atual} />
      </section>
    </div>
  );
}
