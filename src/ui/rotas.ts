import { useEffect, useState } from 'react';

export type Passo = 'setup' | 'molde' | 'resumo' | 'pecas' | 'padroes' | 'esquema' | 'tricotar';
export type Rota = { tela: 'home' } | { tela: 'novo' } | { tela: 'galeria' } | { tela: 'modelo'; id: string; passo: Passo; pecaId?: string };

const PASSOS: Passo[] = ['setup', 'molde', 'resumo', 'pecas', 'padroes', 'esquema', 'tricotar'];

export function lerRota(hash = location.hash): Rota {
  const [, tela, id, passo, pecaId] = hash.replace(/^#/, '').split('/');
  if (tela === 'modelo' && id) {
    const p = PASSOS.includes(passo as Passo) ? (passo as Passo) : 'setup';
    return { tela: 'modelo', id, passo: p, pecaId: p === 'pecas' && pecaId ? decodeURIComponent(pecaId) : undefined };
  }
  if (tela === 'novo') return { tela: 'novo' };
  if (tela === 'galeria') return { tela: 'galeria' };
  return { tela: 'home' };
}

export function hrefRota(r: Rota): string {
  if (r.tela === 'home') return '#/';
  if (r.tela === 'novo') return '#/novo';
  if (r.tela === 'galeria') return '#/galeria';
  return `#/modelo/${r.id}/${r.passo}${r.pecaId ? `/${encodeURIComponent(r.pecaId)}` : ''}`;
}

export function irPara(r: Rota) {
  location.hash = hrefRota(r);
}

export function useRota(): Rota {
  const [rota, setRota] = useState(lerRota);
  useEffect(() => {
    const f = () => { setRota(lerRota()); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return rota;
}
