import { useEffect, useState } from 'react';
import { idDaGaleria } from '../galeria.ts';
import { useModelo } from '../useModelo.ts';
import { Padroes } from './Padroes.tsx';

/** Galeria de padrões da conta: criar e desenhar, para usar em qualquer projeto. */
export function Galeria({ avisar }: { avisar: (t: string) => void }) {
  const [id, setId] = useState<string>();
  useEffect(() => { void idDaGaleria().then(setId); }, []);
  return (
    <main className="pagina pagina--larga">
      <header className="topo-simples">
        <a className="voltar" href="#/" aria-label="Voltar">‹</a>
        <h1>Galeria de padrões</h1>
      </header>
      {id ? <Conteudo id={id} avisar={avisar} /> : <p>Carregando…</p>}
    </main>
  );
}

function Conteudo({ id, avisar }: { id: string; avisar: (t: string) => void }) {
  const ed = useModelo(id);
  if (!ed.modelo) return <p>Carregando…</p>;
  return <Padroes modelo={ed.modelo} ed={ed} avisar={avisar} galeria />;
}
