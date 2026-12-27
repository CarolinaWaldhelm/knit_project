import { useEffect, useRef, useState } from 'react';
import { MOLDES } from '../../core/moldes.ts';
import { nuvemConfigurada } from '../../config.ts';
import { local, repositorio } from '../../storage/indexeddb.ts';
import { sair } from '../../storage/nuvem.ts';
import { observarDados, parar, sincronizar } from '../../storage/sincronizacao.ts';
import { StatusSync } from '../componentes/StatusSync.tsx';
import { CalculadoraTex } from '../componentes/CalculadoraTex.tsx';
import { Menu } from '../componentes/Menu.tsx';
import { useEstadoSync } from '../sessao.ts';
import type { ResumoLista } from '../../storage/repositorio.ts';
import { baixar } from '../baixar.ts';
import { adaptacao } from '../novoModelo.ts';
import { hrefRota, irPara, type AbaInicio } from '../rotas.ts';
import { GaleriaPadroes } from './GaleriaPadroes.tsx';
import { GaleriaPontos } from './GaleriaPontos.tsx';

function quando(iso: string): string {
  const d = new Date(iso);
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (dias <= 0) return `hoje, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  if (dias === 1) return 'ontem';
  if (dias < 7) return `há ${dias} dias`;
  return d.toLocaleDateString('pt-BR');
}

const ABAS: { id: AbaInicio; texto: string; icone: string }[] = [
  { id: 'projetos', texto: 'Projetos', icone: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'padroes', texto: 'Padronagens', icone: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z' },
  { id: 'pontos', texto: 'Pontos', icone: 'M6 18 12 6l6 12M8.5 13h7' },
  { id: 'tex', texto: 'TEX', icone: 'M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6z' },
];

/** Tela inicial: abas (projetos, padronagens, pontos fantasia, calculadora de TEX) e a conta num canto. */
export function Home({ avisar, email, aba = 'projetos', padraoId, pontoId }: { avisar: (t: string) => void; email?: string; aba?: AbaInicio; padraoId?: string; pontoId?: string }) {
  return (
    <div className="inicio">
      <header className="inicio__topo">
        <img src="./icon.svg" alt="" width="32" height="32" />
        <h1>Knit Project</h1>
        <Conta email={email} avisar={avisar} />
      </header>
      <nav className="abas-app" aria-label="Seções">
        {ABAS.map((a) => (
          <a key={a.id} href={hrefRota({ tela: 'home', aba: a.id })} className={`abas-app__aba${aba === a.id ? ' is-ativa' : ''}`} aria-current={aba === a.id ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={a.icone} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {a.texto}
          </a>
        ))}
      </nav>
      <main className="pagina pagina--inicio">
        {aba === 'projetos' && <Projetos avisar={avisar} />}
        {aba === 'padroes' && <GaleriaPadroes avisar={avisar} padraoId={padraoId} />}
        {aba === 'pontos' && <GaleriaPontos avisar={avisar} pontoId={pontoId} />}
        {aba === 'tex' && <CalculadoraTex />}
      </main>
    </div>
  );
}

/** Conta discreta: um botão redondo no canto com o status da nuvem; o resto fica no menu. */
function Conta({ email, avisar }: { email?: string; avisar: (t: string) => void }) {
  const sync = useEstadoSync();
  const arquivo = useRef<HTMLInputElement>(null);

  async function sairDaConta() {
    await sincronizar();
    const pendentes = (await local.fila()).length;
    const aviso = pendentes
      ? `${pendentes} alteração(ões) ainda não foram enviadas e serão perdidas neste aparelho. Sair mesmo assim?`
      : 'Sair da conta? A cópia dos modelos neste aparelho será apagada (eles continuam na nuvem).';
    if (!confirm(aviso)) return;
    parar();
    try { await sair(); } finally { await local.limpar(); }
  }
  async function importar(f: File) {
    try {
      const r = await repositorio.importar(f);
      avisar(`${r.importados} modelo(s) importado(s)${r.ignorados ? `, ${r.ignorados} ignorado(s)` : ''}`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Não foi possível importar o arquivo.');
    }
  }
  const inicial = (email?.trim()[0] ?? '⋯').toUpperCase();
  return (
    <>
      <Menu className="conta-menu" rotulo="Conta e backup" botao={
        <>
          <span className="conta-menu__inicial">{inicial}</span>
          {nuvemConfigurada && <span className={`conta-menu__ponto status-sync--${sync.fase}`} aria-hidden="true" />}
        </>
      }>
        {(fechar) => (
          <>
            {nuvemConfigurada && email && <p className="menu__titulo">{email}</p>}
            {nuvemConfigurada ? <StatusSync estado={sync} onTentar={() => void sincronizar()} />
              : <p className="menu__nota">Os projetos ficam só neste navegador. Exporte um backup de vez em quando.</p>}
            <button type="button" role="menuitem" className="menu__item" onClick={async () => {
              fechar(); baixar(await repositorio.exportar(), `knit-project-backup-${new Date().toISOString().slice(0, 10)}.json`);
            }}>Exportar backup (.json)</button>
            <button type="button" role="menuitem" className="menu__item" onClick={() => { fechar(); arquivo.current?.click(); }}>Importar backup…</button>
            {nuvemConfigurada && email && <button type="button" role="menuitem" className="menu__item menu__item--perigo" onClick={() => { fechar(); void sairDaConta(); }}>Sair da conta</button>}
          </>
        )}
      </Menu>
      <input ref={arquivo} type="file" accept="application/json,.json" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void importar(f); e.target.value = ''; }} />
    </>
  );
}

function Projetos({ avisar }: { avisar: (t: string) => void }) {
  const [lista, setLista] = useState<ResumoLista[]>();
  const [erro, setErro] = useState<string>();
  const recarregar = () => repositorio.listar().then((l) => setLista(l.filter((x) => !x.galeria)), () => setErro('Não foi possível ler os projetos salvos neste navegador.'));
  useEffect(() => { void recarregar(); return observarDados(() => void recarregar()); }, []);

  async function adaptar(r: ResumoLista) {
    const m = await repositorio.obter(r.id);
    if (!m) return;
    const a = adaptacao(m);
    await repositorio.salvar(a);
    avisar('Adaptação criada: troque fio, agulha e amostra');
    irPara({ tela: 'modelo', id: a.id, passo: 'setup' });
  }
  async function excluir(m: ResumoLista) {
    if (!confirm(`Excluir “${m.nome}”? Isso não pode ser desfeito.`)) return;
    await repositorio.excluir(m.id);
    avisar('Projeto excluído');
    void recarregar();
  }

  return (
    <>
      <a className="botao botao--primario botao--grande" href="#/novo">+ Novo projeto</a>
      {erro && <p className="aviso aviso--erro">{erro}</p>}
      {lista && lista.length === 0 && (
        <div className="vazio">
          <p><strong>Nenhum projeto ainda.</strong></p>
          <p>Crie o primeiro do zero, ou cole uma receita que você já tem e o app monta as peças.</p>
        </div>
      )}
      <ul className="lista-modelos">
        {lista?.map((m) => (
          <li key={m.id} className="cartao-modelo">
            <a className="cartao-modelo__principal" href={`#/modelo/${m.id}/setup`}>
              <span className={`selo selo--${m.tecnica}`}>{m.tecnica === 'trico' ? 'Tricô' : 'Crochê'}</span>
              <strong className="cartao-modelo__nome">{m.nome}</strong>
              <span className="cartao-modelo__meta">{m.molde === 'livre' ? 'Projeto' : MOLDES[m.molde]?.nome ?? m.molde} · editado {quando(m.atualizadoEm)}</span>
            </a>
            <Menu className="cartao-modelo__menu" rotulo={`Mais opções de ${m.nome}`} botao={<span aria-hidden="true">⋯</span>}>
              {(fechar) => (
                <>
                  <a role="menuitem" className="menu__item" href={`#/modelo/${m.id}/resumo`}>Ver resumo</a>
                  <button type="button" role="menuitem" className="menu__item" onClick={async () => { fechar(); await repositorio.duplicar(m.id); avisar('Projeto duplicado'); void recarregar(); }}>Duplicar</button>
                  <button type="button" role="menuitem" className="menu__item" onClick={() => { fechar(); void adaptar(m); }}>Adaptar para outro fio</button>
                  <button type="button" role="menuitem" className="menu__item menu__item--perigo" onClick={() => { fechar(); void excluir(m); }}>Excluir</button>
                </>
              )}
            </Menu>
          </li>
        ))}
      </ul>
    </>
  );
}
