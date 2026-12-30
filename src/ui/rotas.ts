import { useEffect, useState } from 'react';

export type Passo = 'setup' | 'molde' | 'resumo' | 'pecas' | 'padroes' | 'esquema' | 'tricotar';
export type AbaInicio = 'projetos' | 'padroes' | 'pontos' | 'tex';
export type Rota = { tela: 'home'; aba?: AbaInicio; padraoId?: string; pontoId?: string } | { tela: 'novo' } | { tela: 'modelo'; id: string; passo: Passo; pecaId?: string };

const PASSOS: Passo[] = ['setup', 'molde', 'resumo', 'pecas', 'padroes', 'esquema', 'tricotar'];

export function lerRota(hash = location.hash): Rota {
  const [, tela, id, passo, pecaId] = hash.replace(/^#/, '').split('/');
  if (tela === 'modelo' && id) {
    const p = PASSOS.includes(passo as Passo) ? (passo as Passo) : 'setup';
    return { tela: 'modelo', id, passo: p, pecaId: (p === 'pecas' || p === 'padroes') && pecaId ? decodeURIComponent(pecaId) : undefined };
  }
  if (tela === 'novo') return { tela: 'novo' };
  if (tela === 'padroes' || tela === 'galeria') return { tela: 'home', aba: 'padroes', padraoId: id ? decodeURIComponent(id) : undefined };
  if (tela === 'pontos') return { tela: 'home', aba: 'pontos', pontoId: id ? decodeURIComponent(id) : undefined };
  if (tela === 'tex') return { tela: 'home', aba: 'tex' };
  return { tela: 'home', aba: 'projetos' };
}

export function hrefRota(r: Rota): string {
  if (r.tela === 'home') {
    if (r.aba === 'padroes') return r.padraoId ? `#/padroes/${encodeURIComponent(r.padraoId)}` : '#/padroes';
    if (r.aba === 'pontos') return r.pontoId ? `#/pontos/${encodeURIComponent(r.pontoId)}` : '#/pontos';
    if (r.aba === 'tex') return '#/tex';
    return '#/';
  }
  if (r.tela === 'novo') return '#/novo';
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
