import type { ModeloReceita } from '../core/modelo.ts';
import { novoId, repositorio } from '../storage/indexeddb.ts';
import { novoModelo } from './novoModelo.ts';

/**
 * A galeria de padrões da conta é um registro especial (sincroniza como os
 * projetos, mas não aparece na lista). Se dois aparelhos criaram uma cada,
 * junta tudo na mais antiga.
 */
export async function idDaGaleria(): Promise<string> {
  const todas = (await repositorio.listar()).filter((r) => r.galeria);
  if (todas.length === 0) {
    // Começa com uma cor para desenhar as padronagens; os pontos fantasia a usuária cria.
    const m: ModeloReceita = { ...novoModelo('livre'), nome: 'Galeria de padrões', galeria: true, pecas: [],
      fantasias: [{ id: novoId(), tipo: 'cor', nome: 'Cor A', simbolo: '1', cor: '#c77d8f' }] };
    await repositorio.salvar(m);
    return m.id;
  }
  const docs = (await Promise.all(todas.map((r) => repositorio.obter(r.id)))).filter((x): x is ModeloReceita => !!x)
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  const [principal, ...outras] = docs;
  if (outras.length) {
    const fantasias = [...(principal.fantasias ?? [])];
    const padroes = [...(principal.padroes ?? [])];
    for (const o of outras) {
      for (const f of o.fantasias ?? []) if (!fantasias.some((x) => x.id === f.id)) fantasias.push(f);
      for (const p of o.padroes ?? []) if (!padroes.some((x) => x.id === p.id)) padroes.push(p);
    }
    await repositorio.salvar({ ...principal, fantasias, padroes, atualizadoEm: new Date().toISOString() });
    for (const o of outras) await repositorio.excluir(o.id);
  }
  return principal.id;
}

/** Padrões da galeria (para trazer para um projeto). */
export async function lerGaleria(): Promise<ModeloReceita | undefined> {
  const r = (await repositorio.listar()).find((x) => x.galeria);
  return r ? repositorio.obter(r.id) : undefined;
}
