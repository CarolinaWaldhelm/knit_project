import { useMemo, useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import type { Tecnica } from '../../core/modelo.ts';
import { equivalencias, lerReceita } from '../../core/receita.ts';
import { repositorio } from '../../storage/indexeddb.ts';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { projetoDaReceita, projetoDoZero } from '../novoModelo.ts';
import { irPara } from '../rotas.ts';

const EXEMPLO = `Amostra: 18 pts x 24 carr = 10 x 10 cm em ponto meia.
Agulha 5 mm.

COSTAS:
Monte 86 pts e tricote 6 cm em sanfona 2x2.
Continue em ponto meia até medir 38 cm.
Arremate 4 pts no início das próximas 2 carreiras.
Diminua 1 pt de cada lado a cada 2 carreiras, 5 vezes.
Siga reto até medir 58 cm. Arremate todos os pontos.`;

export function NovoProjeto({ avisar }: { avisar: (t: string) => void }) {
  const [caminho, setCaminho] = useState<'zero' | 'receita'>();
  return (
    <main className="pagina novo-projeto">
      <header className="topo-simples">
        <a className="voltar" href="#/" aria-label="Voltar">‹</a>
        <h1>Novo projeto</h1>
      </header>
      {!caminho && (
        <div className="novo-projeto__caminhos">
          <button type="button" className="cartao cartao--opcao" onClick={() => setCaminho('zero')}>
            <strong>Criar do zero</strong>
            <span>Escolha se a peça é em redondo ou no plano e monte carreira por carreira.</span>
          </button>
          <button type="button" className="cartao cartao--opcao" onClick={() => setCaminho('receita')}>
            <strong>A partir de uma receita</strong>
            <span>Cole o texto de uma receita que você já tem: o app monta as peças e adapta para o seu fio e a sua agulha.</span>
          </button>
        </div>
      )}
      {caminho === 'zero' && <DoZero voltar={() => setCaminho(undefined)} />}
      {caminho === 'receita' && <DaReceita voltar={() => setCaminho(undefined)} avisar={avisar} />}
    </main>
  );
}

function DoZero({ voltar }: { voltar: () => void }) {
  const [nome, setNome] = useState('');
  const [tecnica, setTecnica] = useState<Tecnica>('trico');
  const [formato, setFormato] = useState<'redondo' | 'plano'>();
  async function criar() {
    if (!formato) return;
    const m = projetoDoZero(nome, tecnica, formato);
    await repositorio.salvar(m);
    irPara({ tela: 'modelo', id: m.id, passo: 'setup' });
  }
  return (
    <section className="cartao">
      <h2>Do zero</h2>
      <label className="campo">
        <span className="campo__rotulo">Nome do projeto</span>
        <input type="text" value={nome} placeholder="Ex.: Blusa listrada" onChange={(e) => setNome(e.target.value)} />
      </label>
      <Escolha rotulo="Técnica" estilo="segmentado" valor={tecnica} onChange={setTecnica}
        opcoes={[{ valor: 'trico', texto: 'Tricô' }, { valor: 'croche', texto: 'Crochê' }]} />
      <fieldset className="formatos">
        <legend className="campo__rotulo">Formato da peça</legend>
        <button type="button" className={`formato${formato === 'redondo' ? ' is-ativo' : ''}`} aria-pressed={formato === 'redondo'} onClick={() => setFormato('redondo')}>
          <svg viewBox="0 0 60 60" aria-hidden="true"><ellipse cx="30" cy="12" rx="22" ry="6" /><path d="M8 12v36M52 12v36" /><ellipse cx="30" cy="48" rx="22" ry="6" /></svg>
          <strong>Em redondo</strong>
          <span>Agulha circular, sem costura (gorro, corpo inteiro, gola).</span>
        </button>
        <button type="button" className={`formato${formato === 'plano' ? ' is-ativo' : ''}`} aria-pressed={formato === 'plano'} onClick={() => setFormato('plano')}>
          <svg viewBox="0 0 60 60" aria-hidden="true"><rect x="10" y="8" width="40" height="44" rx="2" /></svg>
          <strong>No plano</strong>
          <span>Começa de uma base reta, vai e volta (frente, costas, manta, cachecol).</span>
        </button>
      </fieldset>
      <p className="campo__dica">Depois você monta carreira por carreira, do jeito que quiser, e pode acrescentar outras peças.</p>
      <div className="linha-botoes">
        <button type="button" className="botao" onClick={voltar}>Voltar</button>
        <button type="button" className="botao botao--primario" disabled={!formato} onClick={() => void criar()}>Criar projeto</button>
      </div>
    </section>
  );
}

function DaReceita({ voltar, avisar }: { voltar: () => void; avisar: (t: string) => void }) {
  const [texto, setTexto] = useState('');
  const [tamanho, setTamanho] = useState(0);
  const [pts10, setPts10] = useState<number>();
  const [carr10, setCarr10] = useState<number>();
  const [agulha, setAgulha] = useState<number>();
  const [metros, setMetros] = useState<number>();
  const rl = useMemo(() => (texto.trim() ? lerReceita(texto, tamanho) : undefined), [texto, tamanho]);
  const sua = pts10 && carr10 ? { pts10, carr10, agulhaMm: agulha } : undefined;
  const eq = rl && sua ? equivalencias(rl, { ppc: pts10! / 10, cpc: carr10! / 10, agulhaMm: agulha, metrosNovelo: metros }) : undefined;
  const nomesTam = rl && rl.colunasTamanho > 1
    ? Array.from({ length: rl.colunasTamanho }, (_, i) => rl.tamanhos[i] ?? `Tamanho ${i + 1}`) : [];
  const naoEntendidas = rl?.linhas.filter((l) => !l.ok && l.resumo !== 'Texto (sem instrução)').length ?? 0;

  async function criar() {
    if (!rl) return;
    const m = projetoDaReceita(texto, tamanho, rl, sua);
    await repositorio.salvar(m);
    avisar(`Projeto criado com ${m.pecas?.length ?? 0} peça(s)`);
    irPara({ tela: 'modelo', id: m.id, passo: 'pecas' });
  }

  return (
    <>
      <section className="cartao">
        <h2>Cole a receita</h2>
        <p className="descricao">
          Cole o texto inteiro, com amostra, agulha e as instruções de cada peça. O app reconhece as frases comuns
          (“monte 80 pts”, “tricote 5 cm em sanfona 2x2”, “diminua 1 pt de cada lado a cada 4 carreiras, 6 vezes”,
          “até medir 40 cm”, “arremate”) e mostra abaixo o que entendeu. O que ele não entender fica marcado, para você
          ajustar depois na peça.
        </p>
        <label className="campo">
          <span className="sr-only">Texto da receita</span>
          <textarea className="receita__texto" rows={12} value={texto} placeholder={EXEMPLO} onChange={(e) => setTexto(e.target.value)} />
        </label>
        {!texto && <button type="button" className="link" onClick={() => setTexto(EXEMPLO)}>Usar um exemplo para testar</button>}
        {nomesTam.length > 0 && (
          <Escolha rotulo="Tamanho" estilo="chips" valor={String(tamanho)} onChange={(v) => setTamanho(Number(v))}
            opcoes={nomesTam.map((t, i) => ({ valor: String(i), texto: t }))} />
        )}
      </section>

      {rl && (
        <section className="cartao">
          <h2>O que o app entendeu</h2>
          {naoEntendidas > 0 && <p className="aviso">{naoEntendidas} linha(s) não foram entendidas (marcadas com !). Você pode reescrever do jeito dos exemplos ou ajustar a peça depois.</p>}
          <ol className="receita__linhas">
            {rl.linhas.map((l, i) => (
              <li key={i} className={l.ok ? 'is-ok' : l.resumo === 'Texto (sem instrução)' ? 'is-neutro' : 'is-nao'}>
                <span className="receita__marca" aria-label={l.ok ? 'Entendido' : 'Não entendido'}>{l.ok ? '✓' : l.resumo === 'Texto (sem instrução)' ? '·' : '!'}</span>
                <span className="receita__original">{l.texto}</span>
                {l.resumo && l.resumo !== 'Texto (sem instrução)' && <span className="receita__resumo">{l.resumo}</span>}
              </li>
            ))}
          </ol>
          {rl.pecas.length === 0
            ? <p className="aviso aviso--erro">Nenhuma peça encontrada. A receita precisa ter ao menos “monte N pontos”.</p>
            : (
              <ul className="receita__pecas">
                {rl.pecas.map((p, i) => (
                  <li key={i}><strong>{p.nome}</strong>{p.copias > 1 ? ` × ${p.copias}` : ''}{p.redondo ? ' · em redondo' : ''} · {p.instrucoes.length} passos</li>
                ))}
              </ul>
            )}
          {!rl.amostra && <p className="aviso">A receita não tem amostra reconhecida (ex.: “18 pts x 24 carr = 10 cm”). Sem ela, as medidas em cm usam a sua amostra abaixo, e os pontos ficam como na receita.</p>}
        </section>
      )}

      {rl && rl.pecas.length > 0 && (
        <section className="cartao">
          <h2>Adaptar para o seu fio e a sua agulha</h2>
          <p className="descricao">
            {rl.amostra
              ? <>A receita usa <strong>{fmt((rl.amostra.pontos / rl.amostra.cm) * 10)} pts × {fmt((rl.amostra.carreiras / rl.amostra.cm) * 10)} carr em 10 cm</strong>{rl.agulhaMm ? <> com agulha {fmt(rl.agulhaMm)} mm</> : null}. </>
              : null}
            Tricote uma amostra com o seu fio e a sua agulha e conte os pontos e carreiras em 10 cm. Se deixar em branco, o projeto fica igual à receita (e dá para adaptar depois, na aba Setup).
          </p>
          <div className="selecao-campos">
            <CampoNumero rotulo="Seus pontos em 10 cm" valor={pts10} onChange={setPts10} min={1} />
            <CampoNumero rotulo="Suas carreiras em 10 cm" valor={carr10} onChange={setCarr10} min={1} />
            <CampoNumero rotulo="Sua agulha" unidade="mm" valor={agulha} onChange={setAgulha} min={1} />
            <CampoNumero rotulo="Metros por novelo do seu fio" unidade="m" valor={metros} onChange={setMetros} min={1} />
          </div>
          {eq && <Equivalencias eq={eq} />}
          <div className="linha-botoes">
            <button type="button" className="botao" onClick={voltar}>Voltar</button>
            <button type="button" className="botao botao--primario" onClick={() => void criar()}>
              {sua ? 'Criar projeto adaptado' : 'Criar projeto igual à receita'}
            </button>
          </div>
        </section>
      )}
    </>
  );
}

export function Equivalencias({ eq }: { eq: NonNullable<ReturnType<typeof equivalencias>> }) {
  const pct = (k: number) => `${k >= 1 ? '+' : ''}${Math.round((k - 1) * 100)}%`;
  const ex = (n: number, k: number) => `${n} → ${Math.round(n * k)}`;
  return (
    <div className="equivalencias">
      <table className="equivalencias__tabela">
        <thead><tr><th /><th>Receita</th><th>Você</th><th>Diferença</th></tr></thead>
        <tbody>
          <tr><th>Pontos em 10 cm</th><td>{fmt(eq.receita.pts10)}</td><td>{fmt(eq.sua.pts10)}</td><td>{pct(eq.kx)}</td></tr>
          <tr><th>Carreiras em 10 cm</th><td>{fmt(eq.receita.carr10)}</td><td>{fmt(eq.sua.carr10)}</td><td>{pct(eq.ky)}</td></tr>
        </tbody>
      </table>
      <p className="descricao">
        {Math.abs(eq.kx - 1) < 0.03 && Math.abs(eq.ky - 1) < 0.03
          ? 'Sua amostra bate com a da receita: pode seguir os números dela.'
          : <>Os números da receita são recalculados para as mesmas medidas em cm. Exemplos: montar <strong>{ex(80, eq.kx)} pts</strong>; <strong>{ex(10, eq.ky)} carreiras</strong>. As diminuições e aumentos são redistribuídos na mesma altura.</>}
      </p>
      {eq.dicaAgulha && <p className="campo__dica">{eq.dicaAgulha}</p>}
      {eq.novelos && (
        <p className="descricao">
          Fio: a receita usa cerca de <strong>{Math.round(eq.novelos.metrosReceita)} m</strong>. Com o seu, estimativa de <strong>{eq.novelos.seus} novelo(s)</strong>.
          A estimativa pelo peso da sua amostra (aba Setup) é mais precisa.
        </p>
      )}
    </div>
  );
}
